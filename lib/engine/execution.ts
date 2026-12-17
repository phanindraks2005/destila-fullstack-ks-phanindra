/**
 * How the factory turns parts into builds, learned from past builds only.
 *
 * For every build before the cut-off day we work out:
 *   - readyDay: the day the order's last needed part was passed by QC (cumulative QC-passed
 *     qty of each BOM part >= cumulative qty consumed by this and earlier builds of the order);
 *   - lineDay:  the planned date of the plan line the build filled (first in, first out).
 * Then:
 *   - build lag   = the spread of (build day - readyDay) over builds whose parts were ready ON or
 *                   AFTER the line's date (parts were the constraint: how fast the line reacts);
 *   - on-time rate = share of units built on or before their line's date, over builds whose
 *                   parts were ready at least `lag` days before that date (parts were not the
 *                   constraint: how often the line still slips);
 *   - capacity    = a quantile of units built per day per product family (CH, HB, IC).
 *
 * With too little history (fewer than MIN_BUILDS builds before the date; there are no builds
 * at all before 5 Oct in this data) the priors from EngineParams are used.
 */
import type { EngineData, EngineParams } from "./types";
import { operativeVersions, type BomPart } from "./asOf";
import { toDay } from "./dates";

export const MIN_BUILDS = 10;

export interface BuildRecord {
  buildDay: number;
  readyDay: number;
  lineDay: number;
  qty: number;
  family: string;
}

export interface Execution {
  /** Median build lag (days), for display. */
  lagDays: number;
  /** Build lags to sample from, one per past build where parts were late (or [prior]). */
  lagValues: number[];
  onTimeRate: number;
  /** Units per day per product family, or null when capacity is off. */
  capacity: Map<string, number> | null;
  /** Where each number came from, for notes and docs. */
  source: { lag: "history" | "prior"; rate: "history" | "prior"; capacity: "history" | "prior" | "off" };
  evidence: { builds: number; lagBuilds: number; rateBuilds: number };
}

export const familyOf = (fgCode: string) => fgCode.split("-")[0];

/** Builds before `untilDay`, each with its parts-ready day and the plan line date it filled. */
export function buildRecords(data: EngineData, untilDay: number, params: EngineParams): BuildRecord[] {
  const bomByFg = new Map<string, BomPart[]>();
  for (const b of data.bom) {
    if (!bomByFg.has(b.fgCode)) bomByFg.set(b.fgCode, []);
    bomByFg.get(b.fgCode)!.push({ rmCode: b.rmCode, qtyPerFg: b.qtyPerFg });
  }
  // Parts bought on POs: QC-passed qty per (order, part), by QC day, known before the cut-off
  const pos = new Map(data.purchaseOrders.map((p) => [p.poId, p]));
  const lines = new Map(data.purchaseOrderLines.map((l) => [l.poLineId, l]));
  const receipts = new Map(data.receipts.map((r) => [r.receiptId, r]));
  const purchased = new Set<string>();
  const usable = new Map<string, { day: number; qty: number }[]>();
  for (const l of data.purchaseOrderLines) if (pos.has(l.poId) && toDay(pos.get(l.poId)!.createdAt) < untilDay) purchased.add(l.rmCode);
  for (const q of data.qualityChecks) {
    const day = toDay(q.checkedAt);
    if (day >= untilDay) continue;
    const r = receipts.get(q.receiptId);
    const l = r && lines.get(r.poLineId);
    const po = l && pos.get(l.poId);
    if (!po) continue;
    const k = `${po.soId}|${l.rmCode}`;
    if (!usable.has(k)) usable.set(k, []);
    usable.get(k)!.push({ day, qty: q.qtyPassed });
  }
  // Opening stock: what the first snapshot holds beyond the receipts checked before it
  const snapDays = [...new Set(data.inventorySnapshots.map((s) => s.snapshotDate))].map(toDay).filter((d) => d < untilDay).sort((a, b) => a - b);
  if (snapDays.length) {
    const first = snapDays[0];
    for (const s of data.inventorySnapshots) {
      if (s.soId === null || toDay(s.snapshotDate) !== first) continue;
      const k = `${s.soId}|${s.rmCode}`;
      const before = (usable.get(k) ?? []).filter((e) => e.day < first).reduce((a, e) => a + e.qty, 0);
      if (s.qtyUsable > before) {
        if (!usable.has(k)) usable.set(k, []);
        usable.get(k)!.push({ day: Number.NEGATIVE_INFINITY, qty: s.qtyUsable - before });
      }
    }
  }
  for (const v of usable.values()) v.sort((a, b) => a.day - b.day);
  const readyFor = (k: string, need: number): number | null => {
    let c = 0;
    for (const e of usable.get(k) ?? []) {
      c += e.qty;
      if (c >= need) return e.day;
    }
    return null;
  };

  // Plan lines each build fills (same FIFO rule as the snapshot)
  const versions = operativeVersions(data.productionPlan);
  const queue = new Map<string, { day: number; left: number }[]>();
  for (const l of [...data.productionPlan]
    .filter((l) => versions.get(l.buildDate.slice(0, 7))?.version === l.planVersion)
    .sort((a, b) => a.buildDate.localeCompare(b.buildDate) || a.planLineId.localeCompare(b.planLineId))) {
    const k = `${l.soId}|${l.fgCode}`;
    if (!queue.has(k)) queue.set(k, []);
    queue.get(k)!.push({ day: toDay(l.buildDate), left: l.plannedQty });
  }

  const consumed = new Map<string, number>();
  const out: BuildRecord[] = [];
  const builds = data.productionActuals
    .filter((a) => toDay(a.buildDate) < untilDay && (params.countSuspectedDuplicateBuilds || !a.suspectedDuplicate))
    .sort((a, b) => a.buildDate.localeCompare(b.buildDate));
  for (const a of builds) {
    let ready = Number.NEGATIVE_INFINITY;
    let known = true;
    for (const p of bomByFg.get(a.fgCode) ?? []) {
      if (!purchased.has(p.rmCode)) continue; // bulk consumable from free stock
      const k = `${a.soId}|${p.rmCode}`;
      const c = (consumed.get(k) ?? 0) + a.builtQty * p.qtyPerFg;
      consumed.set(k, c);
      const r = readyFor(k, c);
      if (r === null) known = false;
      else ready = Math.max(ready, r);
    }
    // the plan line(s) this build fills; use the first one for its date
    let lineDay: number | null = null;
    let left = a.builtQty;
    for (const l of queue.get(`${a.soId}|${a.fgCode}`) ?? []) {
      if (left <= 0) break;
      if (l.left <= 0) continue;
      if (lineDay === null) lineDay = l.day;
      const take = Math.min(left, l.left);
      l.left -= take;
      left -= take;
    }
    if (known && lineDay !== null) out.push({ buildDay: toDay(a.buildDate), readyDay: ready, lineDay, qty: a.builtQty, family: familyOf(a.fgCode) });
  }
  return out;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[(s.length - 1) >> 1] : 0;
};

