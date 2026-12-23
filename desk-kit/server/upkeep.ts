import type { Context } from "./context.ts";
import { reseed, type Seed } from "./demo.ts";

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

// Pages Functions have no timer, so the first request of each UTC day does the day's
// chores: expire old claims, forget personal data, and reset a demo desk.
export async function dailyUpkeep(context: Context, seed: Seed | null) {
  const { db, config } = context;
  const today = new Date().toISOString().slice(0, 10);
  const last = await db.prepare("SELECT value FROM meta WHERE key = 'upkeep'").first<{ value: string }>();
  if (last?.value === today) return;

  const done = db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('upkeep', ?)").bind(today);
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
