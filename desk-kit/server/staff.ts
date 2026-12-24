import { COLOURS, KINDS, SIZES, colourFamily } from "../../olpk-spec/vocab.js";
import type { Contact } from "./claims.ts";
import { claimExpiry, pickupHash } from "./claims.ts";
import { audit, type Context } from "./context.ts";
import { randomRef, requireRef, sameText } from "./crypto.ts";
import { moveItem } from "./custody.ts";
import { addDays, daysBetween, isLocalTime, localNow } from "./dates.ts";
import { setAside } from "./demo.ts";
import { questionsFor, weigh } from "./evidence.ts";
import { allowHourly } from "./limits.ts";
import { summarise } from "./search.ts";
import { Refusal, type ClaimRow, type CustodyRecord, type ItemRow, type PrivateDetails } from "./types.ts";

const SESSION_HOURS = 8;

interface Session {
  sid: string;
  csrf: string;
  demo: boolean;
  // Demo desks are open to anyone, so a demo session only sees the invented claims and
  // the claims and reports whose references its visitor already holds.
  refs: string[];
  exp: number;
}

const cookieName = ({ config }: Context) => `olpk_staff_${config.id}`;

function cookie(context: Context, value: string, maxAge: number): string {
  return `${cookieName(context)}=${value}; Path=/api/staff; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

async function readSession(context: Context): Promise<Session | null> {
  const cookies = context.request.headers.get("Cookie") ?? "";
  const pair = cookies.split(/;\s*/).find((part) => part.startsWith(`${cookieName(context)}=`));
  return pair ? context.vault.readToken<Session>(pair.slice(pair.indexOf("=") + 1)) : null;
}

async function signIn(context: Context, body: Record<string, unknown>): Promise<Response> {
  const { config, env, db, visitor, vault } = context;
  const earlier = await readSession(context);
  let refs: string[] = [];
  if (config.demo) {
    const given = Array.isArray(body.refs) ? body.refs.slice(0, 20) : [];
    refs = [...new Set([...(earlier?.refs ?? []), ...given.map((ref) => requireRef(ref, "refs").toUpperCase())])].slice(-40);
  } else {
    await allowHourly(db, `signin:${visitor}`, 10, "sign-in attempts");
    const phrase = typeof body.passphrase === "string" ? body.passphrase : "";
    if (!env.STAFF_PASSPHRASE || !sameText(await vault.mac(phrase), await vault.mac(env.STAFF_PASSPHRASE))) {
      throw new Refusal(401, "That passphrase isn't right.", "passphrase");
    }
  }
  const session: Session = {
    sid: earlier?.sid ?? `staff:${randomRef()}`,
    csrf: earlier?.csrf ?? randomRef(24),
    demo: config.demo,
    refs,
    exp: Date.now() + SESSION_HOURS * 3_600_000,
  };
  return Response.json(
    { csrf: session.csrf, demo: session.demo },
    { headers: { "Set-Cookie": cookie(context, await vault.issueToken(session), SESSION_HOURS * 3600) } },
  );
}

const canSee = (session: Session, row: { seeded: number }, ref: string) =>
  !session.demo || row.seeded === 1 || session.refs.includes(ref);

async function getClaim({ db }: Context, session: Session, ref: string): Promise<ClaimRow> {
  const claim = await db
    .prepare("SELECT * FROM claims WHERE claim_ref = ?")
    .bind(requireRef(ref, "claim_ref"))
    .first<ClaimRow>();
  if (!claim || !canSee(session, claim, ref)) throw new Refusal(404, "There is no claim with that reference.");
  return claim;
}

async function overview(context: Context, session: Session) {
  const { db, config, vault } = context;
  const now = localNow(config.timezone);
  const [items, custody, claims, reports] = await Promise.all([
    db
      .prepare(
        `SELECT * FROM items WHERE status != 'released' OR item_ref IN (SELECT item_ref FROM claims)
          ORDER BY found_at DESC LIMIT 400`,
      )
      .all<ItemRow>(),
    db
      .prepare(
        `SELECT items.item_ref, direction, record FROM items
           JOIN custody ON custody.item_ref = items.item_ref OR custody.custody_ref = items.custody_ref
          WHERE items.status != 'released'`,
      )
      .all<{ item_ref: string; direction: "in" | "out"; record: string }>(),
    db.prepare("SELECT * FROM claims ORDER BY created_at DESC LIMIT 200").all<ClaimRow>(),
    db.prepare("SELECT * FROM reports ORDER BY created_at DESC LIMIT 200").all<ReportRow>(),
  ]);
  const shelf = items.results.filter(({ status }) => status !== "released");
  const shown = shelf.filter((item) => !session.demo || !item.logged_by.startsWith("staff:") || item.logged_by === session.sid);
  const bySummary = new Map(items.results.map((item) => [item.item_ref, summarise(item)]));

  return {
    desk: { name: config.name, areas: config.areas, transfers_to: config.transfers_to?.name ?? null, holding_days: config.holding_days },
    items: await Promise.all(
      shown.map(async (item) => ({
        item_ref: item.item_ref,
        summary: summarise(item),
        area: item.area,
        found_at: item.found_at,
        status: item.status,
        in_person: item.in_person === 1,
        received_at: item.received_at,
        days_held: Math.floor(daysBetween(item.received_at, now)),
        due: item.status === "held" && daysBetween(item.received_at, now) >= config.holding_days,
        from_desk: item.logged_by.startsWith("desk:") ? item.logged_by.slice(5) : null,
        custody_ref: item.custody_ref,
        // A move the next desk never took leaves a record too, and it isn't history.
        records: custody.results
          .filter(({ item_ref, direction }) => item_ref === item.item_ref && (direction === "in" || item.status === "moved"))
          .map(({ direction, record }) => ({ direction, ...(JSON.parse(record) as CustodyRecord) })),
        details: await vault.unseal<PrivateDetails>(item.private_enc, item.item_ref),
      })),
    ),
    claims: claims.results
      .filter((claim) => canSee(session, claim, claim.claim_ref))
      .map(({ claim_ref, item_ref, state, evidence, matched, asked, created_at }) => ({
        claim_ref, item_ref, state, evidence, matched, asked, created_at,
        summary: bySummary.get(item_ref) ?? "An item no longer here",
      })),
    reports: await Promise.all(
      reports.results.filter((report) => canSee(session, report, report.report_ref)).map((report) => describeReport(context, report, shown)),
    ),
  };
}

interface ReportRow {
  report_ref: string;
  category: string;
  kind: string | null;
  family: string | null;
  lost_from: string;
  lost_to: string;
  contact_enc: string;
  created_at: string;
  seeded: number;
}

const reportFits = (report: ReportRow, item: Pick<ItemRow, "category" | "kind" | "family" | "found_at">) =>
  report.category === item.category &&
  (!report.kind || report.kind === item.kind) &&
  (!report.family || report.family === item.family) &&
  item.found_at >= report.lost_from &&
  item.found_at <= addDays(report.lost_to, 7);

async function describeReport({ vault }: Context, report: ReportRow, items: ItemRow[]) {
  const words = [report.family, report.kind ?? report.category].filter(Boolean).join(" ");
  return {
    report_ref: report.report_ref,
    summary: words[0].toUpperCase() + words.slice(1),
    lost_from: report.lost_from,
    lost_to: report.lost_to,
    contact: await vault.unseal<Contact>(report.contact_enc, report.report_ref),
    matches: items.filter((item) => item.status === "held" && reportFits(report, item)).map((item) => item.item_ref),
  };
}

async function openClaim(context: Context, session: Session, ref: string) {
  const { db, vault } = context;
  const claim = await getClaim(context, session, ref);
  if (claim.state === "submitted") {
    await db.batch([
      db
        .prepare("UPDATE claims SET state = 'under_review', updated_at = ? WHERE claim_ref = ? AND state = 'submitted'")
        .bind(new Date().toISOString(), ref),
      audit(db, session.sid, "opened", ref),
    ]);
    claim.state = "under_review";
  }
  const item = await db.prepare("SELECT * FROM items WHERE item_ref = ?").bind(claim.item_ref).first<ItemRow>();
  if (!item) throw new Refusal(404, "The item on this claim is no longer here.");
  const details = await vault.unseal<PrivateDetails>(item.private_enc, item.item_ref);
  const given = claim.answers_enc
    ? await vault.unseal<{ answers: PrivateDetails; more?: string }>(claim.answers_enc, claim.claim_ref)
    : { answers: {} };
  const { matched } = weigh(given.answers, details);
  const pickup = await db.prepare("SELECT slot FROM pickups WHERE claim_ref = ?").bind(ref).first<{ slot: string }>();
  return {
    claim_ref: ref,
    item_ref: claim.item_ref,
    state: claim.state,
    evidence: claim.evidence,
    matched: claim.matched,
    asked: claim.asked,
    summary: summarise(item),
    in_person: item.in_person === 1,
    slot: pickup?.slot ?? null,
    contact: claim.contact_enc ? await vault.unseal<Contact>(claim.contact_enc, claim.claim_ref) : null,
    more: "more" in given ? given.more : null,
    comparison: questionsFor(details).map(({ kind, question }) => ({
      kind,
      question,
      answer: given.answers[kind] ?? null,
      stored: details[kind],
      matches: matched.includes(kind),
    })),
  };
}

async function decide(context: Context, session: Session, ref: string, body: Record<string, unknown>) {
  const { db, config } = context;
  const claim = await getClaim(context, session, ref);
  const next = { approve: "approved", reject: "rejected", more_evidence: "more_evidence" }[String(body.decision)];
  if (!next) throw new Refusal(400, "Choose approve, reject or more_evidence.", "decision");
  if (claim.state !== "under_review") throw new Refusal(409, "Only a claim under review can be decided.");
  if (next === "more_evidence") {
    const asked = await db
      .prepare("SELECT 1 FROM audit WHERE action = 'more_evidence' AND ref = ?")
      .bind(ref)
      .first();
    if (asked) throw new Refusal(409, "You already asked for more on this claim. Approve or reject it.");
  }
  if (next === "approved" && config.demo) await setAside(context, claim);
  // The rule that one item goes to one person lives in the statement, not in the check above.
  const { meta } = await db
    .prepare(
      `UPDATE claims SET state = ?1, updated_at = ?2, expires_at = ?4
        WHERE claim_ref = ?3 AND state = 'under_review'
          AND (?1 != 'approved' OR NOT EXISTS (
            SELECT 1 FROM claims AS other
             WHERE other.item_ref = claims.item_ref AND other.state IN ('approved', 'pickup_booked', 'released')))`,
    )
    .bind(next, new Date().toISOString(), ref, claimExpiry())
    .run();
  if (!meta.changes) throw new Refusal(409, "Another claim on this item was already approved.");
  await audit(db, session.sid, next, ref).run();
  return { claim_ref: ref, state: next };
}

async function release(context: Context, session: Session, ref: string, body: Record<string, unknown>) {
  const { db } = context;
  const claim = await getClaim(context, session, ref);
  if (claim.state === "released") throw new Refusal(409, "This item was already handed over.");
  if (claim.state !== "pickup_booked") {
    throw new Refusal(403, "Nothing is handed over until the claim is approved and a pickup is booked.");
  }
  if (body.id_checked !== true) throw new Refusal(400, "Check the person's ID first.", "id_checked");
  const pickup = await db.prepare("SELECT code_hash FROM pickups WHERE claim_ref = ?").bind(ref).first<{ code_hash: string }>();
  const code = typeof body.code === "string" ? body.code.replace(/\s/g, "") : "";
  if (!pickup || !sameText(pickup.code_hash, await pickupHash(context, ref, code))) {
    throw new Refusal(403, "That pickup code doesn't belong to this claim.", "code");
  }
  const [released] = await db.batch([
    db
      .prepare("UPDATE claims SET state = 'released', updated_at = ? WHERE claim_ref = ? AND state = 'pickup_booked'")
      .bind(new Date().toISOString(), ref),
    db.prepare("UPDATE items SET status = 'released' WHERE item_ref = ?").bind(claim.item_ref),
    db.prepare("UPDATE pickups SET state = 'collected' WHERE claim_ref = ?").bind(ref),
    audit(db, session.sid, "released", ref),
  ]);
  if (!released.meta.changes) throw new Refusal(409, "This item was already handed over.");
  return { claim_ref: ref, state: "released" };
}

// Every public field is picked from a list. That keeps private details from slipping into
// a description, and keeps visitors to a demo desk from writing on each other's screens.
async function logItem(context: Context, session: Session, body: Record<string, unknown>) {
  const { db, vault, config } = context;
  const { kind, colour, size, area, found_at: foundAt } = body as Record<string, string>;
  const category = Object.entries(KINDS).find(([, kinds]) => (kinds as string[]).includes(kind))?.[0];
  if (!category) throw new Refusal(400, "Pick what kind of thing it is.", "kind");
  if (!COLOURS.includes(colour)) throw new Refusal(400, "Pick its main colour.", "colour");
  if (size && !SIZES.includes(size)) throw new Refusal(400, "Pick a size, or leave it out.", "size");
  if (!config.areas.includes(area)) throw new Refusal(400, "Pick where it was found.", "area");
  const now = localNow(config.timezone);
  if (!isLocalTime(foundAt) || foundAt > now || daysBetween(foundAt, now) > 60) {
    throw new Refusal(400, "Give when it was found, within the last 60 days.", "found_at");
  }

  const details: Record<string, string> = {};
  for (const [field, value] of Object.entries((body.details ?? {}) as Record<string, unknown>)) {
    if (field in DETAIL_FIELDS && typeof value === "string" && value.trim()) details[field] = value.trim().slice(0, 200);
  }
  if (Object.keys(details).length < 2) {
    throw new Refusal(400, "Record at least two private details, so an owner can prove it is theirs.", "details");
  }
  const thin = details.contents?.split(",").find((entry) => entry.trim().split(/\s+/).length < 2);
  if (thin) {
    throw new Refusal(400, `"${thin.trim()}" is easy to guess. Describe it, such as "grey Kestrel laptop".`, "contents");
  }

  const ref = `itm-${randomRef()}`;
  const item = { category, kind, family: colourFamily(colour)!, found_at: foundAt };
  await db.batch([
    db
      .prepare(
        `INSERT INTO items (item_ref, category, kind, colour, family, size, area, found_at, received_at, private_enc, logged_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(ref, category, kind, colour, item.family, size || null, area, foundAt, now, await vault.seal(details, ref), session.sid),
    audit(db, session.sid, "logged", ref),
  ]);
  const reports = await db.prepare("SELECT * FROM reports WHERE category = ?").bind(category).all<ReportRow>();
  const matching = reports.results.filter((report) => canSee(session, report, report.report_ref) && reportFits(report, item));
  return { item_ref: ref, reports: matching.map((report) => report.report_ref) };
}

