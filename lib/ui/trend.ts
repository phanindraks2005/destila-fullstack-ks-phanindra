/**
 * The score trend (UI v3, D-067): this month's score as it was known on each day, from the 1st
 * to the as-of date, with its likely range. Pure helpers: which days, the summary words and
 * the sparkline's paths. The numbers come from GET /api/score/trend (lib/server/trend.ts).
 */
import { addDays, monthEnd } from "./format";

export interface TrendPoint {
  /** The as-of date the score was worked out for. */
  date: string;
  score: number;
  low: number;
  high: number;
}

export interface Trend {
  month: string;
  asOf: string;
  points: TrendPoint[];
}

/**
 * The as-of dates of the trend: every day from the 1st of the month (or of the as-of date's
 * month, for a plan that starts later, like January's draft) to the as-of date. A month whose
 * last day is before the as-of date is over: its score no longer moves, so there is no trend.
 */
export function trendDays(month: string, asOf: string): string[] {
  if (asOf > monthEnd(month)) return [];
  const first = `${month}-01`;
  const start = asOf < first ? `${asOf.slice(0, 7)}-01` : first;
  const out: string[] = [];
  for (let d = start; d <= asOf; d = addDays(d, 1)) out.push(d);
  return out;
}

/** "9 pts" for a wide range, "3.5 pts" for a narrow one (half points). */
export function points(widthShare: number): string {
  const p = widthShare * 100;
  const v = p >= 5 ? Math.round(p) : Math.round(p * 2) / 2;
  return `${v} ${v === 1 ? "pt" : "pts"}`;
}

export interface TrendSummary {
  first: TrendPoint;
  last: TrendPoint;
  /** last - first, in percentage points, one decimal. */
  deltaPts: number;
  rangeFrom: string;
  rangeTo: string;
  rangeWord: "narrowed" | "widened" | "held";
}

export function trendSummary(t: TrendPoint[]): TrendSummary | null {
  if (!t.length) return null;
  const first = t[0];
  const last = t[t.length - 1];
  const deltaPts = Math.round((last.score - first.score) * 1000) / 10;
  const w0 = first.high - first.low;
  const w1 = last.high - last.low;
  const rangeFrom = points(w0);
  const rangeTo = points(w1);
  return { first, last, deltaPts, rangeFrom, rangeTo, rangeWord: rangeFrom === rangeTo ? "held" : w1 < w0 ? "narrowed" : "widened" };
}

/** Sparkline paths in a w x h box: the score line, the likely range as a band, and the last point. */
export function sparkPaths(t: TrendPoint[], w = 260, h = 52): { line: string; band: string; lastX: number; lastY: number; min: number; max: number } {
  const lo = Math.floor(Math.min(...t.map((p) => p.low)) * 100) - 1;
  const hi = Math.ceil(Math.max(...t.map((p) => p.high)) * 100) + 1;
  const pad = 2;
  const X = (i: number) => (t.length === 1 ? w - pad : pad + (i / (t.length - 1)) * (w - 2 * pad));
  const Y = (v: number) => h - pad - ((v * 100 - lo) / (hi - lo || 1)) * (h - 2 * pad);
  const f = (n: number) => n.toFixed(1);
  const line = t.map((p, i) => `${i ? "L" : "M"}${f(X(i))} ${f(Y(p.score))}`).join(" ");
  const top = t.map((p, i) => `${i ? "L" : "M"}${f(X(i))} ${f(Y(p.high))}`).join(" ");
  const bottom = t
    .map((p, i) => ({ p, i }))
    .reverse()
    .map(({ p, i }) => `L${f(X(i))} ${f(Y(p.low))}`)
    .join(" ");
  return { line, band: `${top} ${bottom} Z`, lastX: X(t.length - 1), lastY: Y(t[t.length - 1].score), min: lo, max: hi };
}
