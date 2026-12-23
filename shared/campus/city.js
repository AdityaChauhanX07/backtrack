// The Hartwell campus and the streets around it. The named buildings are where the desks
// are. Everything else is filler, laid out from a fixed seed so it never changes.

import { svg } from "../dom.js";
import { block, eastWall, face, gable, ground, lettering, line, outline, project, shadow, southWall, tree } from "./draw.js";

const bold = { "font-weight": 700, class: "m-name" };

function library() {
  const [x0, y0, x1, y1, height] = [7.4, 10.8, 14, 15.6, 2.75];
  const windows = [0, 1, 2, 3, 4, 5].map((n) => {
    const a = x0 + 0.4 + n * 0.98;
    return [southWall(y1, a, a + 0.56, 0.5, 2.2, "pane"), line([[a, y1, 1.35], [a + 0.56, y1, 1.35]]), line([[a + 0.28, y1, 0.5], [a + 0.28, y1, 2.2]])];
  });
  return [
    shadow(x0, y0, x1, y1, height),
    block(x0 - 0.5, y0 - 0.3, x1 + 0.5, y1 + 0.5, 0.1),
    block(x0 - 0.25, y0 - 0.15, x1 + 0.25, y1 + 0.25, 0.1, 0.1),
    block(x0, y0, x1, y1, height, 0.2),
    windows,
    line([[x0, y1, 2.42], [x1, y1, 2.42], [x1, y0, 2.42]]),
    lettering("south", [x0 + 0.42, y1, 2.52], "HARTWELL LIBRARY", 0.42, { ...bold, textLength: 5.7 }),
    eastWall(x1, 11.2, 12.6, 0.2, 2, "dark"),
    line([[x1, 11.9, 0.2], [x1, 11.9, 2]], { class: "k-face" }),
    [13.1, 14, 14.9].map((a) => eastWall(x1, a, a + 0.5, 0.5, 2.2, "glass")),
    block(9, 12, 12.4, 14.4, 0.45, height + 0.2),
    [9.68, 10.36, 11.04, 11.72].map((a) => line([[a, 12, height + 0.65], [a, 14.4, height + 0.65]])),
    [8, 8.5, 9, 9.5].map((a) => line([[a, 16.5, 0], [a, 16.5, 0.35], [a, 16.9, 0.35], [a, 16.9, 0]])),
  ];
}

function cafe() {
  const [x0, y0, x1, y1, height] = [19.5, 12.6, 22.8, 15.4, 2.05];
  const stripes = 13;
  const wide = (x1 - x0) / stripes;
  const awning = Array.from({ length: stripes }, (_, n) => {
    const a = x0 + n * wide;
    return face([[a, y1, 1.42], [a + wide, y1, 1.42], [a + wide, y1 + 0.7, 1.1], [a, y1 + 0.7, 1.1]], n % 2 ? "face" : "dark");
  });
  const table = ([x, y]) => {
    const [a, b] = project(x, y);
    return [
      svg("path", { d: `M${a} ${b}v-.5M${a - 0.55} ${b + 0.12}v-.3h.24M${a + 0.55} ${b - 0.04}v-.3h-.24`, fill: "none" }),
      svg("ellipse", { cx: a, cy: b - 0.5, rx: 0.36, ry: 0.19, class: "m-face" }),
    ];
  };
  return [
    shadow(x0, y0, x1, y1, height),
    block(x0, y0, x1, y1, height),
    block(x0 + 0.5, y0 + 0.4, x0 + 1.1, y0 + 1, 0.55, height),
    southWall(y1, 19.8, 21.1, 0.35, 1.2, "pane"),
    southWall(y1, 21.5, 22.3, 0, 1.2, "dark"),
    eastWall(x1, 13, 14.9, 0.45, 1.25, "glass"),
    line([[x1, 13.95, 0.45], [x1, 13.95, 1.25]]),
    awning,
    lettering("south", [x0 + 0.85, y1, 1.57], "Juniper", 0.5, bold),
    [[23.7, 15.2], [23.7, 13.6]].map(table),
  ];
}

function lodge() {
  const [x0, y0, x1, y1, eaves] = [8.4, 21, 11.4, 23.4, 1.25];
  return [
    shadow(x0, y0, x1, y1, eaves),
    gable(x0, y0, x1, y1, eaves, 2.3),
    [8.8, 10.2].map((a) => [southWall(y1, a, a + 0.85, 0.4, 0.95, "pane"), line([[a + 0.42, y1, 0.4], [a + 0.42, y1, 0.95]])]),
    eastWall(x1, 21.4, 22, 0, 1, "dark"),
    eastWall(x1, 22.4, 22.95, 0.4, 0.95, "glass"),
    block(8.9, 21.7, 9.3, 22.1, 0.6, 1.8),
  ];
}

