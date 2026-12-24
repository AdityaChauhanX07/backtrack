// Where things are on the map, and the ways between them.

import { project } from "./draw.js";

// Corners and doors people pass. The last two lists say which are joined, by road or on foot.
const CORNERS = {
  west: [-12, 6.6],
  station: [-0.5, 6.6],
  "station door": [-0.5, 5.3],
  "bus stop": [2.5, 6.6],
  "station corner": [16.9, 6.6],
  green: [16.9, 11],
  "library steps": [14.2, 11],
  "library door": [14.2, 12.4],
  "library path": [15.5, 12.4],
  "kiosk path": [15.5, 17.4],
  kiosk: [11.6, 17.9],
  "café path": [15.5, 16.7],
  "café door": [20.5, 16.7],
  "café corner": [21.5, 16.7],
  "north gate": [21.5, 18.6],
  "north stop": [24.5, 18.6],
  "halls corner": [25.4, 18.6],
  "halls door": [25.4, 22.4],
  avenue: [40.7, 18.6],
  east: [46, 18.6],
  "gate corner": [15.5, 18.6],
  "lodge corner": [13, 18.6],
  "lodge path": [13, 21.7],
  "lodge door": [11.7, 21.7],
  quad: [14.2, 25],
  meadow: [19.4, 11],
  "bridge end": [16.9, 18.6],
  "airport door": [40.7, -8.4],
  "airport corner": [40.7, -5.3],
  "airport road": [16.9, -5.3],
  "arena corner": [16.9, 47],
  "arena door": [11.2, 47],
  "museum road": [-7.2, 18.6],
  "museum corner": [-7.2, 27.9],
  "museum door": [-13.3, 27.9],
  "market corner": [-26.5, 18.6],
  "market door": [-26.5, 16.9],
  "hospital corner": [49, 18.6],
  "hospital door": [49, 16.6],
  "park corner": [40.7, 23.7],
  "park gate": [45, 23.7],
  "ferry corner": [78, 18.6],
  "ferry door": [78, 24.9],
};
const ROADS = [
  ["west", "station"], ["station", "bus stop"], ["bus stop", "station corner"], ["station corner", "green"], ["gate corner", "bridge end"], ["bridge end", "north gate"],
  ["gate corner", "lodge corner"], ["north gate", "north stop"], ["north stop", "halls corner"], ["halls corner", "avenue"], ["avenue", "east"],
  ["airport corner", "airport road"], ["airport road", "station corner"], ["bridge end", "arena corner"], ["lodge corner", "museum road"], ["museum road", "museum corner"],
  ["museum road", "market corner"], ["east", "hospital corner"], ["hospital corner", "ferry corner"], ["avenue", "park corner"],
];
const FOOTPATHS = [
  ["station", "station door"], ["green", "library steps"], ["library steps", "library door"], ["library door", "library path"], ["library path", "café path"],
  ["café path", "kiosk path"], ["kiosk path", "gate corner"], ["kiosk path", "kiosk"], ["café path", "café door"], ["café door", "café corner"],
  ["café corner", "north gate"], ["lodge corner", "lodge path"], ["lodge path", "lodge door"], ["lodge path", "quad"], ["halls corner", "halls door"], ["green", "meadow"],
  ["airport door", "airport corner"], ["arena corner", "arena door"], ["museum corner", "museum door"], ["market corner", "market door"], ["hospital corner", "hospital door"],
  ["park corner", "park gate"], ["ferry corner", "ferry door"],
];

// sign is where a sign's pole stands. left hangs the sign the other way, clear of its neighbours.
// closest is as near as the camera goes to somewhere big.
const SPOTS = {
  station: { door: "station door", sign: [-0.5, 3.4, 3.5] },
  library: { door: "library door", sign: [10.6, 13.2, 3.4] },
  cafe: { door: "café door", sign: [21.4, 14, 2.05], left: true },
  lodge: { door: "lodge door", sign: [9.9, 22.2, 2.3], left: true },
  halls: { door: "halls door", sign: [22.2, 22.8, 1.6], left: true },
  kiosk: { door: "kiosk", sign: [11.4, 16.7, 0.8] },
  quad: { door: "quad", sign: [14.2, 25, 0.2] },
  meadow: { door: "meadow", sign: [19.4, 11, 0.2] },
  airport: { door: "airport door", sign: [40.3, -11.6, 2.6], closest: 26 },
  arena: { door: "arena door", sign: [4.8, 46.8, 2.8], left: true },
  museum: { door: "museum door", sign: [-13.3, 24, 2.6], left: true },
  market: { door: "market door", sign: [-26.3, 12.5, 2.6], left: true },
  hospital: { door: "hospital door", sign: [45.5, 10.5, 4.6] },
  park: { door: "park gate", sign: [45, 23.7, 0.2] },
  ferry: { door: "ferry door", sign: [74.2, 24.7, 1.5] },
  arriving: { door: "bus stop", sign: [2.5, 6.6, 0.4] },
  leaving: { door: "north stop", sign: [24.5, 18.6, 0.3], left: true },
};

