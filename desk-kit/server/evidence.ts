import { COLOUR_FAMILIES, PRIVATE_DETAILS, plain } from "../../olpk-spec/vocab.js";
import type { PrivateDetails } from "./types.ts";

type Kind = keyof PrivateDetails;

const MAX_QUESTIONS = 3;

// The hardest details to guess come first, since a claimant is asked at most three.
const ASK_ORDER: Kind[] = ["attachment", "marking", "contents", "serial", "lining", "brand"];

const FILLER = new Set(
  ("a an and the of on in it its is was with my some there has had have one to at for from i think " +
    "maybe small little big old new inside outside front back side zip pocket hanging attached").split(" "),
);

const SAME_WORD: Record<string, string> = {
  keyring: "keychain",
  keyfob: "keychain",
  fob: "keychain",
  charm: "keychain",
  kitten: "cat",
  kitty: "cat",
  puppy: "dog",
  notepad: "notebook",
  journal: "notebook",
  macbook: "laptop",
  chromebook: "laptop",
  computer: "laptop",
  earbuds: "headphones",
  earphones: "headphones",
  airpods: "headphones",
  spectacles: "glasses",
  flask: "bottle",
  thermos: "bottle",
  badge: "pin",
  initials: "initial",
};

const colourWord = new Map(
  Object.entries(COLOUR_FAMILIES).flatMap(([family, names]) => names.map((name) => [name, family])),
);

function significantWords(text: string): string[] {
  const words = plain(text)
    .replace(/\bkey (ring|chain|fob)\b/g, "keychain")
    .split(" ")
    .filter((word) => word && !FILLER.has(word));
  return [...new Set(words.map((word) => colourWord.get(word) ?? SAME_WORD[word] ?? word))];
}

function slips(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

function sameWord(said: string, stored: string): boolean {
  if (said === stored || said === `${stored}s` || `${said}s` === stored) return true;
  // Digits identify things, so "42" never passes for "43".
  if (/\d/.test(stored) || stored.length < 5) return false;
  return slips(said, stored) <= (stored.length < 8 ? 1 : 2);
}

// A lone generic word must not pass: most backpacks hold "a laptop", so against
// "grey Kestrel laptop" the claimant has to get two of the three words.
function describes(answer: string[], stored: string[]): boolean {
  if (!stored.length) return false;
  const hits = stored.filter((word) => answer.some((said) => sameWord(said, word))).length;
  return hits >= Math.ceil(stored.length * 0.6);
}

function matches(kind: Kind, answer: string, stored: string): boolean {
  if (kind === "serial") {
    const tail = (text: string) => plain(text).replaceAll(" ", "").slice(-4);
    return tail(answer).length === 4 && tail(answer) === tail(stored);
  }
  const said = significantWords(answer);
  // Contents are a comma-separated list, and any one of them will do.
  return stored.split(",").some((entry) => describes(said, significantWords(entry)));
}

export function questionsFor(details: PrivateDetails): { kind: Kind; question: string }[] {
  return ASK_ORDER.filter((kind) => details[kind])
    .slice(0, MAX_QUESTIONS)
    .map((kind) => ({ kind, question: PRIVATE_DETAILS[kind] }));
}

export interface Evidence {
  level: "strong" | "partial" | "weak";
  matched: Kind[];
  asked: Kind[];
}

export function weigh(answers: Partial<Record<Kind, string>>, details: PrivateDetails): Evidence {
  const asked = questionsFor(details).map(({ kind }) => kind);
  const matched = asked.filter((kind) => matches(kind, answers[kind] ?? "", details[kind]!));
  const level = matched.length >= 2 ? "strong" : matched.length === 1 ? "partial" : "weak";
  return { level, matched, asked };
}
