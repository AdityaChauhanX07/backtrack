// The Hartwell campus and Central Station, where the four story desks are.

import { svg } from "../dom.js";
import { block, eastWall, face, gable, ground, lettering, line, project, shadow, southWall } from "./draw.js";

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
export const CAMPUS = [
  [library, 24],
  [cafe, 34.8],
  [lodge, 32.4],
  [station, 3],
  [lectureHalls, 44.5],
  [kiosk, 28.4],
  [() => busStop(2.6, 5.5), 7.5],
  [() => busStop(24.6, 17.5), 41.5],
];

export const FOOTPATHS = [[14.5, 11, 16, 12.9], [14.6, 12.9, 15.8, 18], [15.8, 16.1, 25, 17.2], [12.4, 19.6, 13.6, 22.4], [11.4, 21.2, 12.4, 22.2], [22.8, 12.6, 24.6, 16.1], [24.9, 19.6, 25.9, 23.2]];
export const CAMPUS_TREES = [
  [6.2, 9, 0.6], [6.1, 10.9, 0.45], [6.2, 13, 0.62], [6.1, 16.8, 0.5], [13.5, 17.3, 0.45], [27.2, 21.4, 0.5], [27.1, 23.4, 0.6], [18.8, 25.2, 0.5], [23.8, 10, 0.6],
  [26, 16.6, 0.5], [6, 21, 0.6], [6.6, 22.3, 0.42], [6.4, 24.8, 0.6], [9, 25.8, 0.5], [12.6, 25.4, 0.62], [13.9, 25.9, 0.42], [18.5, 9.6, 0.5, true],
  [19.3, 9.6, 0.5, true], [20.1, 9.6, 0.5, true], [15.1, 21, 0.4, true], [15.1, 22, 0.4, true], [15.1, 23, 0.4, true],
];
