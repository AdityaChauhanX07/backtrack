import type { Context } from "./context.ts";
import { randomRef, requireRef, sameText } from "./crypto.ts";
import { addDays, localNow } from "./dates.ts";
import { questionsFor, weigh } from "./evidence.ts";
import { allowHourly, checkCooldown, countMiss } from "./limits.ts";
import { readQuery, summarise } from "./search.ts";
import { Refusal, type ClaimRow, type ItemRow, type PrivateDetails } from "./types.ts";

const CLAIM_LIFE_DAYS = 14;
const REPORT_LIFE_DAYS = 60;

export interface Contact {
  name: string;
  email: string;
}

function readContact(value: unknown): Contact {
  const { name, email } = (value ?? {}) as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim() || name.length > 80) {
    throw new Refusal(400, "Enter your name.", "name");
  }
  if (typeof email !== "string" || email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw new Refusal(400, "Enter an email address the desk can reach you on.", "email");
  }
  return { name: name.trim(), email: email.trim() };
}

function readAnswers(value: unknown, kinds: string[]): PrivateDetails {
  const given = (value ?? {}) as Record<string, unknown>;
  const answers: Record<string, string> = {};
  for (const kind of kinds) {
    const answer = given[kind];
    if (typeof answer === "string" && answer.trim()) answers[kind] = answer.trim().slice(0, 200);
  }
  if (!Object.keys(answers).length) throw new Refusal(400, "Answer at least one question.", kinds[0]);
  return answers;
}

const expiry = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
// Counted afresh from each step, so an owner always has two weeks for the next one.
export const claimExpiry = () => expiry(CLAIM_LIFE_DAYS);

async function heldItem({ db, config }: Context, ref: string): Promise<ItemRow> {
  const item = await db.prepare("SELECT * FROM items WHERE item_ref = ?").bind(ref).first<ItemRow>();
  if (!item || item.status === "released") throw new Refusal(404, "This desk doesn't hold that item.");
  if (item.status === "moved") {
    throw new Refusal(409, `That item was moved to ${config.transfers_to?.name ?? "another desk"}. Claim it there.`);
  }
  return item;
}

export async function claimQuestions(context: Context, ref: string) {
  await allowHourly(context.db, `look:${context.visitor}`, 60, "lookups");
  const item = await heldItem(context, requireRef(ref, "item_ref"));
  const details = await context.vault.unseal<PrivateDetails>(item.private_enc, item.item_ref);
  return {
    item_ref: item.item_ref,
    summary: summarise(item),
    questions: questionsFor(details),
  };
}

export async function submitClaim(context: Context, body: Record<string, unknown>) {
  const { db, vault, visitor, config } = context;
  const item = await heldItem(context, requireRef(body.item_ref, "item_ref"));
  const details = await vault.unseal<PrivateDetails>(item.private_enc, item.item_ref);
  const answers = readAnswers(body.answers, questionsFor(details).map(({ kind }) => kind));
  const contact = readContact(body.contact);

  const bucket = `claim:${visitor}:${item.item_ref}`;
  await checkCooldown(db, bucket);
  await allowHourly(db, `claims:${visitor}`, 10, "claims");

  const evidence = weigh(answers, details);
  if (evidence.level !== "strong" && (await countMiss(db, bucket))) {
    await db.prepare("UPDATE items SET in_person = 1 WHERE item_ref = ?").bind(item.item_ref).run();
  }

  const code = randomRef(10);
  const claimRef = `${config.claim_prefix}-${code.slice(0, 5)}-${code.slice(5)}`;
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO claims (claim_ref, item_ref, evidence, matched, asked, answers_enc, contact_enc,
                           created_at, updated_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      claimRef,
      item.item_ref,
      evidence.level,
      evidence.matched.length,
      evidence.asked.length,
      await vault.seal({ answers }, claimRef),
      await vault.seal(contact, claimRef),
      now,
      now,
      claimExpiry(),
    )
    .run();
  // The evidence level stays with staff. Telling the claimant would turn this into a quiz.
  return { claim_ref: claimRef, state: "submitted", summary: summarise(item) };
}

async function findClaim(db: D1Database, ref: string): Promise<ClaimRow> {
  const claim = await db
    .prepare("SELECT * FROM claims WHERE claim_ref = ?")
    .bind(requireRef(ref, "claim_ref").toUpperCase())
    .first<ClaimRow>();
  if (!claim) throw new Refusal(404, "There is no claim with that reference at this desk.");
  return claim;
}

export async function claimState(context: Context, ref: string) {
  await allowHourly(context.db, `look:${context.visitor}`, 60, "lookups");
  const { claim_ref, state } = await findClaim(context.db, ref);
  return { claim_ref, state };
}

