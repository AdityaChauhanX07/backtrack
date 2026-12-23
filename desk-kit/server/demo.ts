// Invented records for the public demo desks. A real desk sets "demo": false and none of
// this runs.
import { canonical } from "../../olpk-spec/custody.js";
import { colourFamily } from "../../olpk-spec/vocab.js";
import { demoDay } from "../../demo/story.js";
import { networkUrl, type Context } from "./context.ts";
import { randomRef, sha256, signRecord } from "./crypto.ts";
import { questionsFor, weigh } from "./evidence.ts";
import type { ClaimRow, ItemRow, PrivateDetails } from "./types.ts";

// Days count from the demo Monday, so the story is always about last week.
type When = [day: number, time: string];

export interface Seed {
  items: {
    key: string;
    kind: string;
    category: string;
    colour: string;
    size?: string;
    area: string;
    found: When;
    received?: When;
    from_desk?: string;
    moved?: When;
    details: PrivateDetails;
  }[];
  claims: {
    item: string;
    answers: PrivateDetails;
    contact: { name: string; email: string };
    made: When;
  }[];
  reports: {
    category: string;
    kind: string;
    family: string;
    lost: [When, When];
    contact: { name: string; email: string };
  }[];
}

const at = ([day, time]: When) => `${demoDay(day)}T${time}`;

// Two desks have to name the same move the same way without talking to each other.
async function seededRef(prefix: string, ...parts: string[]): Promise<string> {
  return `${prefix}-${(await sha256([demoDay(0), ...parts].join("/"))).slice(0, 10).toUpperCase()}`;
}

export async function reseed(context: Context, seed: Seed, extra: D1PreparedStatement[]) {
  const { db, vault, config, env } = context;
  const work = ["items", "custody", "claims", "reports", "pickups", "limits", "audit"].map((table) =>
    db.prepare(`DELETE FROM ${table}`),
  );
  const refs = new Map<string, string>();

  for (const item of seed.items) {
    const shared = item.moved || item.from_desk;
    const custodyRef = shared ? await seededRef("cus", item.key) : null;
    const ref = item.from_desk ? await seededRef("itm", item.key, "new") : `itm-${randomRef()}`;
    refs.set(item.key, ref);
    work.push(
      db
        .prepare(
          `INSERT INTO items (item_ref, category, kind, colour, family, size, area, found_at, received_at,
                              status, custody_ref, private_enc, logged_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          ref, item.category, item.kind, item.colour, colourFamily(item.colour), item.size ?? null, item.area,
          at(item.found), at(item.received ?? item.found), item.moved ? "moved" : "held", custodyRef,
          await vault.seal(item.details, ref), item.from_desk ? `desk:${item.from_desk}` : "seed",
        ),
    );
    if (item.moved && config.transfers_to) {
      const to = config.transfers_to;
      const record = await signRecord(
        {
          custody_ref: custodyRef,
          item_ref: ref,
          new_item_ref: await seededRef("itm", item.key, "new"),
          from_desk: networkUrl(config),
          to_desk: `${to.origin}/${to.network}`,
          moved_on: `${at(item.moved)}:00Z`,
          reason: `Holding period ended (${config.holding_days} days)`,
          item_digest: await sha256(canonical({ ...item.details, nonce: randomRef(20) })),
        },
        env.SIGNING_KEY,
      );
      work.push(
        db
          .prepare("INSERT INTO custody (custody_ref, item_ref, direction, record) VALUES (?, ?, 'out', ?)")
          .bind(custodyRef, ref, JSON.stringify(record)),
      );
    }
  }

  for (const claim of seed.claims) {
    const { details } = seed.items.find(({ key }) => key === claim.item)!;
    const evidence = weigh(claim.answers, details);
    const code = randomRef(10);
    const ref = `${config.claim_prefix}-${code.slice(0, 5)}-${code.slice(5)}`;
    const made = `${at(claim.made)}:00.000Z`;
    work.push(
      db
        .prepare(
          `INSERT INTO claims (claim_ref, item_ref, evidence, matched, asked, answers_enc, contact_enc,
                               created_at, updated_at, expires_at, seeded)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        )
        .bind(
          ref, refs.get(claim.item), evidence.level, evidence.matched.length, questionsFor(details).length,
          await vault.seal({ answers: claim.answers }, ref), await vault.seal(claim.contact, ref),
          made, made, `${demoDay(30)}T00:00:00.000Z`,
        ),
    );
  }

  for (const report of seed.reports) {
    const ref = `${config.claim_prefix}R-${randomRef()}`;
    work.push(
      db
        .prepare(
          `INSERT INTO reports (report_ref, category, kind, family, lost_from, lost_to, contact_enc,
                                created_at, expires_at, seeded)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        )
        .bind(
          ref, report.category, report.kind, report.family, at(report.lost[0]), at(report.lost[1]),
          await vault.seal(report.contact, ref), `${at(report.lost[1])}:00.000Z`, `${demoDay(60)}T00:00:00.000Z`,
        ),
    );
  }
  await db.batch([...work, ...extra]);
}

// Many visitors play the same story at once. When one of them gets the backpack, an
// identical one takes its place, and everyone else's open claims move over to it.
export async function restock({ db, vault }: Context, approved: ClaimRow) {
  const item = await db.prepare("SELECT * FROM items WHERE item_ref = ?").bind(approved.item_ref).first<ItemRow>();
  if (!item || item.logged_by.startsWith("staff:")) return;
  const ref = `itm-${randomRef()}`;
  const details = await vault.unseal(item.private_enc, item.item_ref);
  await db.batch([
    db
      .prepare(
        `INSERT INTO items (item_ref, category, kind, colour, family, size, area, found_at, received_at,
                            status, custody_ref, private_enc, logged_by)
         SELECT ?1, category, kind, colour, family, size, area, found_at, received_at, 'held', custody_ref, ?2, logged_by
           FROM items WHERE item_ref = ?3`,
      )
      .bind(ref, await vault.seal(details, ref), item.item_ref),
    db.prepare("UPDATE items SET custody_ref = NULL, status = 'released' WHERE item_ref = ?").bind(item.item_ref),
    db
      .prepare(
        `UPDATE claims SET item_ref = ?
          WHERE item_ref = ? AND claim_ref != ? AND state IN ('submitted', 'under_review', 'more_evidence')`,
      )
      .bind(ref, item.item_ref, approved.claim_ref),
  ]);
}
