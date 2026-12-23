// Drawings of the things people lose. drawThing("backpack", "navy", 90) is an <svg>.

import { svg } from "./dom.js";
import { COLOUR_FAMILIES, KINDS, colourFamily } from "../js/olpk/vocab.js";

const FAMILIES = {
  black: "#3a3a3d", grey: "#7d7d7a", white: "#dddbd3", blue: "#2f5fa8", green: "#2f6b52", red: "#b8322a", pink: "#cc6f8d",
  purple: "#6a4a94", yellow: "#d0a01c", orange: "#b95a1c", brown: "#7a4a2a", mixed: "#5d7f8c",
};
const SHADES = {
  navy: "#2b3a73", teal: "#1f7f80", turquoise: "#23868a", silver: "#9c9fa3", cream: "#d9ceb0", ivory: "#dcd5c0", olive: "#66702f",
  khaki: "#7a7446", burgundy: "#7a2338", maroon: "#74262f", gold: "#c0922a", tan: "#a87e52", beige: "#b9a27c",
};

export function tintOf(colour) {
  const said = String(colour ?? "").toLowerCase();
  const shade = Object.keys(SHADES).find((name) => said.includes(name));
  return SHADES[shade] ?? FAMILIES[COLOUR_FAMILIES[said] ? said : colourFamily(said)] ?? FAMILIES.mixed;
}

