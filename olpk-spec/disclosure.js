// The disclosure rule for summaries: a found item is described in public words only, so
// nothing in it helps a stranger claim it, and nothing in it can address the reader.

import { COLOURS, KINDS, SIZES, plain } from "./vocab.js";

const WORDS = new Set(
  [
    ...COLOURS,
    ...Object.values(KINDS).flat(),
    ...SIZES,
    "found",
    "mon tue wed thu fri sat sun",
    "jan feb mar apr may jun jul aug sep sept oct nov dec",
    "morning afternoon evening night",
  ].flatMap((words) => plain(words).split(" ")),
);
const MAX_WORDS = 14;

export function isPublicSummary(summary) {
  const words = plain(summary).split(" ");
  return words.length <= MAX_WORDS && words.every((word) => WORDS.has(word) || (/^\d{1,2}$/.test(word) && Number(word) <= 31));
}
