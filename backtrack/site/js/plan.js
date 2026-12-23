// Decides which desks to ask and what to tell them. Plain functions, so the bench and the
// tests can run them without a page.

import { OLPK_VERSION, categoryOf, colourFamily, kindOf } from "./olpk/vocab.js";
import { sayDay, span } from "./olpk/when.js";

const DAY = 86_400_000;
const MAX_STOPS = 8;

// The runtime allows four partner calls a message. One is kept back for a desk that an
// item was moved to.
const FIRST_ASKS = 3;

// What the registry is asked, and what a desk is told about a claim. The places and the claim
// itself travel as private context.
export const REQUESTS = {
  places: "Which desks cover the places on this journey?",
  claim: "Start a claim for the item this owner picked. Open your claim window.",
  status: "Check the state of this owner's claim.",
  pickup: "Book a pickup for this owner's approved claim. Open your pickup window.",
  report: "Take a lost report from this owner. Open your report window.",
};

export function readItem({ kind, category, colour, size }) {
  const known = kindOf(kind, category) ?? kindOf(kind);
  return {
    category: known ? categoryOf(known) : category,
    kind: known,
    said: known ?? (String(kind ?? "").trim().slice(0, 40) || category),
    colour: String(colour ?? "").trim().toLowerCase().slice(0, 20) || null,
    family: colourFamily(colour),
    size: size ?? null,
  };
}

export function readStops(stops) {
  return stops.slice(0, MAX_STOPS).map(({ place, from, to }) => ({
    place: String(place).trim().slice(0, 60),
    ...span(from, to),
  }));
}

export function buildQuery({ item, day, stops }) {
  const starts = stops.map((stop) => stop.from).filter(Boolean).sort();
  const ends = stops.flatMap((stop) => [stop.to, stop.from]).filter(Boolean).sort();
  // Without an end time for the last stop, the thing could have gone any time that day.
  const last = stops.at(-1);
  return {
    olpk: OLPK_VERSION,
    category: item.category,
    ...(item.kind && { kind: item.kind }),
    colour_family: item.family ? [item.family] : [],
    lost_from: `${day}T${starts[0] ?? "00:00"}`,
    lost_to: `${day}T${last?.to && last.to >= (ends.at(-1) ?? "") ? last.to : "23:59"}`,
  };
}

export function requestText({ item, day }, query) {
  const thing = [item.colour, item.said].filter(Boolean).join(" ");
  const hours = query.lost_to.endsWith("23:59")
    ? `from ${query.lost_from.slice(11)}`
    : `${query.lost_from.slice(11)} to ${query.lost_to.slice(11)}`;
  return `Search found items: ${thing}, lost ${sayDay(day)}, ${hours}. Rough matches only.`;
}

// What a search would do now: who gets asked, and in which words.
export function prepareSearch({ item, day, stops }, answered, leads) {
  const query = buildQuery({ item, day, stops });
  return { ...planSearch({ day, stops, answered, leads }), query, request: requestText({ item, day }, query) };
}

// Where a desk's holding rule says an item handed in that day would be by now.
export function likelyMoved(desk, day, now = Date.now()) {
  return Boolean(desk.transfers_to) && (now - Date.parse(day)) / DAY > desk.holding_days;
}

// answered: ids of the desks this case has heard from. A day with more desks than one message
// can ask is finished by searching again.
// leads: ids of desks an item was passed on to. They needn't be on the route, and go first.
export function planSearch({ day, stops, answered = [], leads = [] }, now = Date.now()) {
  const desks = new Map();
  for (const { desk } of stops) {
    if (desk && !desks.has(desk.id)) desks.set(desk.id, { ...desk, moved: likelyMoved(desk, day, now) });
  }
  for (const id of leads) if (!desks.has(id)) desks.set(id, { id });
  const unheard = [...desks.values()]
    .filter(({ id }) => !answered.includes(id))
    .sort((a, b) => Number(leads.includes(b.id)) - Number(leads.includes(a.id)));
  // Once everyone has answered, searching again starts over.
  const round = unheard.length ? unheard : [...desks.values()];
  const keep = unheard.length ? answered : [];
  const ask = round.slice(0, FIRST_ASKS);
  const settled = [...keep, ...ask.map(({ id }) => id)];
  const next = new Map();
  for (const desk of ask) {
    const target = desk.transfers_to;
    if (desk.moved && !settled.includes(target.id)) next.set(target.id, target);
  }
  return { ask, next: [...next.values()], later: round.slice(FIRST_ASKS), keep };
}

