// Riverton: the ground, the streets and everything standing on them.

import { svg } from "../dom.js";
import { CAMPUS, CAMPUS_TREES, FOOTPATHS } from "./campus.js";
import { face, ground, lettering, line, outline, tree } from "./draw.js";
import { RAIL, ROADS, banks, isSea, isWater, onPaper, river, sea } from "./layout.js";
import { DESK_SPOTS } from "./places.js";
import { SIGHTS, layParks, parkTrees } from "./sights.js";
import { layTown, shadowsOf } from "./town.js";

const CROSSINGS = [[16, 8.1], [16, 17.2], [14.9, 18, true], [14.9, 6, true]];

function streets() {
  const lengthwise = ROADS.filter(([axis]) => axis === "x");
  const across = ROADS.filter(([axis]) => axis === "y");
  // Where two streets meet there is no kerb.
  const junctions = lengthwise.flatMap(([, x0, x1, top, end]) =>
    across
      .filter(([, y0, y1, left, right]) => left < x1 && right > x0 && top < y1 && end > y0)
      .map(([, y0, y1]) => outline([[x0 - 0.03, y0 - 0.03], [x1 + 0.03, y0 - 0.03], [x1 + 0.03, y1 + 0.03], [x0 - 0.03, y1 + 0.03]])),
  );
  const lanes = ROADS.map(([axis, low, high, from, to]) => {
    const middle = (low + high) / 2;
    return line(axis === "x" ? [[middle, from], [middle, to]] : [[from, middle], [to, middle]], { class: "k-lane", "stroke-dasharray": ".5 .7" });
  });
  const stripes = CROSSINGS.flatMap(([x, y, turned]) =>
    [0.1, 0.4, 0.7, 1, 1.3].map((step) =>
      turned
        ? ground(x, y + step, x + 0.75, y + step + 0.15, "stripe", 0, { stroke: "none" })
        : ground(x + step, y, x + step + 0.15, y + 0.75, "stripe", 0, { stroke: "none" }),
    ),
  );
  return [
    ROADS.map(([axis, low, high, from, to]) => (axis === "x" ? ground(low, from, high, to, "road") : ground(from, low, to, high, "road"))),
    svg("path", { d: junctions.join(""), class: "m-road", stroke: "none" }),
    svg("g", { class: "fine" }, lanes, stripes),
    FOOTPATHS.map((sides) => ground(...sides, "road")),
  ];
}

function water() {
  const waves = [];
  const wave = (x, y, long) => {
    if (onPaper(x, y) && isWater(x, y) && isWater(x + long, y)) waves.push(outline([[x, y], [x + long, y]]));
  };
  for (let n = 0; n < 34; n++) wave(-20 + n * 2.9, 33 + ((n * 7) % 5) * 0.95, 1.3);
  for (let x = 40; x < 130; x += 4.3) {
    for (let y = -30; y < 110; y += 3.1) if (isSea(x, y)) wave(x + (Math.abs(y * 7) % 4), y, 1.6);
  }
  return [
    face(sea, "water"),
    face(river, "water", { stroke: "none" }),
    banks.map((bank) => line(bank.filter(([x, y]) => !isSea(x, y)))),
    svg("path", { d: waves.join(""), fill: "none", class: "k-wave" }),
  ];
}

function railway() {
  const [low, high] = RAIL;
  const track = (y) => [
    line([[-150, y], [56, y]], { class: "k-sleepers", "stroke-width": 0.8, "stroke-dasharray": ".16 .34", "stroke-linecap": "butt" }),
    line([[-150, y - 0.22], [56, y - 0.22]]),
    line([[-150, y + 0.22], [56, y + 0.22]]),
  ];
  const platform = ground(-7, high - 0.1, 5, high + 0.6, "face", 0.2);
  return [track(low + 0.6), track(low + 2.1), platform];
}

const streetNames = () => [
  lettering("street", [4.4, 7.25], "Station Road", 0.62),
  lettering("street", [18.6, 19.25], "North Gate Road", 0.62),
  lettering("lane", [17.2, 16.6], "College Walk", 0.62),
];

// A place with a desk on the network is drawn in ink, and one without stays faint.
const withDesk = new Set(Object.values(DESK_SPOTS));

export function drawCity() {
  const town = layTown();
  const standing = [
    ...town,
    ...parkTrees(),
    ...CAMPUS_TREES.map(([x, y, size, poplar]) => ({ depth: x + y, draw: () => tree(x, y, size, poplar) })),
    ...CAMPUS.map(([draw, depth]) => ({ depth, look: "inked", draw })),
    ...SIGHTS.map(([id, draw, depth, at]) => ({ depth, at, look: withDesk.has(id) ? "inked" : "", draw })),
  ].sort((a, b) => a.depth - b.depth);
  for (const item of standing) item.node = svg("g", { style: "display: none", ...(item.look && { class: item.look }) });

  const node = svg(
    "g",
    { class: "city" },
    svg("rect", { x: -260, y: -160, width: 520, height: 340, class: "m-paper", stroke: "none" }),
    water(),
    layParks(),
    railway(),
    streets(),
    svg("g", { class: "fine" }, streetNames()),
    lettering("street", [2, 35.6], "River Hart", 1.2),
    shadowsOf(town),
    standing.map((item) => item.node),
  );

  // Shows what the camera can see, and draws it the first time. Windows wait until it's close.
  function see([x0, y0, x1, y1], close) {
    for (const item of standing) {
      const [x, y, wide, high] = item.at ?? [];
      const shown = !item.at || (x + wide > x0 && x - wide < x1 && y + high > y0 && y - high < y1);
      if (shown !== Boolean(item.shown)) {
        item.node.style.display = shown ? "" : "none";
        item.shown = shown;
      }
      if (!shown) continue;
      if (item.draw) {
        item.node.append(...[item.draw()].flat(Infinity));
        item.draw = null;
      }
      if (close && item.windows) {
        item.node.children[1].after(item.windows());
        item.windows = null;
      }
    }
  }
  return { node, see };
}
