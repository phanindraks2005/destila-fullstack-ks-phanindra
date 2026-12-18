/**
 * Turn the engine's ScoreResult into what the month overview and the drill-down show.
 * Pure and deterministic: every number here is a sum of the same plan lines the API
 * returns, so the headline, the plan bar, the day chart and the drill-down agree.
 *
 * Each plan line's planned units split into four parts that add up exactly:
 *   built     = already built on time
 *   expected  = expected on time, not built yet       (expectedUnits - built)
 *   atRisk    = still possible, not expected in time  (planned - expectedUnits, future days)
 *   lost      = its day has passed, not built         (planned - expectedUnits, past days)
 */
import type { PlanLineResult, ScoreResult } from "@/lib/engine/types";
import { apportion } from "./format";

export interface Split {
  planned: number;
  built: number;
  expected: number;
  atRisk: number;
  lost: number;
}

export interface LineRow extends Split {
  id: string;
  date: string;
  soId: string;
  customer: string;
  fgCode: string;
  product: string;
  /** Expected on time in total (built + expected). */
  onTime: number;
  rangeLow: number;
  rangeHigh: number;
  plannedValue: number | null;
  status: PlanLineResult["status"];
  holdingBack: string | null;
  reasons: { rmCode: string | null; share: number; text: string }[];
}

export interface DayRow extends Split {
  date: string;
  onTime: number;
  past: boolean;
  lines: number;
  orders: number;
  /** The part (or design) that costs this day the most units at risk, in plain words; null if none. */
  heldBackBy: string | null;
}

export interface WhyRow {
  key: string;
  kind: "part" | "design" | "lost" | "slips";
  title: string;
  detail: string;
  units: number;
  orders: number;
  /** Where clicking takes you in the drill-down. */
  target: { line?: string; day?: string };
  /** The order of the line where it costs most (the one the detail describes). */
  worstSo?: string;
}

export interface OverviewData {
  asOf: string;
  month: string;
  planStatus: "final" | "draft";
  planVersion: string;
  /** Every day of the month is before the as-of date. */
  monthOver: boolean;
  total: Split & {
    onTime: number;
    score: number;
    scoreLow: number;
    scoreHigh: number;
    unitsLow: number;
    unitsHigh: number;
    plannedValue: number;
    onTimeValue: number;
    valueAtRisk: number;
    unknownValueUnits: number;
    byMonthEnd: number;
    /** Of the "already lost" units, those built after their day (before the as-of date). */
    lostBuiltLate: number;
  };
  days: DayRow[];
  lines: LineRow[];
  why: WhyRow[];
  execution: { lagDays: number; onTimeRate: number };
  excludedUnits: number;
}

const EMPTY = (): Split => ({ planned: 0, built: 0, expected: 0, atRisk: 0, lost: 0 });
const add = (a: Split, b: Split) => {
  a.planned += b.planned;
  a.built += b.built;
  a.expected += b.expected;
  a.atRisk += b.atRisk;
  a.lost += b.lost;
};

/** The part name at the start of an engine reason ("Toughened glass 75cm: PO-..."). */
function partNameOf(text: string, fallback: string): string {
  const i = text.indexOf(": ");
  return i > 0 && i < 60 ? text.slice(0, i) : fallback;
}

export function splitOf(l: Pick<PlanLineResult, "plannedQty" | "builtOnTime" | "expectedUnits" | "buildDate">, asOf: string): Split {
  const past = l.buildDate < asOf;
  const short = Math.max(0, l.plannedQty - l.expectedUnits);
  return {
    planned: l.plannedQty,
    built: l.builtOnTime,
    expected: Math.max(0, l.expectedUnits - l.builtOnTime),
    atRisk: past ? 0 : short,
    lost: past ? short : 0,
  };
}