function station() {
  const [a, b] = project(-0.5, 3.4, 2.75);
  return [
    shadow(-4, 1, 3, 4.6, 2),
    block(-4, 1, 3, 4.6, 1.9),
    [0, 1, 2, 3, 4, 5, 6, 7].map((n) => southWall(4.6, -3.7 + n * 0.85, -3.15 + n * 0.85, 0, 1.1, "pane")),
    lettering("south", [-2.7, 4.6, 1.33], "CENTRAL STATION", 0.42, { ...bold, textLength: 4.4 }),
    block(-1.2, 2, 0.2, 3.4, 1.5, 1.9),
    svg("ellipse", { cx: a, cy: b, rx: 0.36, ry: 0.42, class: "m-face" }),
    svg("path", { d: `M${a} ${b}v-.26M${a} ${b}l.18 .1`, fill: "none" }),
  ];
}

function lectureHalls() {
  const [x0, y0, x1, y1, height] = [19.8, 21.2, 24.6, 24.4, 1.55];
  return [
    shadow(x0, y0, x1, y1, height),
    block(x0, y0, x1, y1, height),
    [0, 1, 2, 3, 4, 5].map((n) => southWall(y1, x0 + 0.3 + n * 0.72, x0 + 0.72 + n * 0.72, 0.25, 0.95, "pane")),
    [0, 1, 2, 3].map((n) => eastWall(x1, y0 + 0.3 + n * 0.72, y0 + 0.72 + n * 0.72, 0.25, 0.95, "glass")),
    lettering("south", [x0 + 0.5, y1, 1.08], "LECTURE HALLS", 0.38, { ...bold, textLength: 3.8 }),
    block(x0 + 0.8, y0 + 0.6, x1 - 0.8, y0 + 1.7, 0.5, height),
  ];
}

const kiosk = () => [
  block(10.8, 16.4, 12, 17, 0.75),
  southWall(17, 11, 11.8, 0.3, 0.6, "dark"),
  face([[10.7, 17, 0.8], [12.1, 17, 0.8], [12.1, 17.4, 0.65], [10.7, 17.4, 0.65]], "face"),
];

function busStop(x, y) {
  const [cx, cy] = project(x + 1, y, 1.4);
  return [
    line([[x + 1, y, 0], [x + 1, y, 1.25]]),
    block(x - 1, y - 0.1, x + 0.7, y, 1, 0.05),
    ground(x - 1.1, y - 0.15, x + 0.8, y + 0.5, "face", 1.1),
    svg("circle", { cx, cy, r: 0.2, class: "m-dark" }),
  ];
}

// The second number is how far down the page a building stands, which decides what it hides.
const LANDMARKS = [
  [library, 24],
  [cafe, 34.8],
  [lodge, 32.4],
  [station, 3],
  [lectureHalls, 44.5],
  [kiosk, 28.4],
  [() => busStop(2.6, 5.5), 7.5],
  [() => busStop(24.6, 17.5), 41.5],
];

const ROADS = [["y", 6, 7.6], ["x", 16, 17.6], ["y", 18, 19.6], ["x", -8, -6.4], ["x", 28, 29.6], ["y", 30, 31.4], ["y", -6, -4.6], ["x", 40, 41.4], ["y", 40, 41.4], ["x", -20, -18.6]];
const FOOTPATHS = [[14.5, 11, 16, 12.9], [14.6, 12.9, 15.8, 18], [15.8, 16.1, 25, 17.2], [12.4, 19.6, 13.6, 22.4], [11.4, 21.2, 12.4, 22.2], [22.8, 12.6, 24.6, 16.1], [24.9, 19.6, 25.9, 23.2]];
// Plots the filler buildings leave alone: the campus itself, and the river.
const CAMPUS = [[5.5, 8, 16, 18], [17.6, 8.6, 25, 18], [5, 19.6, 16, 27], [18.4, 20, 26.4, 26], [-5, -0.5, 5, 6], [-60, 32, 60, 38]];
const TREES = [
  [6.2, 9, 0.6], [6.1, 10.9, 0.45], [6.2, 13, 0.62], [6.1, 16.8, 0.5], [13.5, 17.3, 0.45], [27.2, 21.4, 0.5], [27.1, 23.4, 0.6], [18.8, 25.2, 0.5], [23.8, 10, 0.6],
  [26, 16.6, 0.5], [6, 21, 0.6], [6.6, 22.3, 0.42], [6.4, 24.8, 0.6], [9, 25.8, 0.5], [12.6, 25.4, 0.62], [13.9, 25.9, 0.42], [18.5, 9.6, 0.5, true],
  [19.3, 9.6, 0.5, true], [20.1, 9.6, 0.5, true], [15.1, 21, 0.4, true], [15.1, 22, 0.4, true], [15.1, 23, 0.4, true],
];

