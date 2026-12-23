import assert from "node:assert/strict";
import { test } from "node:test";
import { clock, pastDay, pickSlot, span } from "../../olpk-spec/when.js";

const WEDNESDAY = "2026-12-23";

test("reads a day the way people say it", () => {
  const said = {
    today: "2026-12-23",
    "yesterday evening": "2026-12-22",
    "the day before yesterday": "2026-12-21",
    Monday: "2026-12-21",
    "last Wednesday": "2026-12-16",
    "3 days ago": "2026-12-20",
    "Monday 14 December": "2026-12-14",
    "December 14": "2026-12-14",
    "14th of December": "2026-12-14",
    "Monday December 14th": "2026-12-14",
    "Dec. 14th, around noon": "2026-12-14",
    "Monday the 14th": "2026-12-14",
    "the 28th": "2026-11-28",
    "maybe 3 days ago": "2026-12-20",
    "2026-12-01": "2026-12-01",
    "28 December": "2025-12-28",
  };
  for (const [words, day] of Object.entries(said)) assert.equal(pastDay(words, WEDNESDAY), day, words);
});

test("gives up on a day it can't place", () => {
  for (const words of ["", "a while back", "2026-12-24", "31 February", "the 31st", "Monday 12/14"]) assert.equal(pastDay(words, WEDNESDAY), null, words);
});

test("reads clock times and spans", () => {
  assert.equal(clock("around 9"), "09:00");
  assert.equal(clock("2:30 pm"), "14:30");
  assert.equal(clock("noon"), "12:00");
  assert.equal(clock("25:00"), null);
  assert.deepEqual(span("9", "1"), { from: "09:00", to: "13:00" });
  assert.deepEqual(span("22:00", "01:00"), { from: "22:00", to: null });
});

test("finds the pickup slot someone asked for", () => {
  const slots = ["2026-12-24T09:00", "2026-12-26T09:00", "2026-12-26T11:00"];
  assert.equal(pickSlot("Saturday 11:00", slots), "2026-12-26T11:00");
  assert.equal(pickSlot("Saturday", slots), "2026-12-26T09:00");
  assert.equal(pickSlot("Sunday at 11", slots), null);
  assert.equal(pickSlot(undefined, slots), null);
});
