/**
 * Day arithmetic on whole days (integers since 1970-01-01, UTC). The engine never uses
 * JS Date for logic: dates in the data are local factory dates without time zones.
 *
 * "As of D" means the START of day D: an event is known if it happened on a day < D.
 * This matches how the inventory snapshots were built (checked in docs/DECISIONS.md).
 */
const MS_PER_DAY = 86_400_000;

/** "2026-12-15" or "2026-12-15 08:30" -> day number. */
export function toDay(s: string): number {
  const y = Number(s.slice(0, 4));
  const m = Number(s.slice(5, 7));
  const d = Number(s.slice(8, 10));
  return Math.round(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

/** Day number -> "YYYY-MM-DD". */
export function fromDay(day: number): string {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10);
}

/** "YYYY-MM" of a date or day number. */
export function monthOf(x: string | number): string {
  return (typeof x === "number" ? fromDay(x) : x).slice(0, 7);
}

export function monthStartDay(month: string): number {
  return toDay(`${month}-01`);
}

/** Last day of a "YYYY-MM" month. */
export function monthEndDay(month: string): number {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return Math.round(Date.UTC(y, m, 0) / MS_PER_DAY);
}

/** "10 Dec" for explanations. */
export function shortDate(day: number): string {
  const d = new Date(day * MS_PER_DAY);
  return `${d.getUTCDate()} ${d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}`;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** A real calendar date in YYYY-MM-DD form (rejects 2026-13-01 and 2026-02-30). */
export const isIsoDate = (s: unknown): s is string =>
  typeof s === "string" && DATE_RE.test(s) && fromDay(toDay(s)) === s;
/** YYYY-MM with a month from 01 to 12. */
export const isIsoMonth = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
