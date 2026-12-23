import type { Context } from "./context.ts";
import { sha256 } from "./crypto.ts";
import { reseed, type Seed } from "./demo.ts";

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

// The first request of each UTC day does the day's chores, so a desk needs no timer: expire
// old claims, forget personal data, and reset a demo desk. A demo desk also resets when it's
// published with different samples.
export async function dailyUpkeep(context: Context, seed: Seed | null) {
  const { db, config } = context;
  const today = new Date().toISOString().slice(0, 10);
  const mark = config.demo && seed ? `${today} ${(await sha256(JSON.stringify(seed))).slice(0, 8)}` : today;
  const last = await db.prepare("SELECT value FROM meta WHERE key = 'upkeep'").first<{ value: string }>();
  if (last?.value === mark) return;

  const done = db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('upkeep', ?)").bind(mark);
  if (config.demo && seed) {
    await reseed(context, seed, [done]);
    return;
  }
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `UPDATE claims SET state = 'expired', updated_at = ?1
          WHERE state IN ('submitted', 'under_review', 'more_evidence') AND expires_at < ?1`,
      )
      .bind(now),
    db
      .prepare(
        `UPDATE claims SET answers_enc = NULL, contact_enc = NULL
          WHERE state IN ('released', 'rejected', 'expired') AND updated_at < ?`,
      )
      .bind(daysAgo(30)),
    db.prepare("DELETE FROM reports WHERE expires_at < ?").bind(now),
    db.prepare("DELETE FROM limits WHERE window_start < ? AND cooldown_until < ?").bind(Date.now() - 2 * 86_400_000, Date.now()),
    done,
  ]);
}