export function buildOverview(r: ScoreResult): OverviewData {
  const customer = new Map(r.byCustomer.map((c) => [c.id, c.label]));
  const lines: LineRow[] = r.lines.map((l) => {
    const sp = splitOf(l, r.asOf);
    const top = l.reasons[0];
    return {
      ...sp,
      id: l.planLineId,
      date: l.buildDate,
      soId: l.soId,
      customer: customer.get(l.customerId) ?? l.customerId,
      fgCode: l.fgCode,
      product: l.fgName,
      onTime: l.expectedUnits,
      rangeLow: l.unitsRange.p10,
      rangeHigh: l.unitsRange.p90,
      plannedValue: l.unitPrice === null ? null : l.unitPrice * l.plannedQty,
      status: l.status,
      holdingBack: top && top.share >= 0.05 ? top.text : null,
      reasons: l.reasons,
    };
  });

  const dayMap = new Map<string, DayRow>();
  for (const l of lines) {
    let d = dayMap.get(l.date);
    if (!d) dayMap.set(l.date, (d = { ...EMPTY(), date: l.date, onTime: 0, past: l.date < r.asOf, lines: 0, orders: 0, heldBackBy: null }));
    add(d, l);
    d.onTime += l.onTime;
    d.lines++;
  }
  for (const d of dayMap.values()) {
    const own = lines.filter((l) => l.date === d.date);
    d.orders = new Set(own.map((l) => l.soId)).size;
    // The same sharing as "Why it's low", for this day's lines only: the part that loses it most units.
    if (!d.past) d.heldBackBy = whyLow(own, r).find((w) => w.kind === "part" || w.kind === "design")?.title ?? null;
  }
  const days = [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date));

  // Whole units that add up both ways: each day's on-time units are apportioned so the days
  // sum to the month's rounded total; built and lost are whole already; the rest follows.
  const t = r.tree;
  const monthOnTime = Math.round(t.expectedUnits);
  const dayOnTime = apportion(days.map((d) => d.onTime), monthOnTime);
  days.forEach((d, i) => {
    d.built = Math.round(d.built);
    d.lost = d.past ? d.planned - d.built : 0;
    d.onTime = d.past ? d.built : dayOnTime[i];
    d.expected = d.onTime - d.built;
    d.atRisk = d.past ? 0 : d.planned - d.onTime;
  });
  // Past days may have taken part of the rounding: give it back to the future days.
  const drift = monthOnTime - days.reduce((a, d) => a + d.onTime, 0);
  if (drift) {
    const fut = days.filter((d) => !d.past);
    const fix = apportion(fut.map((d) => d.onTime), fut.reduce((a, d) => a + d.onTime, 0) + drift);
    fut.forEach((d, i) => {
      d.onTime = fix[i];
      d.expected = d.onTime - d.built;
      d.atRisk = d.planned - d.onTime;
    });
  }
  const split = EMPTY();
  for (const d of days) add(split, d);
  const monthOver = days.every((d) => d.past);

  return {
    asOf: r.asOf,
    month: r.month,
    planStatus: r.planStatus,
    planVersion: r.planVersion,
    monthOver,
    total: {
      ...split,
      onTime: split.built + split.expected,
      score: t.score,
      scoreLow: t.scoreRange.p10,
      scoreHigh: t.scoreRange.p90,
      unitsLow: t.unitsRange.p10,
      unitsHigh: t.unitsRange.p90,
      plannedValue: t.plannedValue,
      onTimeValue: t.expectedValue,
      valueAtRisk: Math.max(0, t.plannedValue - t.expectedValue),
      unknownValueUnits: t.unknownValueUnits,
      byMonthEnd: t.expectedByMonthEnd,
      lostBuiltLate: Math.round(
        r.lines.filter((l) => l.buildDate < r.asOf).reduce((a, l) => a + Math.min(l.builtLate, Math.max(0, l.plannedQty - l.builtOnTime)), 0),
      ),
    },
    days,
    lines,
    why: whyLow(lines, r),
    execution: { lagDays: r.execution.buildLagDays, onTimeRate: r.execution.onTimeRate },
    excludedUnits: r.excluded.reduce((a, e) => a + e.plannedUnits, 0),
  };
}

/**
 * The biggest reasons units are not expected on time, in units.
 * Past lines' shortfall is "already lost". A future line's shortfall is shared among the
 * parts that held it back, in proportion to how often each one did; what no part explains
 * is the factory's everyday slips (lines that miss their day with the parts in hand).
 */
export function whyLow(lines: LineRow[], r: Pick<ScoreResult, "execution">): WhyRow[] {
  const groups = new Map<string, WhyRow & { worst: number; soSet: Set<string> }>();
  /** Add units to a reason; its detail and click target follow the line where it costs most. */
  const bump = (key: string, init: () => Omit<WhyRow, "units" | "orders">, units: number, line: LineRow, detail?: string) => {
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { ...init(), units: 0, orders: 0, worst: -1, soSet: new Set() }));
    g.units += units;
    g.soSet.add(line.soId);
    if (detail !== undefined && units > g.worst) {
      g.worst = units;
      g.detail = detail;
      g.target = { line: line.id };
      g.worstSo = line.soId;
    }
  };

  const lostByDay = new Map<string, number>();
  for (const l of lines) {
    if (l.lost > 0) {
      lostByDay.set(l.date, (lostByDay.get(l.date) ?? 0) + l.lost);
      bump("lost", () => ({ key: "lost", kind: "lost", title: "Days already gone: not built on their day", detail: "", target: {} }), l.lost, l);
    }
    if (l.atRisk <= 0) continue;
    const parts = l.reasons.filter((x) => x.share >= 0.05);
    const shareSum = parts.reduce((a, x) => a + x.share, 0);
    // Parts explain a line in proportion to how often they held it back (capped at all of it).
    const explained = Math.min(1, shareSum);
    for (const x of parts) {
      const u = l.atRisk * explained * (x.share / shareSum);
      if (x.rmCode) {
        const name = partNameOf(x.text, x.rmCode);
        bump(`part:${x.rmCode}`, () => ({ key: `part:${x.rmCode}`, kind: "part", title: name, detail: "", target: {} }), u, l, x.text);
      } else {
        bump(`design:${l.fgCode}`, () => ({ key: `design:${l.fgCode}`, kind: "design", title: `${l.product}: design not approved`, detail: "", target: {} }), u, l, x.text);
      }
    }
    const rest = l.atRisk * (1 - explained);
    if (rest > 0.5)
      bump(
        "slips",
        () => ({
          key: "slips",
          kind: "slips",
          title: "Everyday slips",
          detail: `Even with every part in hand, about ${Math.round((1 - r.execution.onTimeRate) * 100)}% of lines miss their day by a day or two. That is the factory's own record, and it is counted in the score.`,
          target: {},
        }),
        rest,
        l,
      );
  }
  const lost = groups.get("lost");
  if (lost) {
    const worstDay = [...lostByDay].sort((a, b) => b[1] - a[1])[0][0];
    lost.target = { day: worstDay };
    lost.detail = `${Math.round(lost.units).toLocaleString("en-IN")} units were planned for days before today and not built on their day. They can still be built late, but they no longer count as on time.`;
  }
  return [...groups.values()]
    .map(({ worst: _w, soSet, ...g }) => {
      void _w;
      return { ...g, orders: soSet.size };
    })
    .sort((a, b) => b.units - a.units);
}

