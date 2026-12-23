import { canonical, verifyRecord } from "../../olpk-spec/custody.js";
import { audit, networkUrl, type Context } from "./context.ts";
import { publicKeyOf, randomRef, sha256, signRecord, type PublicKey } from "./crypto.ts";
import { localNow } from "./dates.ts";
import { Refusal, type ClaimState, type CustodyRecord, type DeskConfig, type Env, type ItemRow, type PrivateDetails } from "./types.ts";

const FRESH_FOR_MS = 10 * 60_000;

// What travels between desks. The record's digest covers all of it. The nonce is never
// published, or anyone could check guesses at the private details against the digest.
interface Parcel {
  category: string;
  kind: string;
  colour: string;
  family: string;
  size: string | null;
  area: string;
  found_at: string;
  details: PrivateDetails;
  nonce: string;
}

export function deskProfile(config: DeskConfig, env: Env) {
  return {
    olpk: "0.1",
    desk: networkUrl(config),
    name: config.name,
    page: `${config.origin}/`,
    search: `${config.origin}/api/search`,
    holding_days: config.holding_days,
    after_holding: config.after_holding,
    transfers_to: config.transfers_to && `${config.transfers_to.origin}/${config.transfers_to.network}`,
    keys: [publicKeyOf(env.SIGNING_KEY)],
  };
}

export async function moveItem(context: Context, itemRef: string, actor: string) {
  const { db, vault, config, env } = context;
  const to = config.transfers_to;
  if (!to) throw new Refusal(409, "This desk keeps its items. It has nowhere to move them.");
  const item = await db.prepare("SELECT * FROM items WHERE item_ref = ?").bind(itemRef).first<ItemRow>();
  if (item?.status !== "held") throw new Refusal(409, "Only an item this desk holds can be moved.");
  const { results: claims } = await db
    .prepare("SELECT state FROM claims WHERE item_ref = ? AND state NOT IN ('rejected', 'released', 'expired')")
    .bind(itemRef)
    .all<{ state: ClaimState }>();
  if (claims.length) {
    const promised = claims.some(({ state }) => state === "approved" || state === "pickup_booked");
    throw new Refusal(409, promised ? "This item is waiting for its owner to collect it." : "Someone has claimed this item. Decide that claim first.");
  }

  // A move that failed part-way keeps its references, so trying again can't make two items.
  const started = await db
    .prepare("SELECT record FROM custody WHERE item_ref = ? AND direction = 'out'")
    .bind(itemRef)
    .first<{ record: string }>();
  const earlier: CustodyRecord | null = started && JSON.parse(started.record);

  const parcel: Parcel = {
    category: item.category,
    kind: item.kind,
    colour: item.colour,
    family: item.family,
    size: item.size,
    area: item.area,
    found_at: item.found_at,
    details: await vault.unseal(item.private_enc, item.item_ref),
    nonce: randomRef(20),
  };
  const record: CustodyRecord = await signRecord(
    {
      custody_ref: earlier?.custody_ref ?? `cus-${randomRef()}`,
      item_ref: item.item_ref,
      new_item_ref: earlier?.new_item_ref ?? `itm-${randomRef()}`,
      from_desk: networkUrl(config),
      to_desk: `${to.origin}/${to.network}`,
      moved_on: new Date().toISOString(),
      reason: `Holding period ended (${config.holding_days} days)`,
      item_digest: await sha256(canonical(parcel)),
    },
    env.SIGNING_KEY,
  );
  await db
    .prepare("INSERT OR REPLACE INTO custody (custody_ref, item_ref, direction, record) VALUES (?, ?, 'out', ?)")
    .bind(record.custody_ref, item.item_ref, JSON.stringify(record))
    .run();

  let answer: Response;
  try {
    answer = await fetch(`${to.origin}/api/intake`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ record, parcel }),
    });
  } catch {
    throw new Refusal(502, `${to.name} didn't answer. The item is still here; try again later.`);
  }
  if (!answer.ok) {
    const { error } = (await answer.json().catch(() => ({}))) as { error?: string };
    throw new Refusal(502, `${to.name} didn't take the item: ${error ?? `it answered ${answer.status}`}`);
  }
  await db.batch([
    db.prepare("UPDATE items SET status = 'moved', custody_ref = ? WHERE item_ref = ?").bind(record.custody_ref, itemRef),
    audit(db, actor, "moved", itemRef),
  ]);
  return { item_ref: itemRef, custody_ref: record.custody_ref, moved_to: to.name };
}

export async function takeIn(context: Context, body: Record<string, unknown>) {
  const { db, vault, config } = context;
  const record = body.record as CustodyRecord;
  const parcel = body.parcel as Parcel;
  if (!record || !parcel || typeof record.signature !== "string") throw new Refusal(400, "The custody record is missing.");

  const sender = config.accepts_from.find((desk) => `${desk.origin}/${desk.network}` === record.from_desk);
  if (!sender) throw new Refusal(403, "This desk doesn't take items from that sender.");
  if (record.to_desk !== networkUrl(config)) throw new Refusal(403, "That record names another desk.");

  // Keys come from the sender's own site, never from the message.
  const profile = await fetch(`${sender.origin}/.well-known/olpk-desk.json`);
  if (!profile.ok) throw new Refusal(502, "The sender's public key can't be read right now.");
  const { keys } = (await profile.json()) as { keys: PublicKey[] };
  if (!(await verifyRecord(record, keys))) throw new Refusal(403, "The custody record's signature doesn't check out.");
  if (record.item_digest !== (await sha256(canonical(parcel)))) {
    throw new Refusal(403, "The item doesn't match its custody record.");
  }
  if (Math.abs(Date.now() - Date.parse(record.moved_on)) > FRESH_FOR_MS) {
    throw new Refusal(403, "That custody record is out of date.");
  }

  const seen = await db
    .prepare("SELECT item_ref FROM custody WHERE custody_ref = ? AND direction = 'in'")
    .bind(record.custody_ref)
    .first();
  if (seen) return { custody_ref: record.custody_ref, status: "held" };

  const { details, nonce, ...rough } = parcel;
  await db.batch([
    db
      .prepare(
        `INSERT INTO items (item_ref, category, kind, colour, family, size, area, found_at, received_at,
                            custody_ref, private_enc, logged_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        record.new_item_ref,
        rough.category,
        rough.kind,
        rough.colour,
        rough.family,
        rough.size,
        rough.area,
        rough.found_at,
        localNow(config.timezone),
        record.custody_ref,
        await vault.seal(details, record.new_item_ref),
        `desk:${sender.name}`,
      ),
    db
      .prepare("INSERT INTO custody (custody_ref, item_ref, direction, record) VALUES (?, ?, 'in', ?)")
      .bind(record.custody_ref, record.new_item_ref, JSON.stringify(record)),
    audit(db, `desk:${sender.name}`, "received", record.new_item_ref),
  ]);
  return { custody_ref: record.custody_ref, status: "held" };
}
