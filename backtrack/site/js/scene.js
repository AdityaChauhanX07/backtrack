// What the map shows at each step.

import { $ } from "../shared/dom.js";
import { openStage } from "../shared/city/stage.js";
import { wide } from "../shared/city/string.js";
import { DESK_SPOTS, moveJourney, planDay, spotAt } from "../shared/city/places.js";
import { wearColour } from "../shared/things.js";
import { caseFile } from "./case.js";
import { live } from "./live.js";
import { PARTNERS } from "./partners.js";
import { heldAt, movedFrom, sender } from "./steps.js";
import { sayDay, sayMoment } from "./olpk/when.js";
import { shortName } from "./words.js";

const stage = openStage($("#stage"), { panel: $("#sheet") });

// The day as a line on the map. Worked out again only when the stops change.
let day = { key: "" };
function theDay() {
  const { stops } = caseFile.state;
  const key = JSON.stringify(stops.map(({ place }) => place));
  if (key !== day.key) {
    day = { key, ...planDay(stops) };
    stage.setDay(day.line);
  }
  return day;
}

const deskSpot = (id) => spotAt(DESK_SPOTS[id]);
const minutes = (time) => (time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : null);
const clock = (at) => `${String(Math.floor(at / 60) % 24).padStart(2, "0")}:${String(Math.floor(at % 60)).padStart(2, "0")}`;

function signStops(describe) {
  const { spots } = theDay();
  const shown = new Map();
  caseFile.state.stops.forEach((stop, index) => {
    const spot = spots[index];
    const words = describe(stop, spot);
    if (!words) return;
    const { note, look } = words;
    const before = shown.get(spot.id);
    shown.set(spot.id, { spot, name: shortName(stop.place), note: before?.note && note && before.note !== note ? `${before.note}, ${note}` : note, look });
  });
  for (const [id, { spot, name, ...rest }] of shown) stage.sign(id, spot, name, rest);
}

// A day across the city, seen from higher up than one on the campus.
const isFar = (line) => line.total > 100;

// A sign with a time on it needs more headroom.
const wholeDay = ({ times } = {}) => {
  const { spots } = theDay();
  const far = isFar(day.line);
  const side = far ? (wide.matches ? 9 : 14) : 2.4;
  stage.fly(1000, spots.flatMap(({ at, sign }) => [at, sign]), { most: 50, side, above: wide.matches ? 3 : times ? 6.6 : 4.6 });
};

function atDesk(id, note) {
  const spot = deskSpot(id);
  const [x, y] = spot.at;
  stage.clearSigns();
  stage.sign(id, spot, PARTNERS[id].short_name, { note, look: "yes" });
  const from = movedFrom();
  const { desks, claim } = caseFile.state;
  const { moved_to: to, moved_on: when } = desks[from]?.candidates[0] ?? {};
  const passed = to === id && (!claim || caseFile.current().desk === id);
  if (passed) {
    stage.sign(from, deskSpot(from), PARTNERS[from].short_name, { note: when && `until ${sayDay(when)}` });
    stage.setMove(moveJourney(DESK_SPOTS[from], DESK_SPOTS[id]));
  }
  stage.show({ day: caseFile.state.item ? 1 : 0, move: passed ? 1 : 0, from: null, mover: null });
  stage.hold(caseFile.thing(), { x, y }, wide.matches ? 88 : 68);
  stage.fly(1000, [[x + 1.3, y], spot.sign], { most: spot.closest ?? (wide.matches ? 66 : 44), side: 2, above: 2, left: spot.left ? 90 : 0 });
}

// The number on the bus the owner is on, going to a stop or leaving the one before.
const routeTo = (stops, index) => [stops[index], stops[index - 1]].map((stop) => stop?.place.match(/\b(?:bus|tram|route|line) (\w{1,3})\b/i)?.[1]).find(Boolean);

async function playDay() {
  const going = stage.begin();
  const { spots, line } = theDay();
  const { stops } = caseFile.state;
  const [time, where] = [$("#time"), $("#where")];
  const legs = stops.map(({ place, from }, index) => ({ end: line.parts[index], place, at: minutes(from), spot: spots[index], route: routeTo(stops, index) }));
  if (stops.length > 1 && spots.at(-1).ride) legs.push({ end: 1, route: routeTo(stops, stops.length) });
  const [close, pace, longest] = isFar(line) ? [24, 70, 2600] : [40, 220, 1800];
  const follow = ({ x, y }) => [[[x, y], [x + 1, y + 1]], { most: close, side: 4, above: 4 }];

  let part = 0;
  let now = (legs.find(({ at }) => at !== null)?.at ?? 550) - 10;
  stage.clearSigns();
  stage.show({ day: 0, move: 0, from: null, token: null, mover: { ...line.at(0), bus: line.onBus(0), route: legs[0].route } });
  await stage.fly(1500, ...follow(line.at(0)));
  if (!going()) return;
  for (const { end, place, at, spot, route } of legs) {
    const [from, since, until] = [part, now, at ?? now];
    const took = Math.max(500, Math.min(longest, (end - from) * line.total * pace));
    await stage.play(took, (k) => {
      const along = from + (end - from) * k;
      const here = line.at(along);
      stage.show({ day: along, mover: { ...here, bus: line.onBus(along), route } });
      stage.look(...follow(here));
      time.textContent = clock(since + (until - since) * k);
    });
    if (!going()) return;
    [part, now] = [end, until];
    if (!place) continue;
    where.textContent = place;
    stage.sign(spot.id, spot, shortName(place), { note: at === null ? "" : clock(at) });
    await stage.pause(450);
    if (!going()) return;
  }
  caseFile.update({ retraced: true });
}

