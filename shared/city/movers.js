// Who and what moves through the streets.

import { svg } from "../dom.js";
import { block, eastWall, lettering, line, project, shadow, southWall } from "./draw.js";

const bold = { "font-weight": 700, class: "m-name" };

export function drawBus({ x, y, along, route = "" }) {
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
          lettering("south", [x - 0.45, y + b, 0.28], route, 0.34, bold),
          wheel(x - 0.85, y + b),
          wheel(x + 0.85, y + b),
        ]
      : [
          eastWall(x + a, y - b + 0.55, y + b - 0.12, 0.62, 1.05, "bus-glass"),
          eastWall(x + a, y - b + 0.12, y - b + 0.42, 0.2, 1.05, "dark"),
          southWall(y + b, x - a + 0.08, x + a - 0.08, 0.5, 1.02, "bus-glass"),
          lettering("east", [x + a, y + 0.4, 0.28], route, 0.34, bold),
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
