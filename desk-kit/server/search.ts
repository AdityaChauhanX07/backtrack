import { CATEGORIES, COLOUR_FAMILIES, KINDS, OLPK_VERSION } from "../../olpk-spec/vocab.js";
import { addDays, daysBetween, dayLabel, isLocalTime, partOfDay } from "./dates.ts";
import { Refusal, type DeskConfig, type ItemRow } from "./types.ts";

const MAX_RESULTS = 5;
const MAX_RANGE_DAYS = 14;
// Things are often handed in some days after they were dropped.
const HANDED_IN_WITHIN_DAYS = 7;

export interface SearchQuery {
  category: string;
  kind: string | null;
  colour_family: string[];
  lost_from: string;
  lost_to: string;
}

export interface Candidate {
  item_ref: string;
  match: "possible";
  summary: string;
  status: "held" | "moved";
  custody_ref?: string;
  moved_to?: { name: string; network: string };
  custody?: unknown;
}

export function readQuery(body: Record<string, unknown>): SearchQuery {
  const { olpk = OLPK_VERSION, category, kind, colour_family, lost_from, lost_to } = body;
  if (olpk !== OLPK_VERSION) throw new Refusal(400, `This desk speaks OLPK ${OLPK_VERSION}.`, "olpk");
  if (typeof category !== "string" || !CATEGORIES.includes(category)) {
    throw new Refusal(400, `Say what kind of thing it is: ${CATEGORIES.join(", ")}.`, "category");
  }
  if (!isLocalTime(lost_from) || !isLocalTime(lost_to) || lost_from > lost_to) {
    throw new Refusal(400, "Give the time it was lost as a range, such as 2026-12-14T09:00 to 2026-12-14T18:00.", "lost_from");
  }
  if (daysBetween(lost_from, lost_to) > MAX_RANGE_DAYS) {
    throw new Refusal(400, `Search ${MAX_RANGE_DAYS} days or less at a time.`, "lost_to");
  }
  const families = Array.isArray(colour_family) ? colour_family : [];
  return {
    category,
    kind: typeof kind === "string" && KINDS[category as keyof typeof KINDS].includes(kind) ? kind : null,
    colour_family: families.filter((family) => typeof family === "string" && Object.hasOwn(COLOUR_FAMILIES, family)),
    lost_from,
    lost_to,
  };
}

export function summarise(item: ItemRow): string {
  const thing = `${item.colour} ${item.kind}`;
  const size = item.size ? `, ${item.size}` : "";
  const found = `found ${dayLabel(item.found_at)}, ${partOfDay(item.found_at)}`;
  return `${thing[0].toUpperCase()}${thing.slice(1)}${size}, ${found}`;
}

export async function searchItems(db: D1Database, query: SearchQuery, config: DeskConfig): Promise<Candidate[]> {
  // private_enc is left out by name. Nothing on the public path ever loads it.
  const { results } = await db
    .prepare(
      `SELECT items.item_ref, category, kind, colour, family, size, area, found_at, status,
              items.custody_ref, custody.record, custody.direction
         FROM items LEFT JOIN custody ON custody.custody_ref = items.custody_ref
        WHERE category = ? AND found_at >= ? AND found_at <= ? AND status IN ('held', 'moved')
        ORDER BY found_at LIMIT 200`,
    )
    .bind(query.category, query.lost_from, addDays(query.lost_to, HANDED_IN_WITHIN_DAYS))
    .all<ItemRow & { record: string | null; direction: "in" | "out" | null }>();

  const fits = results.filter(
    (item) =>
      (!query.kind || item.kind === query.kind) &&
      (!query.colour_family.length || query.colour_family.includes(item.family) || item.family === "mixed"),
  );

  return fits.slice(0, MAX_RESULTS).map((item) => {
    const candidate: Candidate = {
      item_ref: item.item_ref,
      match: "possible",
      summary: summarise(item),
      status: item.status as "held" | "moved",
    };
    if (item.custody_ref) candidate.custody_ref = item.custody_ref;
    if (item.status === "moved" && config.transfers_to) {
      candidate.moved_to = {
        name: config.transfers_to.name,
        network: `${config.transfers_to.origin}/${config.transfers_to.network}`,
      };
      if (item.record) candidate.custody = JSON.parse(item.record);
    }
    return candidate;
  });
}