async function playMove() {
  const going = stage.begin();
  const from = movedFrom();
  const { moved_to: to, moved_on: when } = caseFile.state.desks[from].candidates[0];
  const way = moveJourney(DESK_SPOTS[from], DESK_SPOTS[to]);
  stage.clearSigns();
  stage.sign(from, deskSpot(from), PARTNERS[from].short_name, { note: "had one like it", look: "yes" });
  stage.setMove(way);
  stage.show({ day: 1, move: 0, from: null, mover: null });
  stage.hold(caseFile.state.item, way.at(0), 60);
  stage.fly(1000, [deskSpot(from).sign, deskSpot(from).at, deskSpot(to).sign], { side: 3.6 });
  await stage.pause(1100);
  if (!going()) return;
  stage.sign(from, deskSpot(from), PARTNERS[from].short_name, { note: when ? `until ${sayDay(when)}` : "passed it on" });
  await stage.play(2300, (part) => {
    stage.show({ move: part });
    stage.hold(caseFile.state.item, way.at(part), 60);
  });
  await stage.pause(300);
  if (going()) caseFile.update({ followed: true });
}

const ANSWERS = {
  match: { note: "has one like it", look: "yes" },
  moved: { note: "passed it on", look: "yes" },
  none: { note: "not here", look: "off" },
  error: { note: "no answer", look: "off" },
  declined: { note: "not asked", look: "off" },
  replied: { note: "answered" },
};

function signAnswers() {
  const { desks, skip, stops } = caseFile.state;
  const { spots } = theDay();
  const atAPlace = new Set(stops.filter((_, index) => !spots[index].aboard).map(({ desk }) => desk?.id));
  signStops(({ desk }, { aboard }) => {
    if (!desk) return { note: "no desk", look: "off" };
    // The station's sign already speaks for the bus that took them there.
    if (aboard && atAPlace.has(desk.id)) return null;
    if (live.asking.has(desk.id)) return { note: "asking" };
    return ANSWERS[desks[desk.id]?.status] ?? (live.doing === "search" && !skip.includes(desk.id) ? { note: "asking" } : { note: "not asked", look: "off" });
  });
}

// Holds the lost thing where the owner last had it. at counts stops, and can fall between two.
export function lastHadAt(at) {
  const { line } = theDay();
  const before = Math.min(Math.floor(at), line.parts.length - 1);
  const [a, b] = [line.parts[before], line.parts[before + 1] ?? line.parts[before]];
  const part = a + (b - a) * (at - before);
  stage.show({ from: [part, Math.max(part, line.parts.at(-1))] });
  stage.hold(caseFile.state.item, line.at(part), 50);
}

export function signDesks(asked) {
  signStops(({ desk }) => (desk && asked.includes(desk.id) ? {} : { look: "off" }));
}

export const glide = (from, to, each) => {
  stage.begin();
  return stage.play(140, (k) => each(from + (to - from) * k));
};

const quietDay = () => stage.show({ day: 1, move: 0, from: null, mover: null, token: null });

function overview() {
  stage.clearSigns();
  const [x, y] = spotAt("arriving").at;
  stage.show({ day: 0, move: 0, from: null, token: null, mover: { x, y, along: "x", bus: true, route: "42" } });
  stage.overview({ named: true });
}

const claimDesk = () => caseFile.current()?.desk ?? heldAt();

const scenes = {
  tell: overview,
  reading: overview,
  day: playDay,
  places() {
    stage.clearSigns();
    quietDay();
    signStops(({ from }) => ({ note: from }));
    wholeDay({ times: true });
  },
  ask() {
    stage.clearSigns();
    quietDay();
    wholeDay();
  },
  asking() {
    stage.clearSigns();
    quietDay();
    lastHadAt(caseFile.state.last);
    wholeDay({ times: true });
  },
  permission() {
    const [id] = live.prompts.keys();
    const spot = deskSpot(id);
    const from = deskSpot(sender(id) ?? id);
    stage.clearSigns();
    stage.sign(id, spot, PARTNERS[id].short_name, { note: "ask them?", look: "yes" });
    stage.look([from.at, from.sign, spot.sign, spot.at], { side: 1, above: 4, left: spot.left ? 110 : 0 });
  },
  moving: playMove,
  found: () => atDesk(heldAt(), "has one like it"),
  waiting: () => atDesk(claimDesk(), "checking your answers"),
  evidence: () => atDesk(claimDesk(), "wants one more detail"),
  approved: () => atDesk(claimDesk(), "it's yours"),
  refused: () => atDesk(claimDesk(), "still there"),
  expired: () => atDesk(claimDesk(), "claim closed"),
  booked() {
    const { desk, slot } = caseFile.current();
    atDesk(desk, slot && sayMoment(slot));
  },
  collected: () => atDesk(claimDesk(), "handed over"),
};
scenes.answers = scenes.asking;

// Asking a desk for its window doesn't change where things are.
const SAME_PLACE = ["window", "typing"];

let shown = "";
export function renderScene(step) {
  const { claim, stops } = caseFile.state;
  const key = JSON.stringify([step, claim, stops.map(({ place }) => place)]);
  if (!SAME_PLACE.includes(step) && key !== shown) {
    shown = key;
    wearColour(caseFile.thing()?.colour);
    stage.begin();
    scenes[step]();
  }
  if (step === "asking" || step === "answers") signAnswers();
}
