// The big places beyond the campus.

import { svg } from "../dom.js";
import { block, drum, eastWall, face, gable, ground, lettering, line, project, shadow, southWall } from "./draw.js";
import { dice, leafy } from "./town.js";

const bold = { "font-weight": 700, class: "m-name" };
const sign = (at, text, size, long) => lettering("south", at, text, size, { ...bold, ...(long && { textLength: long }) });

const around = (x, y, r, turn) => [x + r * Math.cos(turn), y + r * Math.sin(turn)];

function plane(x, y, size = 1) {
  const at = (a, b, z) => [x + a * size, y + b * size, z * size];
  const body = [at(-1.9, 0, 0.55), at(1.8, 0, 0.55)];
  const round = { "stroke-linecap": "round" };
  return [
    face([at(-0.2, 0, 0), at(0.8, 0, 0), at(-0.7, 2.6, 0), at(-1.2, 2.6, 0)], "shadow", { stroke: "none" }),
    face([at(0.7, 0, 0.5), at(-0.3, 0, 0.5), at(-1.2, -2.4, 0.6), at(-0.8, -2.4, 0.6)], "side"),
    line(body, { ...round, "stroke-width": 0.72 * size, class: "k-edge" }),
    line(body, { ...round, "stroke-width": 0.6 * size, class: "k-face" }),
    face([at(0.7, 0.2, 0.5), at(-0.3, 0.2, 0.5), at(-1.2, 2.5, 0.6), at(-0.8, 2.5, 0.6)], "face"),
    face([at(-2, 0, 0.7), at(-1.3, 0, 0.75), at(-1.9, 0, 1.7), at(-2.3, 0, 1.7)], "dark"),
  ];
}

function airport() {
  const [x0, y0, x1, y1] = [33, -13.4, 47.6, -9.6];
  const [cx, cy] = [50.4, -11.4];
  return [
    ground(30.6, -28.5, 73, -24.5, "road"),
    line([[31.4, -26.5], [72.4, -26.5]], { class: "k-lane", "stroke-dasharray": "1.1 .9", "stroke-width": 0.22 }),
    [0, 1, 2, 3].map((n) => ground(31.2, -28 + n * 0.9, 32.6, -27.55 + n * 0.9, "stripe", 0, { stroke: "none" })),
    ground(32, -22.6, 54, -14, "road"),
    ground(56, -24.5, 58, -16.5, "road"),
    ground(54, -18.4, 58, -16.5, "road", 0, { stroke: "none" }),
    plane(61, -26.4, 1.15),
    [36, 41.5, 47].map((x) => [plane(x, -18.2), block(x + 0.4, -15.4, x + 0.8, -13.4, 0.35, 0.35)]),
    shadow(x0, y0, x1, y1, 2.2),
    block(x0, y0, x1, y1, 1.6),
    southWall(y1, x0 + 0.3, x1 - 0.3, 0.2, 1.05, "pane"),
    Array.from({ length: 14 }, (_, n) => line([[x0 + 1 + n, y1, 0.2], [x0 + 1 + n, y1, 1.05]], { class: "k-face" })),
    eastWall(x1, y0 + 0.3, y1 - 0.3, 0.2, 1.05, "glass"),
    face([[x0 - 0.4, y1 + 1, 1.75], [x1 + 0.5, y1 + 1, 1.75], [x1 + 0.5, y0 - 0.3, 2.5], [x0 - 0.4, y0 - 0.3, 2.5]], "face"),
    [0.25, 0.5, 0.75].map((part) => line([[x0 - 0.4 + part * 15.5, y1 + 1, 1.75], [x0 - 0.4 + part * 15.5, y0 - 0.3, 2.5]])),
    sign([x0 + 2.6, y1 + 1, 0.5], "RIVERTON AIRPORT", 0.95, 9.6),
    drum(cx, cy, 0.55, 4.6),
    drum(cx, cy, 1.15, 0.25, 4.6),
    drum(cx, cy, 1, 0.75, 4.85, ["face", "dark"]),
    drum(cx, cy, 1.15, 0.2, 5.6),
  ];
}

function arena() {
  const [x, y, r, height] = [4.8, 46.8, 4.5, 2.3];
  const posts = Array.from({ length: 15 }, (_, n) => -Math.PI / 4 + (n / 14) * Math.PI);
  return [
    shadow(x - 3.6, y - 3.6, x + 3.6, y + 3.6, 3),
    drum(x, y, r, height),
    posts.map((turn) => {
      const [a, b] = around(x, y, r, turn);
      return line([[a, b, 0], [a, b, height]]);
    }),
    drum(x, y, r - 1.3, 0, height, ["side", "side"]),
    drum(x, y, r - 2, 0, height - 0.55, ["road", "road"]),
    line([[x, y - 1.7, height - 0.55], [x, y + 1.7, height - 0.55]]),
    [-0.15, 0.6, 1.35, 2.05].map((turn) => {
      const [a, b] = around(x, y, r - 0.4, turn);
      return [line([[a, b, height], [a, b, height + 1.7]]), block(a - 0.4, b - 0.05, a + 0.4, b + 0.05, 0.4, height + 1.6, ["dark", "dark", "dark"])];
    }),
    block(8.6, 50.3, 13.4, 50.6, 1.1, 0.2),
    sign([8.9, 50.6, 0.5], "ARENA", 0.8, 4.1),
  ];
}