function streets() {
  const strip = ([axis, low, high], surface) => (axis === "x" ? ground(low, -60, high, 80, surface) : ground(-60, low, 80, high, surface));
  const lengthwise = ROADS.filter(([axis]) => axis === "x");
  const across = ROADS.filter(([axis]) => axis === "y");
  // Where two streets meet there is no kerb.
  const junctions = lengthwise.flatMap(([, x0, x1]) => across.map(([, y0, y1]) => ground(x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, "road", 0, { stroke: "none" })));
  const lanes = ROADS.map(([axis, low, high]) => {
    const middle = (low + high) / 2;
    return line(axis === "x" ? [[middle, -60], [middle, 80]] : [[-60, middle], [80, middle]], { class: "k-lane", "stroke-dasharray": ".5 .7" });
  });
  const crossings = [[16, 8.1], [16, 17.2], [14.9, 18, true], [14.9, 6, true]].flatMap(([x, y, turned]) =>
    [0.1, 0.4, 0.7, 1, 1.3].map((step) =>
      turned
        ? ground(x, y + step, x + 0.75, y + step + 0.15, "stripe", 0, { stroke: "none" })
        : ground(x + step, y, x + step + 0.15, y + 0.75, "stripe", 0, { stroke: "none" }),
    ),
  );
  return [ROADS.map((road) => strip(road, "road")), junctions, lanes, crossings, FOOTPATHS.map(([x0, y0, x1, y1]) => ground(x0, y0, x1, y1, "road"))];
}

function river() {
  const waves = Array.from({ length: 26 }, (_, n) => {
    const [x, y] = [-30 + n * 2.7, 33 + ((n * 7) % 5) * 0.95];
    return line([[x, y], [x + 1.3, y]]);
  });
  return [ground(-60, 32, 80, 38, "water"), waves];
}

// Windows go in three long paths, because there are thousands. Some rooms have a light on,
// which only shows at night.
function windows(x0, y0, x1, y1, height, inBands, random) {
  const paths = { south: "", east: "", lamp: "" };
  const add = (wall, points) => {
    paths[random() < 0.3 ? "lamp" : wall] += outline(points);
  };
  for (let z = 0.4; z + 0.5 < height; z += 0.8) {
    if (inBands) {
      add("south", [[x0 + 0.2, y1, z], [x1 - 0.2, y1, z], [x1 - 0.2, y1, z + 0.35], [x0 + 0.2, y1, z + 0.35]]);
      add("east", [[x1, y0 + 0.2, z], [x1, y1 - 0.2, z], [x1, y1 - 0.2, z + 0.35], [x1, y0 + 0.2, z + 0.35]]);
      continue;
    }
    for (let a = x0 + 0.3; a + 0.35 < x1; a += 0.62) add("south", [[a, y1, z], [a + 0.3, y1, z], [a + 0.3, y1, z + 0.42], [a, y1, z + 0.42]]);
    for (let a = y0 + 0.3; a + 0.35 < y1; a += 0.62) add("east", [[x1, a, z], [x1, a + 0.3, z], [x1, a + 0.3, z + 0.42], [x1, a, z + 0.42]]);
  }
  return Object.entries(paths).map(([name, d]) => svg("path", { d, class: `m-window-${name}` }));
}

