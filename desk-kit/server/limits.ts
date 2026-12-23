import { Refusal } from "./types.ts";

const HOUR = 3_600_000;
const FREE_TRIES = 3;

interface LimitRow {
  count: number;
  window_start: number;
  cooldown_until: number;
}

const read = (db: D1Database, bucket: string) =>
  db.prepare("SELECT count, window_start, cooldown_until FROM limits WHERE bucket = ?").bind(bucket).first<LimitRow>();

const write = (db: D1Database, bucket: string, row: LimitRow) =>
  db
    .prepare("INSERT OR REPLACE INTO limits (bucket, count, window_start, cooldown_until) VALUES (?, ?, ?, ?)")
    .bind(bucket, row.count, row.window_start, row.cooldown_until)
    .run();

export async function allowHourly(db: D1Database, bucket: string, max: number, what: string, now = Date.now()) {
  // Counted in the statement itself, so parallel requests can't slip past the limit.
  const row = await db
    .prepare(
      `INSERT INTO limits (bucket, count, window_start) VALUES (?1, 1, ?2)
       ON CONFLICT (bucket) DO UPDATE SET
         count = CASE WHEN window_start <= ?2 - ?3 THEN 1 ELSE count + 1 END,
         window_start = CASE WHEN window_start <= ?2 - ?3 THEN ?2 ELSE window_start END
       RETURNING count, window_start`,
    )
    .bind(bucket, now, HOUR)
    .first<LimitRow>();
  if (row && row.count > max) {
    const minutes = Math.ceil((row.window_start + HOUR - now) / 60_000);
    throw new Refusal(429, `That's ${max} ${what} in an hour. Try again in ${minutes} minutes.`);
  }
}

export async function checkCooldown(db: D1Database, bucket: string, now = Date.now()) {
  const row = await read(db, bucket);
  if (row && row.cooldown_until > now) {
    const minutes = Math.ceil((row.cooldown_until - now) / 60_000);
    const wait = minutes > 90 ? `${Math.round(minutes / 60)} hours` : `${minutes} minutes`;
    throw new Refusal(
      429,
      `You have tried to claim this a few times. Try again in ${wait}, or visit the desk with ID and describe it in person.`,
    );
  }
}

// Three misses are free. From then on the wait doubles, up to a day, so nobody is shut out for good.
// Returns true once the item should be checked in person.
export async function countMiss(db: D1Database, bucket: string, now = Date.now()): Promise<boolean> {
  const row = await read(db, bucket);
  const fresh = !row || now > Math.max(row.window_start + 24 * HOUR, row.cooldown_until + 24 * HOUR);
  const count = fresh ? 1 : row.count + 1;
  const cooldown = count >= FREE_TRIES ? now + HOUR * Math.min(24, 2 ** (count - FREE_TRIES)) : 0;
  await write(db, bucket, { count, window_start: fresh ? now : row.window_start, cooldown_until: cooldown });
  return count >= FREE_TRIES;
}
