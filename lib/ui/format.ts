/**
 * Number and date formatting for the screens. Indian grouping (1,00,000 is avoided: the
 * plant reads "24,950" in reports), rupees in crore / lakh, dates as "22 Dec".
 */

const units0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** 24950 -> "24,950" (rounded to whole units). */
export function units(n: number): string {
  return units0.format(Math.round(n));
}

/** 0.2463 -> "24.6%". */
export function pct(share: number, digits = 1): string {
  return `${(share * 100).toFixed(digits)}%`;
}

/** 0.2463 -> "25%" (for sentences: "about 25%"). */
export function pctRound(share: number): string {
  return `${Math.round(share * 100)}%`;
}

/** Rupees: "₹2.16 crore", "₹45 lakh", "₹12,300". */
export function rupees(n: number, short = false): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(a >= 1e8 ? 1 : 2)} ${short ? "cr" : "crore"}`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(a >= 1e6 ? 0 : 1)} lakh`;
  return `${sign}₹${units0.format(Math.round(a))}`;
}

/** Signed units: "+682", "−40". */
export function signedUnits(n: number): string {
  const r = Math.round(n);
  return `${r > 0 ? "+" : r < 0 ? "−" : "±"}${units0.format(Math.abs(r))}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parts(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

/** "2026-12-22" -> "22 Dec". */
export function day(iso: string): string {
  const p = parts(iso);
  return `${p.d} ${MONTHS[p.m - 1]}`;
}

/** "2026-12-22" -> "Tue 22 Dec". */
export function dayWithWeekday(iso: string): string {
  const p = parts(iso);
  return `${WEEKDAYS[p.wd]} ${p.d} ${MONTHS[p.m - 1]}`;
}

/** "2026-12-22" -> "22 Dec 2026". */
export function dayLong(iso: string): string {
  const p = parts(iso);
  return `${p.d} ${MONTHS[p.m - 1]} ${p.y}`;
}

/** "2026-12" -> "December"; with year: "December 2026". */
export function monthName(month: string, withYear = false): string {
  const [y, m] = month.split("-").map(Number);
  return withYear ? `${LONG_MONTHS[m - 1]} ${y}` : LONG_MONTHS[m - 1];
}

/** Whole days from a to b (ISO dates). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86_400_000);
}

export function addDays(iso: string, n: number): string {
  const t = Date.parse(iso.slice(0, 10)) + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** "1 day" / "3 days". */
export function plural(n: number, word: string): string {
  return `${units(n)} ${word}${Math.round(n) === 1 ? "" : "s"}`;
}

/** Last day of a month, ISO. */
export function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/**
 * Round values to whole numbers that add up to `target` exactly (largest remainder).
 * Used so a table's rows always add up to the total shown above it.
 */
export function apportion(values: number[], target: number = Math.round(values.reduce((a, v) => a + v, 0))): number[] {
  const floors = values.map((v) => Math.floor(v));
  let left = target - floors.reduce((a, v) => a + v, 0);
  const order = values.map((v, i) => ({ i, r: v - Math.floor(v) })).sort((a, b) => b.r - a.r || a.i - b.i);
  const out = [...floors];
  for (let k = 0; left > 0 && order.length; k = (k + 1) % order.length, left--) out[order[k].i]++;
  for (let k = order.length - 1; left < 0 && order.length; k = (k - 1 + order.length) % order.length, left++) out[order[k].i]--;
  return out;
}
