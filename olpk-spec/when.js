// Turns the way people say days and times into dates. The models never do this: they have
// no clock, and small ones get weekdays wrong.

const DAY = 86_400_000;
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

export function today(now = new Date()) {
  return iso(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

// The day something was lost, so always today or earlier. Returns null when it can't tell.
export function pastDay(text, now = today()) {
  const said = String(text ?? "").toLowerCase();
  const base = Date.parse(now);
  const dated = said.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (dated) return Number.isNaN(Date.parse(dated[0])) || dated[0] > now ? null : dated[0];

  const named =
    said.match(/\b(\d{1,2})(?:st|nd|rd|th)?(?: of)? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/) ??
    said.match(/\b(jan|feb|mar|apr|may(?!be)|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (?:the )?(\d{1,2})(?:st|nd|rd|th)?\b/);
  if (named) {
    const [day, month] = MONTHS.includes(named[1]) ? [named[2], named[1]] : [named[1], named[2]];
    const year = new Date(base).getUTCFullYear();
    const guess = Date.UTC(year, MONTHS.indexOf(month), Number(day));
    if (new Date(guess).getUTCDate() !== Number(day)) return null;
    return iso(guess > base ? Date.UTC(year - 1, MONTHS.indexOf(month), Number(day)) : guess);
  }

  // "Monday the 14th" is the latest 14th, whatever day of the week it was.
  const numbered = said.match(/\b(\d{1,2})(?:st|nd|rd|th)\b/);
  if (numbered) {
    const [year, month, date] = now.split("-").map(Number);
    const guess = Date.UTC(year, month - (Number(numbered[1]) > date ? 2 : 1), Number(numbered[1]));
    return new Date(guess).getUTCDate() === Number(numbered[1]) ? iso(guess) : null;
  }
  // 12/11 is November in one country and December in another, so ask.
  if (/\d\/\d/.test(said)) return null;

  if (said.includes("day before yesterday")) return iso(base - 2 * DAY);
  if (said.includes("yesterday") || said.includes("last night")) return iso(base - DAY);
  if (/\btoday\b|\bthis (morning|afternoon|evening)\b/.test(said)) return now;
  const ago = said.match(/\b(\d{1,2}) days? ago\b/);
  if (ago) return iso(base - Number(ago[1]) * DAY);
  const weekday = WEEKDAYS.findIndex((name) => said.includes(name));
  if (weekday < 0) return null;
  // Someone who says "Monday" on a Monday means last week's, or they'd say "today".
  return iso(base - (((new Date(base).getUTCDay() - weekday + 6) % 7) + 1) * DAY);
}

export function clock(text) {
  const said = String(text ?? "").toLowerCase();
  if (said.includes("noon") || said.includes("midday")) return "12:00";
  if (said.includes("midnight")) return "00:00";
  const parts = said.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/);
  if (!parts) return null;
  let hour = Number(parts[1]);
  if (parts[3] === "pm" && hour < 12) hour += 12;
  if (parts[3] === "am" && hour === 12) hour = 0;
  if (hour > 23 || Number(parts[2] ?? 0) > 59) return null;
  return `${String(hour).padStart(2, "0")}:${parts[2] ?? "00"}`;
}

// "9 till 1" ends in the afternoon.
export function span(from, to) {
  const start = clock(from);
  let end = clock(to);
  if (start && end && end <= start && end < "12:00") {
    end = `${String(Number(end.slice(0, 2)) + 12).padStart(2, "0")}${end.slice(2)}`;
  }
  return { from: start, to: end && start && end <= start ? null : end };
}

export function sayDay(day) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })
    .format(new Date(`${day.slice(0, 10)}T00:00Z`))
    .replace(",", "");
}

export function sayMoment(local) {
  return `${sayDay(local)}, ${local.slice(11, 16)}`;
}

// Picks the slot a person asked for, such as "Saturday 11:00", from the ones on offer.
export function pickSlot(text, slots) {
  const said = String(text ?? "").toLowerCase();
  const weekday = WEEKDAYS.findIndex((name) => said.includes(name.slice(0, 3)));
  const time = clock(said);
  const onDay = slots.filter((slot) => weekday < 0 || new Date(`${slot}Z`).getUTCDay() === weekday);
  return onDay.find((slot) => slot.slice(11) === time) ?? (weekday < 0 ? null : onDay[0] ?? null);
}
