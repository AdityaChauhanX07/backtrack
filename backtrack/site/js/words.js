// How the page says things.

export const thingName = ({ colour, said }) => [colour, said].filter(Boolean).join(" ");
export const capital = (text) => text[0].toUpperCase() + text.slice(1);
export const both = (names) => new Intl.ListFormat("en-GB").format(names);

export function longDay(day) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${day.slice(0, 10)}T00:00Z`));
}

const ONES = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"];
export const count = (n, noun) => `${ONES[n] ?? n} ${noun}${n === 1 ? "" : "s"}`;

// A sign on the map has room for a word or two.
const SHORT = [[/library café|kiosk/i, "Kiosk"], [/library/i, "Library"], [/juniper|caf[eé]/i, "Café"], [/campus security/i, "Campus Security"], [/airport/i, "Airport"], [/central station/i, "Station"]];
export function shortName(place) {
  const known = SHORT.find(([pattern]) => pattern.test(place))?.[1];
  return known ?? (place.length > 18 ? `${place.slice(0, 17)}…` : place);
}
