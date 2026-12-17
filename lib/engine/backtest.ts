/**
 * Back-test: score a month as of an earlier date, then compare with what really happened.
 *
 * "Known as of D" is exactly what the engine sees (D-001): events dated before D, snapshots
 * dated D or earlier. The outcome ("truth") is read from the full data, as of the day after
 * the last build in the file (15 Dec 2026), with the same first-in-first-out matching of
 * builds to plan lines, so prediction and truth measure the same thing.
 */
import type { EngineData, EngineParams } from "./types";
import { buildSnapshot } from "./asOf";
import { prepare, lineRuns, type Prepared } from "./index";
import { percentile } from "./aggregate";
import { familyOf } from "./execution";
import { fromDay, toDay } from "./dates";
import { withDefaults } from "./params";

export interface LineOutcome {
  planLineId: string;
  buildDate: string;
  soId: string;
  family: string;
  plannedQty: number;
  /** Expected units on time (built so far + simulated). */
  predicted: number;
  p10: number;
  p90: number;
  predictedByMonthEnd: number;
  actualOnTime: number;
  actualInMonth: number;
}

export interface BacktestResult {
  asOf: string;
  month: string;
  /** Lines compared: all of the month, or only those dated before `linesBefore`. */
  linesBefore: string | null;
  planned: number;
  predicted: number;
  range: { p10: number; p90: number };
  actual: number;
  predictedByMonthEnd: number;
  actualInMonth: number;
  lines: LineOutcome[];
  /** The same per sales order (ranges from the order's summed runs). */
  orders: { soId: string; planned: number; predicted: number; p10: number; p90: number; actual: number }[];
  execution: { lagDays: number; lagValues: number[]; onTimeRate: number; source: string; builds: number };
}

/** Day after the last build in the data: everything is known. */
export function dataEnd(data: EngineData): string {
  const last = data.productionActuals.reduce((m, a) => (a.buildDate > m ? a.buildDate : m), "");
  return fromDay(toDay(last) + 1);
}

/** What happened to every plan line of `month`, from the full data. */
export function truth(data: EngineData, month: string, params: EngineParams): Map<string, { onTime: number; inMonth: number }> {
  const s = buildSnapshot(data, dataEnd(data), month, params);
  return new Map(s.lines.filter((l) => l.inScoredMonth).map((l) => [l.planLineId, { onTime: l.builtOnTime, inMonth: l.builtInMonth }]));
}

export interface BacktestOptions {
  /** Compare only lines dated before this day (December: 15 Dec, the data's today). */
  linesBefore?: string;
  /** Candidate (b): cap simulated on-time units per product family per day (units/day). */
  capacity?: Map<string, number> | null;
}

export function backtest(data: EngineData, asOf: string, month: string, partial: Partial<EngineParams> = {}, opts: BacktestOptions = {}): BacktestResult {
  const params = withDefaults(partial);
  const prep = prepare(data, asOf, month, params);
  const runs = lineRuns(prep, prep.base);
  if (opts.capacity) applyCapacity(prep, runs, opts.capacity);
  const actual = truth(data, month, params);
  const keep = (date: string) => !opts.linesBefore || date < opts.linesBefore;

  const lines: LineOutcome[] = [];
  const R = params.runs;
  const total = new Float64Array(R);
  for (const r of runs) {
    if (!keep(r.line.buildDate)) continue;
    const a = actual.get(r.line.planLineId) ?? { onTime: 0, inMonth: 0 };
    let e = 0;
    for (let i = 0; i < R; i++) {
      e += r.onTime[i];
      total[i] += r.onTime[i];
    }
    lines.push({
      planLineId: r.line.planLineId,
      buildDate: r.line.buildDate,
      soId: r.line.soId,
      family: familyOf(r.line.fgCode),
      plannedQty: r.line.plannedQty,
      predicted: e / R,
      p10: percentile(r.onTime, 0.1),
      p90: percentile(r.onTime, 0.9),
      predictedByMonthEnd: r.expectedByMonthEnd,
      actualOnTime: a.onTime,
      actualInMonth: a.inMonth,
    });
  }
  // order level: sum the runs of each order's lines
  const byOrder = new Map<string, { planned: number; actual: number; runs: Float64Array }>();
  for (const r of runs) {
    if (!keep(r.line.buildDate)) continue;
    const o = byOrder.get(r.line.soId) ?? { planned: 0, actual: 0, runs: new Float64Array(R) };
    o.planned += r.line.plannedQty;
    o.actual += actual.get(r.line.planLineId)?.onTime ?? 0;
    for (let i = 0; i < R; i++) o.runs[i] += r.onTime[i];
    byOrder.set(r.line.soId, o);
  }
  const orders = [...byOrder].sort((a, b) => a[0].localeCompare(b[0])).map(([soId, o]) => ({
    soId,
    planned: o.planned,
    predicted: o.runs.reduce((a, x) => a + x, 0) / R,
    p10: percentile(o.runs, 0.1),
    p90: percentile(o.runs, 0.9),
    actual: o.actual,
  }));
  const sum = (f: (l: LineOutcome) => number) => lines.reduce((s, l) => s + f(l), 0);
  return {
    asOf,
    month,
    linesBefore: opts.linesBefore ?? null,
    planned: sum((l) => l.plannedQty),
    predicted: sum((l) => l.predicted),
    range: { p10: percentile(total, 0.1), p90: percentile(total, 0.9) },
    actual: sum((l) => l.actualOnTime),
    predictedByMonthEnd: sum((l) => l.predictedByMonthEnd),
    actualInMonth: sum((l) => l.actualInMonth),
    lines,
    orders,
    execution: {
      lagDays: prep.exec.lagDays,
      lagValues: prep.exec.lagValues,
      onTimeRate: prep.exec.onTimeRate,
      source: prep.exec.source.lag === "history" ? "learned from past builds" : "October prior (no builds before this date)",
      builds: prep.exec.evidence.builds,
    },
  };
}

