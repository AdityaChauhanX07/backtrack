// The rest of Riverton's buildings and trees, laid out from a fixed seed so they never change.
//
// Each comes as { depth, at, draw, windows, cast }. depth is how far down the page it stands,
// at is the space it takes up there, and cast is the box that throws its shadow. Nothing is
// drawn until the camera first sees it.

import { svg } from "../dom.js";
import { block, outline, project } from "./draw.js";
import { KEPT, ROADS, countryside, isWater, onPaper, partOf } from "./layout.js";

const lerp = (a, b, part) => a + (b - a) * part;
export const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// How each part of town is built: plot size, the gap round a building, how much is left to
// trees, and what stands there.
const GRAIN = {
  centre: { plot: 3.7, gap: 0.35, green: 0.05, sorts: ["flat", "flat", "bands"] },
  old: { plot: 2.35, gap: 0.12, green: 0.07, sorts: ["gable", "gable", "gable", "flat"] },
  port: { plot: 5.4, gap: 0.6, green: 0.04, sorts: ["gable", "flat", "bands"] },
  homes: { plot: 3.1, gap: 0.62, green: 0.3, sorts: ["gable", "gable", "flat"] },
  mixed: { plot: 3.3, gap: 0.4, green: 0.14, sorts: ["gable", "flat", "flat", "bands"] },
};

function heightIn(part, x, y, random) {
  if (part === "old") return 0.9 + random() * 0.7;
  if (part === "homes") return 0.8 + random() * 0.5;
  if (part === "port") return 1.1 + random() * 1.1;
  const low = 1 + random() * 2;
  if (part !== "centre") return low;
  const fromMiddle = Math.hypot((x + 12) / 16, (y + 26) / 14);
  return low + Math.max(0, 1 - fromMiddle) * (4 + random() * 9);
}

// Windows go in three long paths, because there are thousands. Some rooms have a light on,
// which only shows at night.
function windowsOf({ x0, y0, x1, y1, height, sort, seed }) {
  const random = dice(seed);
  const paths = { south: "", east: "", lamp: "" };
  const add = (wall, points) => {
    paths[random() < 0.3 ? "lamp" : wall] += outline(points);
  };
  for (let z = 0.4; z + 0.5 < height; z += 0.8) {
    if (sort === "bands") {
      add("south", [[x0 + 0.2, y1, z], [x1 - 0.2, y1, z], [x1 - 0.2, y1, z + 0.35], [x0 + 0.2, y1, z + 0.35]]);
      add("east", [[x1, y0 + 0.2, z], [x1, y1 - 0.2, z], [x1, y1 - 0.2, z + 0.35], [x1, y0 + 0.2, z + 0.35]]);
      continue;
    }
    for (let a = x0 + 0.3; a + 0.35 < x1; a += 0.62) add("south", [[a, y1, z], [a + 0.3, y1, z], [a + 0.3, y1, z + 0.42], [a, y1, z + 0.42]]);
    for (let a = y0 + 0.3; a + 0.35 < y1; a += 0.62) add("east", [[x1, a, z], [x1, a + 0.3, z], [x1, a + 0.3, z + 0.42], [x1, a, z + 0.42]]);
  }
  return svg("g", { class: "fine" }, Object.entries(paths).map(([name, d]) => svg("path", { d, class: `m-window-${name}` })));
}

// From far off at night, a few rooms are enough to say somebody's home.
function lightsOf({ x0, x1, y1, height }, random) {
  const lights = Array.from({ length: 1 + Math.min(4, Math.floor(height / 1.5)) }, () => {
    const [a, z] = [lerp(x0 + 0.2, x1 - 0.5, random()), lerp(0.4, Math.max(0.5, height - 0.6), random())];
    return outline([[a, y1, z], [a + 0.4, y1, z], [a + 0.4, y1, z + 0.4], [a, y1, z + 0.4]]);
  });
  return svg("path", { d: lights.join(""), class: "m-window-lamp glow", stroke: "none" });
}

// Two paths for a whole building, one for each shade.
function wallsOf({ x0, y0, x1, y1, height, sort }) {
  const front = outline([[x0, y1, 0], [x1, y1, 0], [x1, y1, height], [x0, y1, height]]);
  if (sort !== "gable") {
    const roof = outline([[x0, y0, height], [x1, y0, height], [x1, y1, height], [x0, y1, height]]);
    return [outline([[x1, y0, 0], [x1, y1, 0], [x1, y1, height], [x1, y0, height]]), front + roof];
  }
  const middle = (y0 + y1) / 2;
  const ridge = height + (y1 - y0) * 0.3;
  const over = 0.14;
  const roof = outline([[x0 - over, y1 + over, height - 0.06], [x1 + over, y1 + over, height - 0.06], [x1 + over, middle, ridge], [x0 - over, middle, ridge]]);
  return [outline([[x1, y0, 0], [x1, y1, 0], [x1, y1, height], [x1, middle, ridge - 0.05], [x1, y0, height]]), front + roof];
}

function drawBuilding(box) {
  const { x0, y0, x1, y1, height, sort, seed } = box;
  const random = dice(seed);
  const [side, front] = wallsOf(box);
  const parts = [svg("path", { d: side, class: "m-side" }), svg("path", { d: front, class: "m-face" })];
  if (sort !== "gable" && height > 1.4 && random() < 0.55) {
    parts.push(block(lerp(x0, x1, 0.2), lerp(y0, y1, 0.2), lerp(x0, x1, 0.55), lerp(y0, y1, 0.6), height > 5 ? 0.7 : 0.4, height));
  }
  if (random() < 0.4) parts.push(lightsOf(box, random));
  return parts;
}