export async function addEvidence(context: Context, ref: string, body: Record<string, unknown>) {
  const { db, vault } = context;
  const claim = await findClaim(db, ref);
  if (claim.state !== "more_evidence") throw new Refusal(409, "The desk hasn't asked for anything more on this claim.");
  const more = typeof body.more === "string" ? body.more.trim().slice(0, 500) : "";
  if (!more) throw new Refusal(400, "Add something that shows it is yours.", "more");
  const { answers } = await vault.unseal<{ answers: PrivateDetails }>(claim.answers_enc!, claim.claim_ref);
  await db
    .prepare("UPDATE claims SET state = 'submitted', answers_enc = ?, updated_at = ?, expires_at = ? WHERE claim_ref = ?")
    .bind(await vault.seal({ answers, more }, claim.claim_ref), new Date().toISOString(), claimExpiry(), claim.claim_ref)
    .run();
  return { claim_ref: claim.claim_ref, state: "submitted" };
}

function openSlots({ config }: Context): string[] {
  const now = localNow(config.timezone);
  const slots: string[] = [];
  for (let day = 0; day < 8; day++) {
    const date = addDays(now, day).slice(0, 10);
    if (!config.pickup.weekdays.includes(new Date(`${date}T00:00Z`).getUTCDay())) continue;
    for (const time of config.pickup.times) {
      const slot = `${date}T${time}`;
      if (slot > addDays(now, 1 / 24)) slots.push(slot);
    }
  }
  return slots;
}

export async function pickupOptions(context: Context, ref: string) {
  const claim = await findClaim(context.db, ref);
  if (claim.state !== "approved") throw new Refusal(409, notReady(claim));
  return { claim_ref: claim.claim_ref, slots: openSlots(context), address: context.config.address };
}

const notReady = (claim: ClaimRow) =>
  claim.state === "pickup_booked" || claim.state === "released"
    ? "A pickup is already booked for this claim."
    : "The desk has to approve this claim before you can book a pickup.";

async function pickupCode(context: Context, claimRef: string, requestKey: string): Promise<string> {
  const mac = await context.vault.mac(`pickup:${claimRef}:${requestKey}`);
  let number = 0;
  for (const char of mac.slice(0, 12)) number = (number * 64 + char.charCodeAt(0)) % 1_000_000;
  return String(number).padStart(6, "0");
}

export const pickupHash = (context: Context, claimRef: string, code: string) =>
  context.vault.mac(`code:${claimRef}:${code}`);

export async function bookPickup(context: Context, body: Record<string, unknown>) {
  const { db, config } = context;
  const claim = await findClaim(db, body.claim_ref as string);
  const { slot, request_key: requestKey } = body;
  if (typeof requestKey !== "string" || !/^[\w-]{16,64}$/.test(requestKey)) {
    throw new Refusal(400, "This booking request is missing its key.");
  }
  const code = await pickupCode(context, claim.claim_ref, requestKey);
  const booked = { claim_ref: claim.claim_ref, state: "pickup_booked", slot, code, address: config.address };

  // The same request sent twice, such as after a dropped connection, gets the same answer.
  const earlier = await db
    .prepare("SELECT slot, request_key FROM pickups WHERE claim_ref = ?")
    .bind(claim.claim_ref)
    .first<{ slot: string; request_key: string }>();
  if (earlier && sameText(earlier.request_key, requestKey)) return { ...booked, slot: earlier.slot };

  if (claim.state !== "approved") throw new Refusal(409, notReady(claim));
  if (typeof slot !== "string" || !openSlots(context).includes(slot)) {
    throw new Refusal(400, "Pick one of the pickup times on offer.", "slot");
  }

  const [, moved] = await db.batch([
    db
      .prepare(
        `INSERT INTO pickups (claim_ref, slot, code_hash, request_key)
         SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM claims WHERE claim_ref = ?1 AND state = 'approved')`,
      )
      .bind(claim.claim_ref, slot, await pickupHash(context, claim.claim_ref, code), requestKey),
    db
      .prepare("UPDATE claims SET state = 'pickup_booked', updated_at = ?, expires_at = ? WHERE claim_ref = ? AND state = 'approved'")
      .bind(new Date().toISOString(), claimExpiry(), claim.claim_ref),
  ]);
  if (!moved.meta.changes) throw new Refusal(409, "A pickup is already booked for this claim.");
  return booked;
}

export async function reportLost(context: Context, body: Record<string, unknown>) {
  const { db, vault, visitor, config } = context;
  const query = readQuery(body);
  const contact = readContact(body.contact);
  await allowHourly(db, `reports:${visitor}`, 10, "reports");
  const reportRef = `${config.claim_prefix}R-${randomRef(10)}`;
  await db
    .prepare(
      `INSERT INTO reports (report_ref, category, kind, family, lost_from, lost_to, contact_enc, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      reportRef,
      query.category,
      query.kind,
      query.colour_family[0] ?? null,
      query.lost_from,
      query.lost_to,
      await vault.seal(contact, reportRef),
      new Date().toISOString(),
      expiry(REPORT_LIFE_DAYS),
    )
    .run();
  return { report_ref: reportRef, expires_on: expiry(REPORT_LIFE_DAYS).slice(0, 10) };
}