/**
 * Candidate (b), daily capacity: for each run, simulated on-time units of upcoming lines of
 * one product family on one day may not exceed that family's daily capacity; if they do,
 * they are scaled down in proportion. Mutates `runs`.
 */
export function applyCapacity(prep: Prepared, runs: ReturnType<typeof lineRuns>, capacity: Map<string, number>): void {
  const asOf = prep.s.asOfDay;
  const groups = new Map<string, typeof runs>();
  for (const r of runs) {
    if (r.line.buildDay < asOf) continue;
    const cap = capacity.get(familyOf(r.line.fgCode));
    if (cap === undefined) continue;
    const k = `${familyOf(r.line.fgCode)}|${r.line.buildDay}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  for (const [k, members] of groups) {
    const cap = capacity.get(k.split("|")[0])!;
    for (let i = 0; i < prep.params.runs; i++) {
      let sim = 0;
      for (const m of members) sim += m.onTime[i] - m.line.builtOnTime;
      if (sim <= cap) continue;
      const f = cap / sim;
      for (const m of members) m.onTime[i] = m.line.builtOnTime + (m.onTime[i] - m.line.builtOnTime) * f;
    }
  }
  for (const r of runs) {
    let e = 0;
    for (let i = 0; i < r.onTime.length; i++) e += r.onTime[i];
    r.expected = e / r.onTime.length;
  }
}

// ---------------------------------------------------------------------------------
// Scoring the back-test
// ---------------------------------------------------------------------------------

export interface ReliabilityRow {
  bucket: string;
  lines: number;
  plannedUnits: number;
  /** Units-weighted mean predicted on-time share. */
  predicted: number;
  /** Units-weighted actual on-time share. */
  actual: number;
}

/** Plan lines grouped by predicted on-time share (0-20%, ..., 80-100%): predicted vs actual. */
export function reliability(lines: LineOutcome[]): ReliabilityRow[] {
  const edges = [0, 0.2, 0.4, 0.6, 0.8, 1.0000001];
  return edges.slice(0, -1).map((lo, i) => {
    const hi = edges[i + 1];
    const ls = lines.filter((l) => {
      const p = l.predicted / l.plannedQty;
      return p >= lo && p < hi;
    });
    const planned = ls.reduce((s, l) => s + l.plannedQty, 0);
    return {
      bucket: `${Math.round(lo * 100)}-${Math.min(100, Math.round(hi * 100))}%`,
      lines: ls.length,
      plannedUnits: planned,
      predicted: planned ? ls.reduce((s, l) => s + l.predicted, 0) / planned : 0,
      actual: planned ? ls.reduce((s, l) => s + l.actualOnTime, 0) / planned : 0,
    };
  });
}

export interface Coverage {
  /** Items whose actual fell inside [P10, P90]; ideal is about 80% for uncertain items. */
  inside: number;
  below: number;
  above: number;
  n: number;
  /** The same for items whose range is not a single value (P10 < P90). */
  uncertainInside: number;
  uncertainN: number;
}

/** How often actual on-time units fell inside the predicted P10-P90 range. */
export function coverage(items: { p10: number; p90: number; actual?: number; actualOnTime?: number }[]): Coverage {
  const c: Coverage = { inside: 0, below: 0, above: 0, n: items.length, uncertainInside: 0, uncertainN: 0 };
  for (const it of items) {
    const a = it.actualOnTime ?? it.actual ?? 0;
    const uncertain = it.p90 - it.p10 > 1e-9;
    if (uncertain) c.uncertainN++;
    if (a < it.p10 - 1e-9) c.below++;
    else if (a > it.p90 + 1e-9) c.above++;
    else {
      c.inside++;
      if (uncertain) c.uncertainInside++;
    }
  }
  return c;
}

/** Units-weighted mean absolute error of per-line on-time share. */
export function lineError(lines: LineOutcome[]): number {
  const planned = lines.reduce((s, l) => s + l.plannedQty, 0);
  return planned ? lines.reduce((s, l) => s + Math.abs(l.predicted - l.actualOnTime), 0) / planned : 0;
}

/** Brier-style score on per-line on-time share (lower is better). */
export function shareBrier(lines: LineOutcome[]): number {
  const planned = lines.reduce((s, l) => s + l.plannedQty, 0);
  return planned
    ? lines.reduce((s, l) => s + l.plannedQty * (l.predicted / l.plannedQty - l.actualOnTime / l.plannedQty) ** 2, 0) / planned
    : 0;
}
