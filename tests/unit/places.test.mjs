import assert from "node:assert/strict";
import { test } from "node:test";
import { DESK_SPOTS, WITHOUT_DESK, deskSpot, moveJourney, planDay, spotOf } from "../../shared/city/places.js";

const day = (...places) => planDay(places.map((place) => ({ place })));
const samples = Array.from({ length: 101 }, (_, n) => n / 100);

test("every place on the map can be walked to from every other", () => {
  const places = ["Central Station", "Hartwell Library", "Juniper Café", "Lecture hall", "City Airport", "St Anne's Hospital", "Riverton Arena", "Kings Market", "the museum", "Ferry pier", "the park"];
  for (const from of places) {
    for (const to of places) {
      const { line } = day(from, to);
      assert.ok(Number.isFinite(line.total) && !line.d.includes("NaN"), `${from} to ${to}`);
      assert.ok(line.parts[0] <= line.parts[1], `${from} to ${to} goes backwards`);
    }
  }
});

test("a bus in the middle of a day takes the roads and leaves the owner to walk the rest", () => {
  const { spots, line } = day("Riverton Airport", "Bus 7", "Central Station");
  const [start, ride, end] = line.parts;
  assert.ok(start < ride && ride < end);
  assert.equal(line.onBus(start), false);
  assert.equal(line.onBus(ride), true);
  assert.equal(line.onBus(end), false);
  assert.deepEqual([spots[1].at[0], spots[1].at[1]], [line.at(ride).x, line.at(ride).y]);
});

test("a day that starts and ends on the bus has the walk in between", () => {
  const { line } = day("Bus 42", "Hartwell Library", "Juniper Café", "Bus 42");
  const riding = samples.map(line.onBus);
  assert.equal(riding[0], true);
  assert.equal(line.onBus(line.parts[1]), false);
  assert.equal(line.onBus(line.parts[2]), false);
  assert.equal(riding.at(-2), true);
});

test("a place the map doesn't have still gets a spot", () => {
  assert.equal(spotOf("a friend's flat"), undefined);
  assert.equal(day("a friend's flat").spots[0].id, "meadow");
});

test("a place without a desk isn't one of the desks", () => {
  for (const [id] of WITHOUT_DESK) assert.ok(!Object.values(DESK_SPOTS).includes(id));
});

test("a desk with no building still gets a place on the map", () => {
  assert.equal(deskSpot("newcomer").id, "meadow");
  assert.ok(moveJourney("library", "newcomer").total > 0);
});
