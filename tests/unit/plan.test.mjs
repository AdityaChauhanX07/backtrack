import assert from "node:assert/strict";
import { before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "../../scripts/build.mjs";
import { ROOT } from "../../scripts/targets.mjs";

// The sites import each other's shared files by the paths they are published under.
const published = (path) => import(fileURLToPath(new URL(`dist/local/${path}`, ROOT)));

const library = { id: "library", holding_days: 3, transfers_to: { id: "security" } };
const cafe = { id: "cafe", holding_days: 7, transfers_to: { id: "security" } };
const transit = { id: "transit", holding_days: 30, transfers_to: null };
const now = Date.parse("2026-12-23T12:00Z");

let plan;
let registry;
before(async () => {
  await build("local");
  plan = await published("backtrack/public/js/plan.js");
  registry = await published("registry/public/js/find.js");
});

test("asks each desk once and keeps the likely next desk in hand", () => {
  const stops = [transit, library, cafe, transit].map((desk) => ({ desk }));
  const { ask, next, later } = plan.planSearch({ day: "2026-12-18", stops }, now);
  assert.deepEqual(ask.map(({ id }) => id), ["transit", "library", "cafe"]);
  assert.deepEqual(next.map(({ id }) => id), ["security"]);
  assert.deepEqual(later, []);
});

test("a second search asks the desks the first one had no room for", () => {
  const security = { id: "security", holding_days: 60, transfers_to: null };
  const stops = [transit, library, cafe, security].map((desk) => ({ desk }));
  const ids = (desks) => desks.map(({ id }) => id);
  const first = plan.planSearch({ day: "2026-12-22", stops }, now);
  assert.deepEqual(ids(first.later), ["security"]);
  const second = plan.planSearch({ day: "2026-12-22", stops, answered: ids(first.ask) }, now);
  assert.deepEqual(ids(second.ask), ["security"]);
  assert.deepEqual(second.keep, ["transit", "library", "cafe"]);
  const third = plan.planSearch({ day: "2026-12-22", stops, answered: ids(stops.map(({ desk }) => desk)) }, now);
  assert.deepEqual(ids(third.ask), ["transit", "library", "cafe"]);
  assert.deepEqual(third.keep, []);
});

test("a desk the item was passed on to is asked next, on the route or not", () => {
  const stops = [transit, library, cafe].map((desk) => ({ desk }));
  const { ask, keep } = plan.planSearch({ day: "2026-12-18", stops, answered: ["library", "cafe"], leads: ["security"] }, now);
  assert.deepEqual(ask.map(({ id }) => id), ["security", "transit"]);
  assert.deepEqual(keep, ["library", "cafe"]);
});

test("expects a move only once the holding time is over", () => {
  assert.equal(plan.likelyMoved(library, "2026-12-21", now), false);
  assert.equal(plan.likelyMoved(library, "2026-12-18", now), true);
  assert.equal(plan.likelyMoved(transit, "2026-11-01", now), false);
});

test("sends a rough query with no places in it", () => {
  const item = plan.readItem({ kind: "rucksack", category: "bag", colour: "navy" });
  const stops = plan.readStops([
    { place: "Bus 42", from: "9" },
    { place: "Hartwell Library", from: "09:30", to: "13:00" },
  ]);
  const query = plan.buildQuery({ item, day: "2026-12-14", stops });
  assert.deepEqual(query, {
    olpk: "0.1",
    category: "bag",
    kind: "backpack",
    colour_family: ["blue"],
    lost_from: "2026-12-14T09:00",
    lost_to: "2026-12-14T13:00",
  });
  const request = plan.requestText({ item, day: "2026-12-14" }, query);
  assert.equal(request, "Search found items: navy backpack, lost Mon 14 Dec, 09:00 to 13:00. Rough matches only.");
  assert.ok(request.length <= 140);
});

test("searches the rest of the day when the last stop has no end", () => {
  const item = plan.readItem({ kind: "umbrella", category: "umbrella" });
  const stops = plan.readStops([{ place: "Library", from: "9", to: "1" }, { place: "Bus 42", from: "2 pm" }]);
  assert.equal(plan.buildQuery({ item, day: "2026-12-14", stops }).lost_to, "2026-12-14T23:59");
});

test("matches a place to the desk that names it most closely", () => {
  const desks = [
    { id: "library", name: "Hartwell Library Front Desk", covers: ["Library café kiosk"], matches: ["library"] },
    { id: "cafe", name: "Juniper Café", covers: ["Juniper Café"], matches: ["juniper"] },
    { id: "transit", name: "Riverton Transit", covers: [], matches: ["bus"] },
  ];
  const find = (place) => registry.deskFor(place, desks)?.id;
  assert.equal(find("the library cafe kiosk"), "library");
  assert.equal(find("JUNIPER CAFE"), "cafe");
  assert.equal(find("Bus 42"), "transit");
  assert.equal(find("the business school"), undefined);
});
