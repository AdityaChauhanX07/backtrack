// Desk times are local wall-clock strings, "2026-12-14T15:20", so they sort and compare
// as text. Doing arithmetic on them through UTC keeps daylight saving out of it.

const DAY = 86_400_000;
const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function isLocalTime(value: unknown): value is string {
  return typeof value === "string" && LOCAL.test(value) && !Number.isNaN(Date.parse(`${value}Z`));
}

export function addDays(local: string, days: number): string {
  return new Date(Date.parse(`${local}Z`) + days * DAY).toISOString().slice(0, 16);
}

export function daysBetween(from: string, to: string): number {
  return (Date.parse(`${to}Z`) - Date.parse(`${from}Z`)) / DAY;
}

export function localNow(timezone: string, at = new Date()): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone,
    dateStyle: "short",
    timeStyle: "short",
  }).format(at);
  return parts.replace(" ", "T");
}

export function dayLabel(local: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  })
    .format(new Date(`${local}Z`))
    .replace(",", "");
}

export function partOfDay(local: string): string {
  const hour = Number(local.slice(11, 13));
  if (hour < 12) return "morning";
  return hour < 17 ? "afternoon" : "evening";
}
