// The shape of Riverton: streets, water, and which part of town a street is in.

import { project, under } from "./draw.js";

// [axis, low edge, high edge, from, to]. The axis is the one that stays the same.
export const ROADS = [
  ["x", -104, -102.6, -80, 60], ["x", -90, -88.6, -80, 60], ["x", -76, -74.6, -80, 60], ["x", -62, -60.6, -80, 48], ["x", -48, -46.4, -80, 38],
  ["x", -34, -32.6, -80, 96], ["x", -20, -18.6, -80, 96], ["x", -8, -6.4, -80, 96], ["x", 16, 17.6, -80, 96], ["x", 28, 29.6, -80, 90],
  ["x", 40, 41.4, -6, 84], ["x", 54, 55.4, -6, 62], ["x", 68, 69.4, -6, 22.4],
  ["y", -74, -72.6, -80, 130], ["y", -60, -58.6, -80, 130], ["y", -46, -44.6, -120, 118], ["y", -33, -31.6, -120, 29.6], ["y", -20, -18.6, -120, 29.6],
  ["y", -6, -4.6, -130, 92], ["y", 6, 7.6, -130, 84], ["y", 18, 19.6, -130, 78], ["y", 30, 31.4, -90, 66], ["y", 40, 41.4, -19, 57],
  ["y", 52, 53.4, -34, 62], ["y", 64, 65.4, -48, 54], ["y", 76, 77.4, -48, 44],
];
export const RAIL = [-3.7, -0.7];

// The river comes in from the west, straightens past the campus and meets the sea.
const RIVER = 3;
const riverAt = (x) => (x < -22 ? 35 + 0.013 * (x + 22) ** 2 : 35);
const COAST = [[150, -90], [122, -44], [106, -18], [92, 4], [82, 20], [74.5, 30], [73, 40], [66, 52], [57, 64], [46, 80], [35, 96], [18, 122]];

function smooth(points, steps = 8) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    for (let step = 0; step < steps; step++) {
      const t = step / steps;
      out.push([0, 1].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t ** 2 + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3)));
    }
  }
  return [...out, points.at(-1)];
}

export const sea = [...smooth(COAST), [160, 150], [190, -90]];

const bends = [];
for (let x = -111; x <= 78; x += x < -22 ? 3 : 12) bends.push([x, riverAt(x)]);
const bank = (side) =>
  bends.map(([x, y], i) => {
    const [a, b] = [bends[Math.max(0, i - 1)], bends[Math.min(bends.length - 1, i + 1)]];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const long = Math.hypot(dx, dy);
    const wide = RIVER + Math.max(0, x - 58) * 0.12;
    return [x - (dy / long) * wide * side, y + (dx / long) * wide * side];
  });
export const banks = [bank(1), bank(-1)];
export const river = [...banks[0], ...[...banks[1]].reverse()];

// Asked thousands of times while the town is laid out, so it skips what it can.
function area(shape) {
  const [west, north, south] = [Math.min(...shape.map(([x]) => x)), Math.min(...shape.map(([, y]) => y)), Math.max(...shape.map(([, y]) => y))];
  return (x, y) => {
    if (x < west || y < north || y > south) return false;
    let odd = false;
    for (let i = 0; i < shape.length; i++) {
      const a = shape[i];
      const b = shape[i ? i - 1 : shape.length - 1];
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd;
    }
    return odd;
  };
}
export const isSea = area(sea);
const isRiver = area(river);
export const isWater = (x, y) => isSea(x, y) || isRiver(x, y);

// Land the town leaves alone.
export const KEPT = [
  [5.5, 8, 16, 18], [17.6, 8.6, 25, 18], [5, 19.6, 16, 27], [18.4, 20, 26.4, 26], [-5, -0.5, 5, 6], // the campus and Central Station
  [30, -36, 74, -7], // the airport
  [-5.6, 42, 15.4, 51.6], // the arena
  [41.8, 8, 53.6, 17.6], // the hospital
  [-32.2, 8, -20.4, 17.6], // the market
  [-18.2, 20, -8.4, 29.6], // the museum
  [41.8, 20, 53.6, 29.6], [-46, -18, -34.4, -6.4], // parks
  [70, 14, 90, 31], // the ferry
  [18.4, 56, 27.6, 61], [58, 41.6, 67.8, 51.8], [56, 8, 67.6, 17.6], // the church, the cranes and the gasholders
  [-130, RAIL[0] - 0.4, 78, RAIL[1] + 0.3],
];

// A street belongs to the first of these it falls in.
const PARTS = [
  ["centre", [-34, -46, 16, -6]],
  ["old", [-34, 41, 44, 96]],
  ["port", [54, -5, 90, 64]],
  ["homes", [-140, -100, -47, 130]],
  ["homes", [-140, -100, 150, -46]],
];
// The city thins out into trees towards the west and the north.
export function countryside(x, y) {
  const [a, b] = project(x, y);
  return Math.max(0, Math.min(1, Math.max((-84 - a) / 40, (-36 - b) / 24, (a - 92) / 24)));
}
export const partOf = (x, y) => PARTS.find(([, [x0, y0, x1, y1]]) => x > x0 && x < x1 && y > y0 && y < y1)?.[0] ?? "mixed";

// What to look at to take in the city. A phone has room for the middle of it.
const corners = (x0, y0, x1, y1) => [under(x0, y0), under(x1, y0), under(x0, y1), under(x1, y1)];
export const OVERVIEW = {
  wide: { points: corners(-44, -20, 62, 50), areas: [["Northfield", -40, -14], ["Kingsgate", 20, -15.5], ["Hartwell campus", 13, 26.8], ["Old Town", -50, 41], ["Harbour", 27, 44]] },
  phone: { points: corners(-31, -14, 27, 36), areas: [["Kingsgate", 3, -8.5], ["Hartwell campus", 13, 26.8]] },
};

// How far the drawing goes, in its own units.
export function onPaper(x, y) {
  const [a, b] = project(x, y);
  return a > -136 && a < 112 && b > -56 && b < 80;
}