function hospital() {
  const rooms = (y, x0, x1, from, to) => {
    const out = [];
    for (let z = from; z < to; z += 0.75) out.push(southWall(y, x0 + 0.25, x1 - 0.25, z, z + 0.36, "pane"));
    return out;
  };
  return [
    shadow(43, 9, 48, 12, 4.4),
    block(43, 9, 48, 12, 4.4),
    rooms(12, 43, 48, 1.9, 4),
    eastWall(48, 9.3, 11.7, 2.6, 2.95, "glass"),
    eastWall(48, 9.3, 11.7, 3.4, 3.75, "glass"),
    drum(45.5, 10.5, 1, 0.1, 4.4),
    lettering("street", [45.1, 10.8, 4.5], "H", 0.95, bold),
    shadow(43, 12, 52, 15, 1.6),
    block(43, 12, 52, 15, 1.6),
    southWall(15, 43.4, 47, 0.3, 0.85, "pane"),
    southWall(15, 48.2, 49.8, 0, 1, "dark"),
    southWall(15, 50.2, 51.6, 0.3, 0.85, "pane"),
    block(47.9, 15, 50.1, 16.2, 0.12, 1.05),
    sign([43.5, 15, 1.03], "HOSPITAL", 0.52, 3.4),
  ];
}

function market() {
  const [x0, x1] = [-31, -21.6];
  const hall = (y0, y1) => [gable(x0, y0, x1, y1, 1.5, 2.6), eastWall(x1, y0 + 0.7, y1 - 0.7, 0, 1.2, "dark")];
  return [
    shadow(x0, 9, x1, 16, 2),
    hall(9, 12.4),
    hall(12.6, 16),
    Array.from({ length: 7 }, (_, n) => southWall(16, x0 + 0.4 + n * 1.3, x0 + 1.2 + n * 1.3, 0, 0.72, n % 2 ? "pane" : "dark")),
    sign([x0 + 1.1, 16, 0.86], "KINGS MARKET", 0.62, 6),
  ];
}

function museum() {
  const [x0, y0, x1, y1] = [-17, 21, -9.6, 26];
  const middle = (x0 + x1) / 2;
  return [
    shadow(x0, y0, x1, y1, 2.6),
    block(x0 - 0.4, y0 - 0.2, x1 + 0.4, y1 + 1.1, 0.15),
    block(x0, y0, x1, y1, 2.2, 0.15),
    eastWall(x1, 22, 25, 0.8, 1.8, "glass"),
    southWall(y1, middle - 2.6, middle + 2.6, 0.15, 1.7, "dark"),
    [0, 1, 2, 3, 4, 5].map((n) => block(middle - 2.75 + n * 1.02, y1 + 0.5, middle - 2.4 + n * 1.02, y1 + 0.8, 1.6, 0.15)),
    block(middle - 3, y1, middle + 3, y1 + 0.9, 0.5, 1.75),
    face([[middle - 3.1, y1 + 0.9, 2.25], [middle + 3.1, y1 + 0.9, 2.25], [middle, y1 + 0.9, 3.35]], "face"),
    face([[middle + 3.1, y1 + 0.9, 2.25], [middle, y1 + 0.9, 3.35], [middle, y1 - 1.4, 3.35], [middle + 3.1, y1 - 1.4, 2.35]], "side"),
    sign([middle - 1.7, y1 + 0.9, 1.84], "MUSEUM", 0.42, 3.4),
  ];
}

function ferry() {
  const boat = (x, y) => [
    face([[x - 2.6, y - 0.8, 0.7], [x + 2, y - 0.8, 0.7], [x + 3.4, y, 0.8], [x + 2, y + 0.8, 0.7], [x - 2.6, y + 0.8, 0.7]], "face"),
    face([[x - 2.6, y + 0.8, 0], [x + 1.8, y + 0.8, 0], [x + 3.1, y, 0], [x + 3.4, y, 0.8], [x + 2, y + 0.8, 0.7], [x - 2.6, y + 0.8, 0.7]], "side"),
    block(x - 2, y - 0.5, x + 1.2, y + 0.5, 0.7, 0.7),
    southWall(y + 0.5, x - 1.8, x + 1, 0.9, 1.2, "pane"),
    block(x - 0.2, y - 0.35, x + 0.9, y + 0.35, 0.45, 1.4),
    block(x - 1.4, y - 0.2, x - 1, y + 0.2, 0.7, 1.4, ["dark", "dark", "dark"]),
  ];
  return [
    block(77, 25.2, 88, 26.1, 0.25),
    [79, 81.5, 84, 86.5].map((x) => line([[x, 26.1, 0.25], [x, 26.1, 0.75]])),
    shadow(71.5, 23, 77, 26.4, 1.5),
    block(71.5, 23, 77, 26.4, 1.4),
    southWall(26.4, 71.9, 76.6, 0.2, 0.75, "pane"),
    eastWall(77, 24.6, 25.8, 0, 1, "dark"),
    sign([72, 26.4, 0.86], "FERRIES", 0.52, 3.2),
    boat(83.6, 28),
  ];
}