export const DESK_SPOTS = { transit: "station", library: "library", cafe: "cafe", security: "lodge", airport: "airport" };

// The big places nobody runs a desk for yet.
export const WITHOUT_DESK = [["airport", "Airport"], ["hospital", "Hospital"], ["arena", "Arena"], ["market", "Kings Market"], ["museum", "Museum"], ["ferry", "Ferries"]].filter(
  ([id]) => !Object.values(DESK_SPOTS).includes(id),
);

const NAMED = [
  [/\b(bus|tram|route|line)\b/i, "ride"],
  [/airport|flight|\bgate \d/i, "airport"],
  [/ferr(y|ies)|harbour|harbor|\bpier\b/i, "ferry"],
  [/station|platform/i, "station"],
  [/kiosk/i, "kiosk"],
  [/library|reading room|stacks/i, "library"],
  [/juniper|caf[eé]/i, "cafe"],
  [/hospital|clinic/i, "hospital"],
  [/arena|stadium|concert/i, "arena"],
  [/market|\bmall\b|\bshops?\b/i, "market"],
  [/museum|gallery/i, "museum"],
  [/lecture|class|seminar|hall/i, "halls"],
  [/lodge|security/i, "lodge"],
  [/quad|gym|campus|grounds/i, "quad"],
  [/\bpark\b/i, "park"],
];

const named = (place) => NAMED.find(([pattern]) => pattern.test(place))?.[1];

export const spotAt = (id) => ({ id, at: CORNERS[SPOTS[id].door], ...SPOTS[id] });
// A desk with no building on the map stands on the grass.
export const deskSpot = (id) => spotAt(DESK_SPOTS[id] ?? "meadow");
export const spotOf = (place) => {
  const id = named(place);
  return id && spotAt(id === "ride" ? "arriving" : id);
};

// Finds each stop of a day. A bus at the start brings the owner in, and one at the end takes
// them away. One in between has no place of its own yet: it's somewhere on the way. A place
// the map doesn't have goes on the grass, so it still gets its sign.
function placeStops(stops) {
  const ids = stops.map(({ place }) => named(place) ?? "meadow");
  const last = ids.findLastIndex((id) => id !== "ride");
  return ids.map((id, index) => {
    if (id !== "ride") return spotAt(id);
    if (index === 0) return { ...spotAt("arriving"), ride: true };
    return index > last ? { ...spotAt("leaving"), ride: true } : { id: `ride ${index}`, aboard: true };
  });
}

const ways = new Map(Object.keys(CORNERS).map((name) => [name, []]));
for (const [list, road] of [[ROADS, true], [FOOTPATHS, false]]) {
  for (const [a, b] of list) {
    const [[ax, ay], [bx, by]] = [CORNERS[a], CORNERS[b]];
    const length = Math.hypot(ax - bx, ay - by);
    ways.get(a).push({ to: b, length, road });
    ways.get(b).push({ to: a, length, road });
  }
}

// The shortest way between two corners, as [name, reached by road] pairs.
function wayBetween(from, to) {
  const best = new Map([[from, { length: 0, steps: [[from, false]] }]]);
  const open = [from];
  while (open.length) {
    open.sort((a, b) => best.get(a).length - best.get(b).length);
    const here = open.shift();
    if (here === to) break;
    const { length, steps } = best.get(here);
    for (const way of ways.get(here)) {
      const total = length + way.length;
      if (total >= (best.get(way.to)?.length ?? Infinity)) continue;
      best.set(way.to, { length: total, steps: [...steps, [way.to, way.road]] });
      open.push(way.to);
    }
  }
  return best.get(to).steps;
}

const between = ([ax, ay], [bx, by], part) => [ax + (bx - ax) * part, ay + (by - ay) * part];