// ---------------------------------------------------------------------------------
// UI v3: the ring's segments, their orders, and the headline in words
// ---------------------------------------------------------------------------------

export const SEGMENT_KEYS = ["built", "expected", "atRisk", "lost"] as const;
export type SegKey = (typeof SEGMENT_KEYS)[number];

export interface SegmentOrder {
  soId: string;
  customer: string;
  /** Units of this order in the segment (whole; the segment's orders add up to its total). */
  units: number;
  /** The order's planned units this month. */
  planned: number;
}

export interface SegmentSummary {
  key: SegKey;
  units: number;
  /** Whole percent of the plan; the four add up to 100. */
  pct: number;
  orders: number;
  /** Biggest orders first. */
  top: SegmentOrder[];
}

/**
 * The four parts of the plan with their orders, biggest first. Each order's units are
 * apportioned so all of a segment's orders add up to the segment's total on screen (D-039),
 * and the four whole percents add up to 100.
 */
export function segments(o: Pick<OverviewData, "total" | "lines">, topN = 6): SegmentSummary[] {
  const t = o.total;
  const pcts = apportion(
    SEGMENT_KEYS.map((k) => (t.planned ? (t[k] / t.planned) * 100 : 0)),
    t.planned ? 100 : 0,
  );
  const plannedBySo = new Map<string, number>();
  const customer = new Map<string, string>();
  for (const l of o.lines) {
    plannedBySo.set(l.soId, (plannedBySo.get(l.soId) ?? 0) + l.planned);
    customer.set(l.soId, l.customer);
  }
  return SEGMENT_KEYS.map((key, i) => {
    const bySo = new Map<string, number>();
    for (const l of o.lines) if (l[key] > 0) bySo.set(l.soId, (bySo.get(l.soId) ?? 0) + l[key]);
    const ids = [...bySo.keys()];
    const whole = apportion(
      ids.map((id) => bySo.get(id)!),
      t[key],
    );
    const all = ids
      .map((soId, j) => ({ soId, customer: customer.get(soId) ?? "", units: whole[j], planned: plannedBySo.get(soId) ?? 0 }))
      .filter((x) => x.units > 0)
      .sort((a, b) => b.units - a.units || a.soId.localeCompare(b.soId));
    return { key, units: t[key], pct: pcts[i], orders: all.length, top: all.slice(0, topN) };
  });
}

const FRACTIONS: [number, string][] = [
  [0.1, "a tenth"],
  [0.2, "a fifth"],
  [0.25, "a quarter"],
  [1 / 3, "a third"],
  [0.4, "two fifths"],
  [0.5, "half"],
  [0.6, "three fifths"],
  [2 / 3, "two thirds"],
  [0.75, "three quarters"],
  [0.8, "four fifths"],
  [0.9, "nine tenths"],
];

/** 0.246 -> "about a quarter"; a share more than 2 points from a simple fraction stays a percent ("about 37%"). */
export function shareInWords(share: number): string {
  if (share < 0.02) return "almost none";
  if (share > 0.98) return "all";
  const near = FRACTIONS.find(([f]) => Math.abs(share - f) <= 0.02);
  return near ? `about ${near[1]}` : `about ${Math.round(share * 100)}%`;
}

/** The Overview's one sentence (UI v3): what the month will build, in words a plant head says. */
export function headlineOf(o: Pick<OverviewData, "month" | "planStatus" | "monthOver" | "total">, monthLabel: string): string {
  const s = o.total.score;
  if (o.monthOver) return `${monthLabel} built ${Math.round(s * 1000) / 10}% of its plan on time.`;
  if (o.planStatus === "draft") return `${monthLabel}'s draft plan: ${shareInWords(s)} of it could be built on time.`;
  return `${monthLabel} will build ${shareInWords(s)} of its plan on time.`;
}