export function quantileOf(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))] : 0;
}

/** Learn the execution model from builds before `untilDay`, falling back to the priors. */
export function learnExecution(data: EngineData, untilDay: number, params: EngineParams): Execution {
  const recs = buildRecords(data, untilDay, params);
  const enough = recs.length >= MIN_BUILDS;

  // build lag
  const lagRecs = recs.filter((r) => r.readyDay >= r.lineDay);
  let lagValues: number[];
  let lagSource: "history" | "prior";
  if (typeof params.buildLagDays === "number") {
    lagValues = [params.buildLagDays];
    lagSource = "prior";
  } else if (enough && lagRecs.length >= MIN_BUILDS) {
    lagValues = lagRecs.map((r) => Math.max(0, r.buildDay - r.readyDay)).sort((a, b) => a - b);
    lagSource = "history";
  } else {
    lagValues = [params.buildLagPriorDays];
    lagSource = "prior";
  }
  const lagDays = median(lagValues);

  // on-time rate when parts were there in time
  const rateRecs = recs.filter((r) => r.readyDay <= r.lineDay - lagDays);
  let onTimeRate: number;
  let rateSource: "history" | "prior";
  if (typeof params.executionFactor === "number") {
    onTimeRate = params.executionFactor;
    rateSource = "prior";
  } else if (enough && rateRecs.length >= MIN_BUILDS) {
    const units = rateRecs.reduce((a, r) => a + r.qty, 0);
    onTimeRate = rateRecs.filter((r) => r.buildDay <= r.lineDay).reduce((a, r) => a + r.qty, 0) / units;
    rateSource = "history";
  } else {
    onTimeRate = params.executionFactorPrior;
    rateSource = "prior";
  }

  // daily capacity per family (only when switched on)
  let capacity: Map<string, number> | null = null;
  let capSource: "history" | "prior" | "off" = "off";
  if (params.capacityQuantile !== null) {
    const perDay = new Map<string, number>();
    for (const r of recs) perDay.set(`${r.family}|${r.buildDay}`, (perDay.get(`${r.family}|${r.buildDay}`) ?? 0) + r.qty);
    capacity = new Map();
    const fams = new Set([...perDay.keys()].map((k) => k.split("|")[0]));
    for (const f of fams) {
      const days = [...perDay].filter(([k]) => k.startsWith(`${f}|`)).map(([, v]) => v);
      if (days.length >= 5) capacity.set(f, quantileOf(days, params.capacityQuantile));
    }
    capSource = capacity.size ? "history" : "prior";
    if (!capacity.size) capacity = null; // no history: capacity cannot be learned, so it is not applied
  }

  return {
    lagDays,
    lagValues,
    onTimeRate,
    capacity,
    source: { lag: lagSource, rate: rateSource, capacity: capSource },
    evidence: { builds: recs.length, lagBuilds: lagRecs.length, rateBuilds: rateRecs.length },
  };
}
