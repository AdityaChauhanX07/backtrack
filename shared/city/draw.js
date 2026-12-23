// Solids for the city drawing. x runs right along Station Road, y runs down College Walk
// and z goes up. project() turns them into the drawing's own units.
//
// Every surface has a name rather than a colour, so city.css can draw day and night.

import { svg } from "../dom.js";

export const project = (x, y, z = 0) => [(x - y) * 0.866, (x + y) * 0.5 - z];

// The spot on the ground at a point in the drawing's own units.
export const under = (x, y) => [y + x / 1.732, y - x / 1.732];

const trail = (points) => `M${points.map((point) => project(...point).map((n) => n.toFixed(2)).join(" ")).join("L")}`;

export const outline = (points) => `${trail(points)}Z`;
export const face = (points, surface, more) => svg("path", { d: outline(points), class: `m-${surface}`, ...more });
export const line = (points, more) => svg("path", { d: trail(points), fill: "none", ...more });

export const ground = (x0, y0, x1, y1, surface, z = 0, more) =>
  face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], surface, more);
export const southWall = (y, a, b, low, high, surface) => face([[a, y, low], [b, y, low], [b, y, high], [a, y, high]], surface);
export const eastWall = (x, a, b, low, high, surface) => face([[x, a, low], [x, b, low], [x, b, high], [x, a, high]], surface);

export const block = (x0, y0, x1, y1, height, z = 0, [top, south, east] = ["face", "face", "side"]) => [
  southWall(y1, x0, x1, z, z + height, south),
  eastWall(x1, y0, y1, z, z + height, east),
  ground(x0, y0, x1, y1, top, z + height),
];

// An upright cylinder.
export function drum(x, y, r, height, z = 0, [top, side] = ["face", "side"]) {
  const [cx, high] = project(x, y, z + height);
  const low = high + height;
  const [rx, ry] = [r * 1.2247, r * 0.7071];
  return [
    svg("path", { d: `M${cx - rx} ${high}V${low}A${rx} ${ry} 0 0 0 ${cx + rx} ${low}V${high}Z`, class: `m-${side}` }),
    svg("ellipse", { cx, cy: high, rx, ry, class: `m-${top}` }),
  ];
}

export function shadow(x0, y0, x1, y1, height) {
  const [dx, near, far] = [height * 0.8, height * 0.2, height * 0.5];
  return face([[x0, y1], [x1, y1], [x1, y0], [x1 + dx, y0 + near], [x1 + dx, y1 + far], [x0 + dx, y1 + far]], "shadow", { stroke: "none" });
}

export function gable(x0, y0, x1, y1, eaves, ridge) {
  const middle = (y0 + y1) / 2;
  const over = 0.18;
  const tiles = [0.25, 0.5, 0.75].map((up) => {
    const y = y1 + over - up * (y1 - middle + over);
    const z = eaves - 0.08 + up * (ridge - eaves + 0.14);
    return line([[x0 - over, y, z], [x1 + over, y, z]]);
  });
  return [
    southWall(y1, x0, x1, 0, eaves, "face"),
    face([[x1, y0, 0], [x1, y1, 0], [x1, y1, eaves], [x1, middle, ridge], [x1, y0, eaves]], "side"),
    face([[x0 - over, y1 + over, eaves - 0.08], [x1 + over, y1 + over, eaves - 0.08], [x1 + over, middle, ridge + 0.06], [x0 - over, middle, ridge + 0.06]], "face"),
    tiles,
  ];
}

// Lettering painted along a street or fixed to a wall.
const PLANES = { street: "0.866 0.5 -0.866 0.5", lane: "0.866 -0.5 0.866 0.5", south: "0.866 0.5 0 1", east: "0.866 -0.5 0 1" };

export const lettering = (plane, at, text, size, more) =>
  svg("text", { transform: `matrix(${PLANES[plane]} ${project(...at).join(" ")})`, "font-size": size, class: "m-street", stroke: "none", ...more }, text);

export const tree = (x, y, size = 0.55, poplar = false) => {
  const [a, b] = project(x, y);
  const top = b - 0.55;
  const trunk = svg("path", { d: `M${a} ${b}V${top + 0.1}`, "stroke-width": 0.09 });
  if (poplar) {
    const wide = size * 0.9;
    const tip = top - size * 3.8;
    const crown = `M${a} ${top}C${a - wide} ${top - 0.3} ${a - size * 0.6} ${top - size * 3} ${a} ${tip}C${a + size * 0.6} ${top - size * 3} ${a + wide} ${top - 0.3} ${a} ${top}Z`;
    return [trunk, svg("path", { d: crown, class: "m-face" }), svg("path", { d: `M${a + size * 0.08} ${top - 0.1}V${top - size * 2.6}`, fill: "none" })];
  }
  const centre = top - size * 0.8;
  const shade = `M${a + size * 0.2} ${centre + size * 0.95}A${size} ${size} 0 0 0 ${a + size * 0.95} ${centre - size * 0.2}`;
  return [trunk, svg("circle", { cx: a, cy: centre, r: size, class: "m-face" }), svg("path", { d: shade, fill: "none" })];
};
