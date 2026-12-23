// The invented story every demo site shares. Dates follow the calendar, so the backpack
// was always lost on a recent Monday and the library has always passed it on by now.

const DAY = 86_400_000;

// The latest Monday at least four days back. The library moves items after three days.
// UTC, so the page and all the desks land on the same date.
export function demoMonday(now = new Date()) {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 4 * DAY);
  const sinceMonday = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - sinceMonday * DAY).toISOString().slice(0, 10);
}

export function demoDay(offset, now = new Date()) {
  return new Date(Date.parse(demoMonday(now)) + offset * DAY).toISOString().slice(0, 10);
}

export const STORY =
  "I lost my navy backpack on Monday. I took bus 42 to campus around 9, studied in the " +
  "library till 1, had lunch at Juniper Café, then took bus 42 home.";