const gasholder = (x, y, height) => [shadow(x - 1.4, y - 1.4, x + 1.4, y + 1.4, height), drum(x, y, 1.7, height)];

function church() {
  const [x, y] = [23.4, 57.6];
  const tip = project(x + 0.8, y + 0.8, 7.4);
  const [w, s, e] = [project(x, y + 1.6, 3.6), project(x + 1.6, y + 1.6, 3.6), project(x + 1.6, y, 3.6)];
  return [
    shadow(x - 4.4, y, x + 1.6, y + 2, 3),
    gable(x - 4.4, y - 0.3, x, y + 1.9, 1.4, 2.6),
    block(x, y, x + 1.6, y + 1.6, 3.6),
    southWall(y + 1.6, x + 0.55, x + 1.05, 2.3, 3.1, "dark"),
    eastWall(x + 1.6, y + 0.55, y + 1.05, 2.3, 3.1, "dark"),
    svg("path", { d: `M${w}L${s}L${tip}Z`, class: "m-face" }),
    svg("path", { d: `M${s}L${e}L${tip}Z`, class: "m-side" }),
  ];
}

const crane = (x, y) => {
  const steel = { class: "k-steel", "stroke-width": 0.12 };
  return [
    [[0, 0], [1.6, 0], [0, 1.2], [1.6, 1.2]].map(([a, b]) => line([[x + a, y + b, 0], [x + a, y + b, 3.4]], steel)),
    block(x, y, x + 1.6, y + 1.2, 0.45, 3.4),
    line([[x + 0.8, y + 0.6, 3.85], [x + 0.8, y + 0.6, 5.6], [x + 6, y + 0.6, 4], [x - 1.6, y + 0.6, 4], [x + 0.8, y + 0.6, 5.6]], steel),
    line([[x + 5, y + 0.6, 4], [x + 5, y + 0.6, 1.8]]),
    block(x + 4.6, y + 0.3, x + 5.5, y + 0.9, 0.5, 1.3, ["face", "dark", "dark"]),
  ];
};

const PARKS = [[42, 20.2, 53.4, 29.4], [-45.6, -17.6, -34.8, -6.8]];
const pathsOf = ([x0, y0, x1, y1]) => [x0 + (x1 - x0) * 0.42, y0 + (y1 - y0) * 0.38];
const pondOf = (sides) => {
  const [mx, my] = pathsOf(sides);
  return [(mx + sides[2]) / 2 + 0.2, (my + sides[3]) / 2 + 0.2];
};

function park(sides) {
  const [x0, y0, x1, y1] = sides;
  const [mx, my] = pathsOf(sides);
  const [cx, cy] = project(...pondOf(sides));
  return [
    ground(x0, y0, x1, y1, "park"),
    ground(x0, my - 0.35, x1, my + 0.35, "road"),
    ground(mx - 0.35, y0, mx + 0.35, y1, "road"),
    drum(mx, my, 1.1, 0, 0, ["road", "road"]),
    drum(mx, my, 0.45, 0.25),
    svg("ellipse", { cx, cy, rx: 3, ry: 1.5, class: "m-water" }),
  ];
}
export const layParks = () => PARKS.map(park);

export function parkTrees() {
  const random = dice(29);
  return PARKS.flatMap(([x0, y0, x1, y1]) => {
    const [mx, my] = pathsOf([x0, y0, x1, y1]);
    const [px, py] = pondOf([x0, y0, x1, y1]);
    return Array.from({ length: 46 }, () => [x0 + 0.6 + random() * (x1 - x0 - 1.2), y0 + 0.6 + random() * (y1 - y0 - 1.2), 0.42 + random() * 0.26])
      .filter(([x, y]) => Math.min(Math.abs(x - mx), Math.abs(y - my)) > 0.9 && Math.hypot(x - mx, y - my) > 1.9 && Math.hypot(x - px, y - py) > 2.7)
      .map((spot) => leafy(...spot));
  });
}

// [spot, drawing, how far down the page it stands, the space it takes up there]
export const SIGHTS = [
  ["airport", airport, 36, [51, 12, 34, 24]],
  ["arena", arena, 55, [-36, 26, 9, 8]],
  ["hospital", hospital, 61, [31, 29, 10, 9]],
  ["market", market, -12, [-34, -6, 11, 8]],
  ["museum", museum, 10, [-33, 5, 9, 7]],
  ["ferry", ferry, 101, [47, 53, 14, 8]],
  ["church", church, 80, [-30, 40, 6, 8]],
  ["crane", () => crane(62, 43), 106, [16, 51, 7, 8]],
  ["crane", () => crane(60, 49), 110, [10, 53, 7, 8]],
  ["gasholder", () => gasholder(58.5, 10.6, 2.6), 69, [41, 34, 5, 6]],
  ["gasholder", () => gasholder(62.6, 10.6, 2), 73, [45, 36, 5, 6]],
];