function building(box) {
  const { x0, y0, x1, y1, height } = box;
  const [a, b] = project((x0 + x1) / 2, (y0 + y1) / 2);
  return {
    depth: (x0 + x1 + y0 + y1) / 2,
    at: [a, b - height / 2, 3.4, 2.4 + height / 2],
    cast: box,
    draw: () => drawBuilding(box),
    windows: () => windowsOf(box),
  };
}

// A tree here is one stroke, so there can be hundreds.
export function leafy(x, y, size) {
  const [a, b] = project(x, y);
  const top = b - 0.5;
  const centre = top - size * 0.8;
  const d = `M${a} ${b}V${top}M${a - size} ${centre}a${size} ${size} 0 1 0 ${size * 2} 0a${size} ${size} 0 1 0 ${-size * 2} 0`;
  return { depth: x + y, at: [a, centre, 1, 1.4], draw: () => svg("path", { d, class: "m-face" }) };
}

// The land between the streets, cut up where the streets are far apart.
function blocksAlong(axis) {
  const kerbs = ROADS.filter(([along]) => along === axis).flatMap(([, low, high]) => [low, high]).sort((a, b) => a - b);
  const edges = [-140, ...kerbs, 140];
  const blocks = [];
  for (let i = 0; i < edges.length; i += 2) {
    const [from, to] = [edges[i], edges[i + 1]];
    const pieces = to - from > 20 ? Math.round((to - from) / 14) : 1;
    for (let n = 0; n < pieces; n++) blocks.push([lerp(from, to, n / pieces), lerp(from, to, (n + 1) / pieces)]);
  }
  return blocks;
}

const kept = (x0, y0, x1, y1) => KEPT.some(([a, b, c, d]) => x0 < c && x1 > a && y0 < d && y1 > b);
const byWater = (x0, y0, x1, y1) =>
  [[x0 - 0.7, y0 - 0.7], [x1 + 0.7, y0 - 0.7], [x0 - 0.7, y1 + 0.7], [x1 + 0.7, y1 + 0.7], [(x0 + x1) / 2, (y0 + y1) / 2]].some(([x, y]) => isWater(x, y));

// Near the campus, a tall building right behind a street would hide it.
function headroom(x, y) {
  if (x < -21 || x > 41 || y < -4.5 || y > 41) return Infinity;
  return Math.min(9, ...ROADS.map(([axis, , high]) => (axis === "x" ? x : y) - high).filter((gap) => gap > 0));
}

function fillBlock([left, right], [top, end], random) {
  const part = partOf((left + right) / 2, (top + end) / 2);
  const { plot, gap, green, sorts } = GRAIN[part];
  const [cols, rows] = [right - left, end - top].map((long) => Math.max(1, Math.round((long - 0.8) / plot)));
  const [wide, deep] = [(right - left - 0.8) / cols, (end - top - 0.8) / rows];
  const standing = [];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const [x, y] = [left + 0.45 + i * wide, top + 0.45 + j * deep];
      const [x0, y0] = [x + gap * (0.4 + random() * 0.6), y + gap * (0.4 + random() * 0.6)];
      const [x1, y1] = [x + wide - gap * (0.2 + random() * 0.8), y + deep - gap * (0.2 + random() * 0.8)];
      const trees = random() < Math.max(green, countryside(x, y));
      const sort = sorts[Math.floor(random() * sorts.length)];
      const height = Math.min(heightIn(part, x, y, random), headroom(x, y));
      if (!onPaper(x, y) || kept(x0, y0, x1, y1) || byWater(x0, y0, x1, y1)) continue;
      if (trees || height < 0.6) {
        if (random() < countryside(x, y) * 0.6) continue;
        for (let n = 0; n < (part === "homes" ? 3 : 2); n++) standing.push(leafy(lerp(x0, x1, random()), lerp(y0, y1, random()), 0.38 + random() * 0.22));
        continue;
      }
      const roof = height > 3 && sort === "gable" ? "flat" : sort;
      standing.push(building({ x0, y0, x1, y1, height: roof === "gable" ? Math.min(height, 1.4) : height, sort: roof, seed: Math.floor(random() * 1e9) + 1 }));
    }
  }
  return standing;
}

export function layTown() {
  const random = dice(11);
  const across = blocksAlong("y");
  return blocksAlong("x").flatMap((x) => across.flatMap((y) => fillBlock(x, y, random)));
}

// A shadow falls on the ground, so each neighbourhood's can be one shape.
export function shadowsOf(standing) {
  const cells = new Map();
  for (const { cast, at } of standing) {
    if (!cast) continue;
    const cell = `${Math.floor(at[0] / 26)} ${Math.floor(at[1] / 26)}`;
    const { x0, y0, x1, y1, height } = cast;
    const [dx, near, far] = [height * 0.8, height * 0.2, height * 0.5];
    cells.set(cell, (cells.get(cell) ?? "") + outline([[x0, y1], [x1, y1], [x1, y0], [x1 + dx, y0 + near], [x1 + dx, y1 + far], [x0 + dx, y1 + far]]));
  }
  return [...cells.values()].map((d) => svg("path", { d, class: "m-shadow", stroke: "none" }));
}