const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const hex = (list) => `#${list.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
const mix = (from, to, part) => hex(channels(from).map((value, n) => value + (channels(to)[n] - value) * part));

// The same drawing with the colour taken out, for things that aren't the owner's.
function grey(colour) {
  const [r, g, b] = channels(colour);
  const light = 255 * 0.62 + 0.33 * (0.3 * r + 0.59 * g + 0.11 * b);
  return hex([light, light, light]);
}

// A pen for one drawing: fill, line, box and dot take a colour last or first as SVG would.
function penFor(base, tone) {
  return {
    base,
    dark: (part = 0.28) => mix(base, "#0a0a14", part),
    light: (part = 0.3) => mix(base, "#ffffff", part),
    blend: (colour, part) => mix(base, colour, part),
    fill: (d, colour) => svg("path", { d, fill: tone(colour) }),
    line: (d, colour, width, more) => svg("path", { d, fill: "none", stroke: tone(colour), "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round", ...more }),
    box: (x, y, width, height, rx, colour) => svg("rect", { x, y, width, height, rx, fill: tone(colour) }),
    dot: (cx, cy, r, colour) => svg("circle", { cx, cy, r, fill: tone(colour) }),
    ring: (cx, cy, r, colour, width) => svg("circle", { cx, cy, r, fill: "none", stroke: tone(colour), "stroke-width": width }),
  };
}

const INKY = "#33312c";
const BRASS = "#d9b95c";

function coat(hem) {
  return ({ base, dark, light, fill, dot }) => [
    fill(`M34 8 L58 16 L82 8 L112 34 L100 60 L92 54 V${hem} H24 V54 L16 60 L4 34Z`, base),
    fill(`M58 16 L82 8 L112 34 L100 60 L92 54 V${hem} H58Z`, dark(0.14)),
    fill("M34 8 L58 40 L82 8 L58 18Z", dark(0.34)),
    [54, 72, 90].map((y) => dot(63, y, 2.6, light(0.5))),
  ];
}

// Width, height, how tall it stands beside a 118-high umbrella, and the drawing.
const THINGS = {
  backpack: [120, 140, 108, ({ base, dark, light, fill, line, box }) => [
    line("M46 18 C46 4 74 4 74 18", dark(0.45), 7),
    fill("M13 78 C6 80 5 88 5 96 V118 C5 126 10 128 18 128 V78Z M107 78 C114 80 115 88 115 96 V118 C115 126 110 128 102 128 V78Z", dark(0.34)),
    fill("M15 58 C15 28 32 14 60 14 C88 14 105 28 105 58 V126 C105 134 100 139 92 139 H28 C20 139 15 134 15 126Z", base),
    fill("M78 16 C95 20 105 34 105 58 V126 C105 134 100 139 92 139 H78Z", dark(0.16)),
    line("M28 64 C28 40 40 29 60 29 C80 29 92 40 92 64", light(0.38), 3),
    box(27, 78, 66, 48, 11, dark(0.3)),
    box(27, 78, 66, 44, 11, light(0.1)),
    line("M38 91 H82", dark(0.4), 3.5),
    line("M78 91 V101", light(0.5), 3.5),
    line("M24 60 C24 44 30 32 40 26", light(0.3), 3, { opacity: 0.7 }),
  ]],
  suitcase: [108, 140, 116, ({ base, dark, light, fill, line, box }) => [
    line("M40 34 V5 H68 V34", "#5a5852", 5),
    box(12, 32, 84, 98, 10, base),
    fill("M70 32 H86 C92 32 96 36 96 42 V120 C96 126 92 130 86 130 H70Z", dark(0.16)),
    [28, 46, 64, 82].map((x) => line(`M${x} 44 V118`, dark(0.24), 4)),
    box(20, 130, 12, 9, 4, INKY),
    box(76, 130, 12, 9, 4, INKY),
    line("M18 42 V112", light(0.4), 3, { opacity: 0.7 }),
  ]],
  umbrella: [44, 140, 118, ({ base, dark, light, fill, line, box }) => [
    line("M22 96 V126 C22 140 4 140 5 126", "#7a4a22", 6),
    fill("M22 2 L36 96 C32 90 27 90 22 97 C17 90 12 90 8 96Z", base),
    fill("M22 2 L36 96 C32 90 27 90 22 97Z", dark(0.24)),
    box(12, 58, 21, 7, 3, light(0.35)),
  ]],
  keys: [92, 96, 56, ({ base, dark, line, box, dot }) => [
    line("M46 6 C64 6 66 34 46 34 C26 34 28 6 46 6Z", "#8c8a84", 6),
    svg("g", { transform: "rotate(16 40 34)" }, dot(38, 44, 13, base), dot(38, 41, 4.5, "#ffffff"), box(34, 54, 8, 38, 2, base), box(42, 74, 7, 6, 1, base), box(42, 84, 7, 6, 1, base)),
    svg("g", { transform: "rotate(-20 54 34)" }, dot(54, 44, 13, dark(0.22)), dot(54, 41, 4.5, "#ffffff"), box(50, 54, 8, 34, 2, dark(0.22)), box(58, 74, 6, 6, 1, dark(0.22))),
  ]],
  headphones: [112, 108, 78, ({ base, dark, light, line, box }) => [
    line("M18 66 C14 -6 98 -6 94 66", base, 11),
    line("M24 50 C26 8 60 4 74 18", light(0.4), 3),
    [6, 80].map((x) => box(x, 56, 26, 50, 12, dark(0.22))),
    [22, 77].map((x) => box(x, 58, 13, 46, 6, INKY)),
  ]],
  bottle: [48, 126, 86, ({ base, dark, light, fill, line, box }) => [
    box(15, 0, 18, 16, 4, INKY),
    box(5, 14, 38, 112, 11, base),
    fill("M28 14 H32 C39 14 43 18 43 25 V115 C43 122 39 126 32 126 H28Z", dark(0.18)),
    box(5, 62, 38, 18, 0, light(0.5)),
    line("M13 26 V54", light(0.55), 3),
  ]],
  laptop: [150, 100, 66, ({ base, dark, light, blend, fill, box }) => [
    box(17, 2, 116, 78, 7, dark(0.5)),
    box(23, 8, 104, 64, 2, blend("#5b84c9", 0.5)),
    fill("M23 72 L88 8 H125 A2 2 0 0 1 127 10 V72Z", blend("#2f55a0", 0.55)),
    fill("M4 80 H146 L139 96 H11Z", base),
    fill("M4 80 H146 L144 85 H6Z", light(0.35)),
    box(60, 85, 30, 6, 2, dark(0.22)),
  ]],
  watch: [62, 130, 74, ({ dark, fill, line, box, dot }) => [
    fill("M17 40 L20 2 H42 L45 40Z M17 90 L20 128 H42 L45 90Z", "#6a4124"),
    fill("M31 2 H42 L45 40 H31Z M31 90 H45 L42 128 H31Z", "#51301a"),
    dot(31, 65, 29, dark(0.1)),
    dot(31, 65, 22, "#fffdf6"),
    line("M31 51 V65 L41 70", "#15130f", 3.5),
    box(59, 61, 4, 9, 1, dark(0.3)),
  ]],
  wallet: [116, 84, 52, ({ base, dark, light, fill, line, box, dot }) => [
    fill("M14 16 L92 4 C96 3 99 6 99 10 V20 H14Z", dark(0.35)),
    box(6, 14, 104, 68, 9, base),
    fill("M84 14 H101 C106 14 110 18 110 23 V73 C110 78 106 82 101 82 H84Z", dark(0.14)),
    box(74, 36, 42, 24, 8, dark(0.28)),
    dot(86, 48, 4.5, "#e8c97a"),
    line("M14 23 H66", light(), 2.5, { "stroke-dasharray": "5 6" }),
  ]],
  phone: [64, 118, 74, ({ base, fill, box }) => [
    box(3, 0, 58, 118, 11, base),
    box(8, 7, 48, 104, 6, "#3d5a80"),
    fill("M8 90 L56 34 V105 A6 6 0 0 1 50 111 H14 A6 6 0 0 1 8 105Z", "#2f486b"),
  ]],
  tote: [104, 132, 96, ({ base, dark, fill, line }) => [
    line("M34 50 C34 6 70 6 70 50", dark(0.22), 7),
    fill("M8 44 H96 L101 124 C101 129 98 132 93 132 H11 C6 132 3 129 3 124Z", base),
    fill("M70 44 H96 L101 124 C101 129 98 132 93 132 H72Z", dark(0.1)),
    line("M18 56 H86", dark(0.24), 2.5, { "stroke-dasharray": "6 6" }),
  ]],
  bag: [136, 100, 78, ({ base, dark, fill, line, box }) => [
    line("M46 28 C46 4 90 4 90 28", dark(0.35), 7),
    box(6, 24, 124, 72, 13, base),
    fill("M88 24 H117 A13 13 0 0 1 130 37 V83 A13 13 0 0 1 117 96 H88Z", dark(0.15)),
    line("M20 42 H116", dark(0.34), 4),
    box(38, 54, 60, 28, 6, dark(0.22)),
  ]],
  pouch: [118, 62, 44, ({ base, dark, fill, line, box, dot }) => [
    box(4, 6, 110, 52, 24, base),
    fill("M4 32 H114 V34 C114 48 104 58 90 58 H28 C14 58 4 48 4 34Z", dark(0.16)),
    line("M16 30 H102", dark(0.4), 3.4),
    dot(102, 30, 4.4, BRASS),
  ]],
  scarf: [96, 112, 82, ({ base, dark, light, fill, line, box }) => [
    fill("M20 4 H76 C90 4 90 34 76 34 H20 C6 34 6 4 20 4Z", base),
    fill("M22 30 H48 V104 H22Z", dark(0.1)),
    fill("M46 30 H72 V88 H46Z", dark(0.24)),
    [42, 56, 70, 84].map((y) => box(22, y, 26, 5, 0, light(0.35))),
    line("M26 104 V111 M35 104 V111 M44 104 V111 M50 88 V95 M59 88 V95 M68 88 V95", base, 3),
  ]],
  hat: [104, 84, 62, ({ base, dark, light, fill, line, box, dot }) => [
    fill("M16 62 C12 6 92 6 88 62Z", base),
    fill("M58 18 C84 22 90 40 88 62 H62Z", dark(0.14)),
    box(8, 54, 88, 24, 9, dark(0.22)),
    dot(52, 12, 11, light()),
    line("M24 58 V74 M38 58 V74 M52 58 V74 M66 58 V74 M80 58 V74", dark(0.36), 3),
  ]],
  gloves: [104, 104, 72, ({ base, dark, fill, box }) =>
    [base, dark(0.12)].map((colour, n) =>
      svg(
        "g",
        { transform: `translate(${n * 46} ${n * 6})` },
        fill("M8 96 V44 L2 34 C0 28 7 25 10 30 L14 38 V10 C14 4 22 4 22 10 V6 C22 0 31 0 31 6 V8 C31 3 40 3 40 9 V16 C40 11 48 11 48 17 V60 L44 96Z", colour),
        box(7, 78, 38, 18, 3, dark()),
      ),
    ),
  ],
  coat: [116, 134, 100, coat(130)],
  jacket: [116, 100, 84, coat(96)],
  shoes: [128, 70, 46, ({ base, dark, light, fill, line, box }) => [
    fill("M6 14 C16 22 30 20 40 8 L74 36 C96 40 118 42 122 58 H6Z", base),
    fill("M6 14 C16 22 30 20 40 8 L48 15 C36 30 18 32 6 28Z", dark(0.3)),
    box(4, 56, 120, 11, 5, "#e9e7df"),
    line("M54 24 L46 34 M64 32 L56 42", light(0.6), 4),
  ]],
  glasses: [124, 48, 34, ({ base, line, dot, ring }) => [
    [32, 92].map((x) => [dot(x, 28, 18, "#e9ecee"), ring(x, 28, 17, base, 6)]),
    line("M49 24 C56 18 68 18 75 24 M15 22 L4 8 M109 22 L120 8", base, 6),
  ]],
  earbuds: [92, 74, 44, ({ base, dark, light, fill, line, box, dot }) => [
    box(4, 10, 84, 60, 22, base),
    fill("M4 34 H88 V30 C88 18 80 10 66 10 H26 C12 10 4 18 4 30Z", light(0.35)),
    dot(46, 46, 3.4, dark(0.4)),
    line("M4 35 H88", dark(0.25), 2),
  ]],
  tablet: [92, 122, 84, ({ base, dark, fill, box, dot }) => [
    box(3, 0, 86, 120, 9, base),
    box(9, 8, 74, 100, 3, "#46566a"),
    fill("M9 92 L83 24 V105 A3 3 0 0 1 80 108 H12 A3 3 0 0 1 9 105Z", "#38475a"),
    dot(46, 114, 3, dark()),
  ]],
  camera: [116, 86, 60, ({ base, dark, light, box, dot }) => [
    box(34, 2, 38, 20, 5, dark(0.2)),
    box(4, 14, 108, 68, 10, base),
    box(4, 30, 108, 34, 0, dark()),
    dot(56, 47, 25, "#d8d8d4"),
    dot(56, 47, 18, "#2a2f38"),
    dot(50, 41, 5, "#8fa3b8"),
    box(88, 20, 14, 7, 2, light(0.5)),
  ]],
  charger: [96, 92, 58, ({ base, dark, fill, line, box }) => [
    line("M50 58 C50 96 92 90 88 58 C85 34 62 40 66 20", dark(0.22), 5),
    box(18, 22, 46, 42, 8, base),
    fill("M46 22 H56 A8 8 0 0 1 64 30 V56 A8 8 0 0 1 56 64 H46Z", dark(0.12)),
    line("M31 22 V8 M50 22 V8", "#77756f", 6),
  ]],
  book: [88, 108, 76, ({ base, dark, light, box }) => [
    box(4, 2, 78, 104, 5, dark()),
    box(12, 2, 72, 98, 4, base),
    box(12, 98, 70, 6, 1, "#f1efe8"),
    box(26, 20, 42, 14, 2, light(0.45)),
  ]],
  passport: [76, 104, 66, ({ base, dark, fill, line, box, ring }) => [
    box(4, 2, 68, 98, 6, base),
    fill("M40 2 H66 A6 6 0 0 1 72 8 V94 A6 6 0 0 1 66 100 H40Z", dark(0.14)),
    ring(38, 42, 15, BRASS, 3.4),
    line("M38 27 V57 M23 42 H53 M24 76 H52", BRASS, 3),
  ]],
  card: [100, 66, 44, ({ base, dark, line, box }) => [
    box(3, 3, 94, 60, 7, base),
    box(3, 14, 94, 11, 0, dark(0.45)),
    box(13, 36, 26, 17, 3, dark(0.2)),
    line("M50 40 H84 M50 50 H72", dark(0.35), 4),
  ]],
  ring: [60, 70, 40, ({ base, fill, ring }) => [
    ring(30, 44, 19, base, 8),
    fill("M20 12 H40 L46 20 L30 32 L14 20Z", "#dfe7ea"),
    fill("M30 12 H40 L46 20 L30 32Z", "#c1ced4"),
  ]],
  necklace: [84, 92, 60, ({ base, light, line, dot }) => [
    line("M8 6 C8 46 28 62 42 66 C56 62 76 46 76 6", base, 5),
    dot(42, 76, 13, base),
    dot(42, 76, 5.5, light(0.5)),
  ]],
  parcel: [110, 92, 66, ({ base, dark, light, fill, line, box }) => [
    box(4, 14, 102, 76, 4, base),
    fill("M74 14 H102 A4 4 0 0 1 106 18 V86 A4 4 0 0 1 102 90 H74Z", dark(0.14)),
    line("M4 48 H106 M48 14 V90", light(0.5), 4),
    line("M48 14 C30 -4 26 14 48 14 C70 14 66 -4 48 14", light(0.5), 4),
  ]],
};

const SAME_SHAPE = {
  handbag: "tote", "tote bag": "tote", "laptop bag": "bag", "sports bag": "bag", "e-reader": "tablet", jumper: "jacket",
  "house keys": "keys", "car key": "keys", "key card": "card", "id card": "card", purse: "wallet", "card holder": "wallet",
  bracelet: "ring", earring: "ring", folder: "book", notebook: "book", "water bottle": "bottle", flask: "bottle",
  sunglasses: "glasses", "glasses case": "pouch",
};

const shapeOf = (kind) => THINGS[SAME_SHAPE[kind] ?? kind] ?? THINGS.parcel;

// height is for a full-size thing, and smaller ones come out smaller.
export function drawThing(kind, colour, height, { quiet = false } = {}) {
  const [width, tall, stands, draw] = shapeOf(kind);
  const h = Math.round((height * stands) / 118);
  const pen = penFor(quiet ? "#9a9a9a" : tintOf(colour), quiet ? grey : (paint) => paint);
  return svg("svg", { viewBox: `0 0 ${width} ${tall}`, width: Math.round((h * width) / tall), height: h, class: quiet ? "thing quiet" : "thing", "aria-hidden": "true" }, draw(pen));
}

// Desks describe a thing in public words, like "Navy backpack, found Mon 14 Dec, afternoon".
export function thingIn(summary) {
  const words = summary.split(",")[0].toLowerCase();
  const [kind = "other"] = Object.values(KINDS).flat().filter((name) => words.includes(name)).sort((a, b) => b.length - a.length);
  return { kind, colour: words.replace(kind, "").trim() };
}

function hueOf(colour) {
  const [r, g, b] = channels(colour).map((value) => value / 255);
  const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
  const spread = high - low;
  const light = (high + low) / 2;
  if (!spread) return { hue: 0, strong: 0, light };
  const turn = high === r ? ((g - b) / spread + 6) % 6 : high === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  return { hue: Math.round(turn * 60), strong: spread / (1 - Math.abs(2 * light - 1)), light };
}

// The one colour on the page is the lost thing's own. Dark enough to carry white words by
// day, and light enough to carry dark ones by night.
export function wearColour(colour) {
  const { style } = document.documentElement;
  if (!colour) {
    for (const time of ["day", "night"]) style.removeProperty(`--item-${time}`);
    return;
  }
  const { hue, strong, light } = hueOf(tintOf(colour));
  const vivid = Math.round(strong * 100);
  style.setProperty("--item-day", `hsl(${hue} ${vivid}% ${Math.min(36, Math.round(light * 100))}%)`);
  style.setProperty("--item-night", `hsl(${hue} ${Math.min(78, Math.round(vivid * 1.4))}% 75%)`);
}