function neighbourhood() {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const taken = (x0, y0, x1, y1) =>
    CAMPUS.some(([a, b, c, d]) => x0 < c && x1 > a && y0 < d && y1 > b) ||
    ROADS.some(([axis, low, high]) => (axis === "x" ? x0 < high + 0.3 && x1 > low - 0.3 : y0 < high + 0.3 && y1 > low - 0.3));
  // A tall building right behind a street would hide it.
  const headroom = (x, y) => Math.min(9, ...ROADS.map(([axis, , high]) => (axis === "x" ? x : y) - high).filter((gap) => gap > 0));

  const plots = [];
  for (let x = -22; x < 44; x += 3.4) {
    for (let y = -14; y < 44; y += 3.4) {
      const [wide, deep] = [1.9 + random() * 1.1, 1.9 + random() * 1.1];
      const height = Math.min(0.8 + random() * 2.6, headroom(x, y));
      const sort = random();
      const [x1, y1] = [x + wide, y + deep];
      if (taken(x, y, x1, y1)) continue;
      if (height < 0.6 || sort < 0.14) {
        plots.push([x + y + 2, [tree(x + 0.7, y + 0.8, 0.5, sort < 0.05), tree(x + 1.8, y + 1.2, 0.42), sort > 0.4 && tree(x + 1.1, y + 2.2, 0.5)]]);
      } else if (sort < 0.42) {
        const eaves = Math.min(height, 1.3);
        plots.push([x + y + (wide + deep) / 2, [shadow(x, y, x1, y1, height), gable(x, y, x1, y1, eaves, eaves + 0.8), windows(x, y, x1, y1, eaves, false, random)]]);
      } else {
        const roof = sort > 0.6 && height > 1.2 && block(x + 0.4, y + 0.4, x + 1.1, y + 1.2, 0.4, height);
        plots.push([x + y + (wide + deep) / 2, [shadow(x, y, x1, y1, height), block(x, y, x1, y1, height), windows(x, y, x1, y1, height, sort > 0.8, random), roof]]);
      }
    }
  }
  return plots;
}

export function drawCity() {
  const standing = [
    ...neighbourhood(),
    ...TREES.map(([x, y, size, poplar]) => [x + y, tree(x, y, size, poplar)]),
    ...LANDMARKS.map(([draw, depth]) => [depth, svg("g", { class: "landmark" }, draw())]),
  ];
  standing.sort(([a], [b]) => a - b);
  return svg(
    "g",
    { class: "city" },
    ground(-60, -60, 80, 80, "paper"),
    river(),
    streets(),
    lettering("street", [4.4, 7.25], "Station Road", 0.62),
    lettering("street", [18.6, 19.25], "North Gate Road", 0.62),
    lettering("lane", [17.2, 16.6], "College Walk", 0.62),
    lettering("street", [2, 35.6], "River Hart", 1),
    standing.map(([, drawing]) => drawing),
  );
}

export function drawBus({ x, y, along }) {
  const z = 0.16;
  const [a, b] = along === "x" ? [1.45, 0.48] : [0.48, 1.45];
  const wheel = (wx, wy) => {
    const [cx, cy] = project(wx, wy, z);
    return svg("ellipse", { cx, cy, rx: 0.17, ry: 0.21, class: "m-dark" });
  };
  const sides =
    along === "x"
      ? [
          southWall(y + b, x - a + 0.12, x + a - 0.55, 0.62, 1.05, "bus-glass"),
          [0.55, 1.05, 1.55].map((k) => line([[x - a + k, y + b, 0.62], [x - a + k, y + b, 1.05]], { class: "k-face" })),
          southWall(y + b, x + a - 0.42, x + a - 0.12, 0.2, 1.05, "dark"),
          eastWall(x + a, y - b + 0.08, y + b - 0.08, 0.5, 1.02, "bus-glass"),
          lettering("south", [x - 0.45, y + b, 0.28], "42", 0.34, bold),
          wheel(x - 0.85, y + b),
          wheel(x + 0.85, y + b),
        ]
      : [
          eastWall(x + a, y - b + 0.55, y + b - 0.12, 0.62, 1.05, "bus-glass"),
          eastWall(x + a, y - b + 0.12, y - b + 0.42, 0.2, 1.05, "dark"),
          southWall(y + b, x - a + 0.08, x + a - 0.08, 0.5, 1.02, "bus-glass"),
          lettering("east", [x + a, y + 0.4, 0.28], "42", 0.34, bold),
          wheel(x + a, y - 0.85),
          wheel(x + a, y + 0.85),
        ];
  return svg("g", { class: "actor", "stroke-width": 0.045 }, shadow(x - a, y - b, x + a, y + b, 0.7), block(x - a, y - b, x + a, y + b, 1.05, z, ["bus", "bus", "bus-side"]), sides);
}

export function drawWalker({ x, y }) {
  const [a, b] = project(x, y);
  const stride = Math.sin((x + y) * 5) * 0.17;
  return svg(
    "g",
    { class: "actor", "stroke-width": 0.13, "stroke-linecap": "round", fill: "none" },
    svg("path", { d: `M${a} ${b - 0.5}L${a + stride} ${b}M${a} ${b - 0.5}L${a - stride} ${b}` }),
    svg("path", { d: `M${a} ${b - 0.52}V${b - 0.86}`, "stroke-width": 0.3 }),
    svg("circle", { cx: a, cy: b - 1.24, r: 0.15, class: "m-name", stroke: "none" }),
  );
}
