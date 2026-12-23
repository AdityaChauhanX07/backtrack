// Shared words for OLPK 0.1. Every site gets a copy, so an owner's "rucksack" and a
// desk's "backpack" mean the same thing on both ends.

export const OLPK_VERSION = "0.1";

export const KINDS = {
  bag: ["backpack", "handbag", "tote bag", "suitcase", "laptop bag", "sports bag", "pouch"],
  electronics: ["phone", "laptop", "tablet", "headphones", "earbuds", "charger", "camera", "e-reader", "watch"],
  clothing: ["coat", "jacket", "jumper", "scarf", "hat", "gloves", "shoes"],
  keys: ["house keys", "car key", "key card"],
  wallet: ["wallet", "purse", "card holder"],
  jewellery: ["ring", "necklace", "bracelet", "earring"],
  documents: ["passport", "id card", "folder", "notebook"],
  umbrella: ["umbrella"],
  book: ["book"],
  bottle: ["water bottle", "flask"],
  glasses: ["glasses", "sunglasses", "glasses case"],
  other: ["other"],
};

export const CATEGORIES = Object.keys(KINDS);
export const SIZES = ["small", "medium", "large"];
export const CLAIM_STATES = ["submitted", "under_review", "more_evidence", "approved", "rejected", "pickup_booked", "released", "expired"];

const KIND_WORDS = {
  rucksack: "backpack",
  "back pack": "backpack",
  bookbag: "backpack",
  "book bag": "backpack",
  daypack: "backpack",
  purse: "handbag",
  tote: "tote bag",
  luggage: "suitcase",
  "gym bag": "sports bag",
  duffel: "sports bag",
  "mobile phone": "phone",
  mobile: "phone",
  iphone: "phone",
  smartphone: "phone",
  macbook: "laptop",
  chromebook: "laptop",
  ipad: "tablet",
  kindle: "e-reader",
  airpods: "earbuds",
  earphones: "earbuds",
  smartwatch: "watch",
  sweater: "jumper",
  hoodie: "jumper",
  cap: "hat",
  beanie: "hat",
  keys: "house keys",
  keycard: "key card",
  brolly: "umbrella",
  spectacles: "glasses",
  thermos: "flask",
};

export const COLOUR_FAMILIES = {
  black: ["black", "charcoal", "jet"],
  grey: ["grey", "gray", "silver", "slate"],
  white: ["white", "cream", "ivory", "off-white"],
  blue: ["blue", "navy", "teal", "turquoise", "denim", "indigo", "cyan"],
  green: ["green", "olive", "khaki", "lime", "mint"],
  red: ["red", "maroon", "burgundy", "crimson"],
  pink: ["pink", "rose", "magenta", "coral"],
  purple: ["purple", "violet", "lilac", "lavender", "plum"],
  yellow: ["yellow", "gold", "mustard"],
  orange: ["orange", "amber", "peach"],
  brown: ["brown", "tan", "beige", "camel", "chocolate"],
  mixed: ["mixed", "multicolour", "multicolor", "patterned", "striped"],
};

export const COLOURS = Object.values(COLOUR_FAMILIES).flat();

// What a desk may record privately about an item, with the question it asks a claimant.
// A question names the kind of detail and never hints at its value.
export const PRIVATE_DETAILS = {
  attachment: "Is anything attached to it or hanging from it? Describe it.",
  contents: "Describe one thing that was inside.",
  marking: "Does it have a mark, sticker or writing on it? Say what and where.",
  serial: "What are the last four characters of its serial number?",
  lining: "What colour is it on the inside?",
  brand: "What brand or make is it?",
};

export function plain(text) {
  return String(text ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function colourFamily(colour) {
  const words = plain(colour).split(" ");
  for (const [family, names] of Object.entries(COLOUR_FAMILIES)) {
    if (names.some((name) => words.includes(name))) return family;
  }
  return null;
}

// Maps an owner's word for a thing to a listed kind, or null when it isn't one.
export function kindOf(text, category) {
  const said = plain(text);
  if (!said) return null;
  const known = category ? KINDS[category] ?? [] : Object.values(KINDS).flat();
  const names = [...known].sort((a, b) => b.length - a.length);
  const exact = names.find((name) => ` ${said} `.includes(` ${plain(name)} `));
  if (exact) return exact;
  for (const [word, kind] of Object.entries(KIND_WORDS)) {
    if (known.includes(kind) && ` ${said} `.includes(` ${word} `)) return kind;
  }
  return null;
}

export function categoryOf(kind) {
  return CATEGORIES.find((category) => KINDS[category].includes(kind)) ?? null;
}
