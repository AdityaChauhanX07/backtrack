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

// Two days out: one around the campus, and one across the city.
export const DAYS = {
  campus: {
    told: "I took bus 42 to campus around 9, studied in the library till 1, had lunch at Juniper Café, then took bus 42 home at 2.",
    stops: [
      { place: "Bus 42", from: "09:00", to: "09:30" },
      { place: "Hartwell Library", from: "09:30", to: "13:00" },
      { place: "Juniper Café", from: "13:00", to: "14:00" },
      { place: "Bus 42", from: "14:00" },
    ],
  },
  city: {
    told: "I landed at the airport at 10, took bus 7 at 10:40, got off at Central Station at 11, had lunch at Juniper Café at 1, then went to the museum at 2.",
    stops: [
      { place: "Riverton Airport", from: "10:00", to: "10:40" },
      { place: "Bus 7", from: "10:40", to: "11:00" },
      { place: "Central Station", from: "11:00", to: "13:00" },
      { place: "Juniper Café", from: "13:00", to: "14:00" },
      { place: "Museum", from: "14:00" },
    ],
  },
};

// Five things to lose, and each ends somewhere else: moved on by the library, still on the bus
// company's shelf, at the library, at the airport, and nowhere at all.
// answers is what its owner would tell the desk.
export const THINGS = [
  { kind: "backpack", colour: "navy", answers: "a yellow cat keychain hangs from the zip, and a grey laptop was inside" },
  { kind: "umbrella", colour: "red", answers: "a blue cord on the handle, and the letters AR scratched into it" },
  { kind: "headphones", colour: "green", answers: "a small star sticker on the left cup, and a serial number ending in 2207" },
  { kind: "suitcase", colour: "orange", on: DAYS.city, answers: "a leather name tag on the handle, and a striped scarf inside" },
  { kind: "wallet", colour: "brown", answers: null },
];

// Names the date, because "Monday" on its own means this week's to anyone reading it.
export function story({ kind, colour, on = DAYS.campus } = THINGS[0], now = new Date()) {
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "long" }).format(
    new Date(demoMonday(now)),
  );
  return `I lost my ${colour} ${kind} on Monday ${date}. ${on.told}`;
}