const DETAIL_FIELDS = { attachment: 1, contents: 1, marking: 1, serial: 1, lining: 1, brand: 1 };

export async function staffApi(context: Context, method: string, path: string, body: Record<string, unknown>): Promise<Response> {
  if (method === "POST" && path === "session") return signIn(context, body);

  const session = await readSession(context);
  if (!session) throw new Refusal(403, "Sign in as desk staff first.");
  if (method === "GET" && path === "session") return Response.json({ csrf: session.csrf, demo: session.demo });
  if (method !== "GET" && !sameText(context.request.headers.get("X-CSRF") ?? "", session.csrf)) {
    throw new Refusal(403, "This page is out of date. Reload it and try again.");
  }

  if (method === "GET" && path === "overview") return Response.json(await overview(context, session));
  if (method === "POST" && path === "items") return Response.json(await logItem(context, session, body), { status: 201 });

  const [thing, ref, verb] = path.split("/");
  if (thing === "claims" && ref) {
    if (method === "GET" && !verb) return Response.json(await openClaim(context, session, ref));
    if (method === "POST" && verb === "decision") return Response.json(await decide(context, session, ref, body));
    if (method === "POST" && verb === "release") return Response.json(await release(context, session, ref, body));
  }
  if (thing === "items" && method === "POST" && verb === "move") {
    return Response.json(await moveItem(context, requireRef(ref, "item_ref"), session.sid));
  }
  if (method === "DELETE" && path === "session") {
    return Response.json({ signed_out: true }, { headers: { "Set-Cookie": cookie(context, "", 0) } });
  }
  throw new Refusal(404, "There is nothing here.");
}