// Rounds each corner, so a line reads as one drawn stroke.
function rounded(points) {
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [before, corner, after] = points.slice(i - 1, i + 2);
    const toward = (end) => between(corner, end, Math.min(0.5, 0.7 / Math.hypot(end[0] - corner[0], end[1] - corner[1])));
    const [start, end] = [toward(before), toward(after)];
    for (let part = 0; part <= 1; part += 0.125) out.push(between(between(start, corner, part), between(corner, end, part), part));
  }
  return [...out, points.at(-1)];
}

// A line someone or something travels. at(part) is where they are that far along it.
function journey(points) {
  const path = rounded(points);
  const reach = [0];
  for (let i = 1; i < path.length; i++) reach.push(reach[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const total = reach.at(-1);
  const at = (part) => {
    const far = Math.max(0, Math.min(1, part)) * total;
    const next = Math.max(1, reach.findIndex((length) => length >= far));
    const [a, b] = [path[next - 1], path[next]];
    const [x, y] = between(a, b, (far - reach[next - 1]) / (reach[next] - reach[next - 1] || 1));
    return { x, y, along: Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? "x" : "y" };
  };
  // The first time the line comes closest to a point, looking onwards from a given part.
  const nearest = ([x, y], from = 0) => {
    let [best, least] = [from, Infinity];
    for (let part = from; part <= 1; part += 0.002) {
      const here = at(part);
      const away = Math.hypot(here.x - x, here.y - y);
      if (away < least - 0.02) [best, least] = [part, away];
    }
    return best;
  };
  const d = `M${path.map((point) => project(...point).map((n) => n.toFixed(2)).join(" ")).join("L")}`;
  return { d, total, at, nearest };
}

const cornersOf = (steps) => steps.map(([name]) => CORNERS[name]).filter((point, index, list) => point !== list[index - 1]);

// Where a ride along these steps starts and ends: at the first road, and at the last.
function rideAlong(steps) {
  const roads = steps.map(([, byRoad], index) => (byRoad ? index : 0)).filter(Boolean);
  return roads.length ? [CORNERS[steps[roads[0] - 1][0]], CORNERS[steps[roads.at(-1)][0]]] : null;
}

// The owner's whole day: a spot for each stop, and the line through them. parts says how far
// along the line each stop is.
export function planDay(stops) {
  const spots = placeStops(stops);
  const anchors = spots.filter(({ aboard }) => !aboard);
  const doors = anchors.map(({ door }) => door);
  const cameByBus = anchors[0].ride;
  const leftByBus = anchors.length > 1 && anchors.at(-1).ride;
  if (cameByBus) doors.unshift("west");
  if (leftByBus) doors.push("east");
  const legs = doors.slice(1).map((door, index) => wayBetween(doors[index], door));
  const points = cornersOf(legs.flat());
  const line = journey(points.length > 1 ? points : [anchors[0].at, anchors[0].at.map((n) => n + 0.01)]);

  let part = 0;
  const reached = anchors.map(({ at }) => (part = line.nearest(at, part)));
  const parts = spots.map((spot) => reached[anchors.indexOf(spot)]);

  const rides = [];
  // A bus at the start carries the owner along the road, as far as the first footpath.
  if (cameByBus) {
    const onward = legs[1] ?? [];
    const foot = onward.findIndex(([, byRoad], index) => index > 0 && !byRoad);
    rides.push([0, foot > 0 ? line.nearest(CORNERS[onward[foot - 1][0]]) : 1]);
  }
  if (leftByBus) rides.push([reached.at(-1), 1]);
  for (let index = 1; index < spots.length; index++) {
    if (!spots[index].aboard) continue;
    const before = parts[index - 1];
    const next = spots.findIndex((spot, later) => later > index && !spot.aboard);
    parts[index] = before + (parts[next] - before) / (next - index + 1);
    const { x, y } = line.at(parts[index]);
    Object.assign(spots[index], { at: [x, y], sign: [x, y, 0.8] });
    const ride = rideAlong(legs[anchors.indexOf(spots[next]) - (cameByBus ? 0 : 1)]);
    if (ride) rides.push([line.nearest(ride[0], reached[anchors.indexOf(spots[next]) - 1]), line.nearest(ride[1], before)]);
  }
  return { spots, line: { ...line, parts, onBus: (where) => rides.some(([from, to]) => where >= from && where < to) } };
}

// The way a desk's van takes something to the next desk.
export function moveJourney(from, to) {
  return journey(cornersOf(wayBetween(deskSpot(from).door, deskSpot(to).door)).map(([x, y]) => [x + 0.1, y + 0.5]));
}
