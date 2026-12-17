/**
 * Engine entry points.
 *
 *   const prep = prepare(data, "2026-12-15", "2026-12");   // snapshot + learned behaviour + base simulation
 *   const result = scoreOf(prep);                           // month / day / order / product tree
 *   chaseList(prep); whatIf(prep, overrides); planLineDetail(prep, "PL-00700");
 *
 * Plan Readiness Score = expected units of the month's FINAL plan built on or before
 * their planned build date / planned units. Value version weights units by order price.
 */
import type { EngineData, EngineParams, PlanLineResult, ScoreResult } from "./types";
import { buildSnapshot, computeNoPoNeeds, type PlanLineState, type Snapshot } from "./asOf";
import { learnBehaviour, type Behaviour, type VendorSummary } from "./suppliers";
import { BASE_SCENARIO, makeContext, simulate, type OrderSim, type SimContext } from "./simulate";
import { buildTree, percentile, type LineRuns } from "./aggregate";
import { describePartSupply, explainLine, makeExplainContext, type ExplainContext } from "./explain";
import { withDefaults } from "./params";
import { learnExecution, type Execution } from "./execution";
import { fromDay } from "./dates";

export interface Prepared {
  data: EngineData;
  params: EngineParams;
  s: Snapshot;
  b: Behaviour;
  ctx: SimContext;
  exec: Execution;
  ec: ExplainContext;
  base: Map<string, OrderSim>;
  timing: { prepare: number; simulate: number };
  /** Memo for scoreOf(prep). */
  result?: ScoreResult;
}

export function prepare(data: EngineData, asOf: string, month: string, partial: Partial<EngineParams> = {}): Prepared {
  const params = withDefaults(partial);
  const t0 = performance.now();
  const s = buildSnapshot(data, asOf, month, params);
  const b = learnBehaviour(data, s, params);
  const exec = learnExecution(data, s.asOfDay, params);
  const ctx = makeContext(s, b, params, exec);
  const knownPo = new Map(data.purchaseOrders.filter((p) => p.createdAt < asOf).map((p) => [p.poId, p.soId]));
  const everOrdered = new Set(
    data.purchaseOrderLines.filter((l) => knownPo.has(l.poId)).map((l) => `${knownPo.get(l.poId)}|${l.rmCode}`),
  );
  const ec = makeExplainContext(s, b, computeNoPoNeeds(s, new Set()), everOrdered);
  const t1 = performance.now();
  const base = simulate(ctx, BASE_SCENARIO);
  const t2 = performance.now();
  return { data, params, s, b, ctx, exec, ec, base, timing: { prepare: t1 - t0, simulate: t2 - t1 } };
}

/** Per scored line: runs of on-time / by-month-end units (built so far + simulated). */
export function lineRuns(prep: Prepared, sims: Map<string, OrderSim>): (LineRuns & { binding: Map<string, number> })[] {
  const { s, params } = prep;
  const out: (LineRuns & { binding: Map<string, number> })[] = [];
  const byIdx = new Map(s.lines.map((l) => [l.idx, l]));
  for (const sim of sims.values()) {
    sim.lineIdx.forEach((idx, k) => {
      const line = byIdx.get(idx)!;
      const onTime = new Float64Array(params.runs);
      const byMonthEnd = new Float64Array(params.runs);
      let e = 0;
      let e2 = 0;
      for (let r = 0; r < params.runs; r++) {
        onTime[r] = line.builtOnTime + sim.onTime[k][r];
        byMonthEnd[r] = line.builtInMonth + sim.byMonthEnd[k][r];
        e += onTime[r];
        e2 += byMonthEnd[r];
      }
      out.push({ line, onTime, byMonthEnd, expected: e / params.runs, expectedByMonthEnd: e2 / params.runs, binding: sim.binding[k] });
    });
  }
  return out.sort((a, b) => a.line.buildDay - b.line.buildDay || a.line.planLineId.localeCompare(b.line.planLineId));
}

function executionNote(e: Execution): string {
  const src = e.source.lag === "history" ? `both learned from ${e.evidence.builds} builds before this date` : "October's values: no build history before this date";
  return `Builds happen about ${e.lagDays} day${e.lagDays === 1 ? "" : "s"} after the last part is usable, and when parts are there in time ${(e.onTimeRate * 100).toFixed(0)}% of lines are built by their date (${src}).`;
}

function statusOf(s: Snapshot, l: PlanLineState): PlanLineResult["status"] {
  if (l.remaining <= 0) return "built";
  if (s.pendingBomFgs.has(l.fgCode)) return "blocked";
  if (l.buildDay < s.asOfDay) return "past due";
  return "upcoming";
}

/** The full score for the prepared month. */
export function scoreOf(prep: Prepared): ScoreResult {
  if (prep.result) return prep.result;
  const t0 = performance.now();
  const { s, params } = prep;
  const runs = lineRuns(prep, prep.base);
  const labels = {
    product: (c: string) => s.names.product.get(c) ?? c,
    customer: (c: string) => s.names.customer.get(c) ?? c,
  };
  const { tree, byOrder, byProduct, byCustomer } = buildTree(s.month, runs, labels);

  const lines: PlanLineResult[] = runs.map((r) => {
    const top = [...r.binding.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      planLineId: r.line.planLineId,
      planVersion: r.line.planVersion,
      buildDate: r.line.buildDate,
      soId: r.line.soId,
      customerId: r.line.customerId,
      fgCode: r.line.fgCode,
      fgName: labels.product(r.line.fgCode),
      plannedQty: r.line.plannedQty,
      unitPrice: r.line.unitPrice,
      builtOnTime: r.line.builtOnTime,
      builtLate: r.line.builtLate,
      expectedUnits: r.expected,
      expectedValue: r.line.unitPrice === null ? null : r.expected * r.line.unitPrice,
      unitsRange: { p10: percentile(r.onTime, 0.1), p90: percentile(r.onTime, 0.9) },
      expectedByMonthEnd: r.expectedByMonthEnd,
      status: statusOf(s, r.line),
      bindingPart: top ? top[0] : null,
      reasons: explainLine(prep.ec, r.line, r.binding, params.runs),
    };
  });

  const cancelled = s.cancelledLines;
  const notes: string[] = [
    `Scored against plan "${s.planVersion}" (${s.planStatus}). Builds moved to other months do not change this month's target.`,
    `Stock as of ${s.asOf}: latest inventory snapshot ${s.stockInfo.snapshotDate ?? "none"}, rolled forward with receipts and builds. ${s.stockInfo.recoveredMissingRows} order/part stock records missing from the snapshot were rebuilt from receipts and builds.${s.stockInfo.assumedConsumables.length ? ` No snapshot existed yet, so ${s.stockInfo.assumedConsumables.length} bulk consumables never bought on a PO (${s.stockInfo.assumedConsumables.join(", ")}) are assumed available.` : ""}`,
    params.countSuspectedDuplicateBuilds
      ? "Production rows that repeat an earlier row are counted as real builds (the stock records show their parts were used)."
      : "Production rows that repeat an earlier row are NOT counted.",
    params.assumeMissingPoRaisedToday
      ? "Parts nobody has ordered yet are assumed to be ordered today, with the supplier's usual lead time."
      : "Parts nobody has ordered yet are assumed not to arrive.",
    `Supplier delays are learned from deliveries before ${s.asOf} only; lines on the same PO move together with correlation ${prep.b.rho.toFixed(2)}.`,
    executionNote(prep.exec),
  ];
  const unknown = s.lines.filter((l) => l.inScoredMonth && l.unitPrice === null);
  if (unknown.length)
    notes.push(`${unknown.reduce((a, l) => a + l.plannedQty, 0)} planned units (${[...new Set(unknown.map((l) => `${l.soId} ${l.fgCode}`))].join(", ")}) have no order price: counted in units, value shown as unknown.`);

  const result: ScoreResult = {
    asOf: s.asOf,
    month: s.month,
    planVersion: s.planVersion,
    planStatus: s.planStatus,
    runs: params.runs,
    seed: params.seed,
    execution: {
      buildLagDays: prep.exec.lagDays,
      onTimeRate: prep.exec.onTimeRate,
      source: `lag from ${prep.exec.source.lag}, rate from ${prep.exec.source.rate} (${prep.exec.evidence.builds} past builds)`,
    },
    tree,
    byOrder,
    byProduct,
    byCustomer,
    lines,
    excluded: cancelled.length
      ? [{
          reason: "Cancelled order: not counted in the score",
          planLineIds: cancelled.map((l) => l.planLineId),
          plannedUnits: cancelled.reduce((a, l) => a + l.plannedQty, 0),
          plannedValue: cancelled.reduce((a, l) => a + l.plannedQty * (l.unitPrice ?? 0), 0),
        }]
      : [],
    notes,
    timingMs: { prepare: prep.timing.prepare, simulate: prep.timing.simulate, total: prep.timing.prepare + prep.timing.simulate + (performance.now() - t0) },
  };
  prep.result = result;
  return result;
}

// ---------------------------------------------------------------------------------
// Plan line drill-down: parts -> POs -> supplier
// ---------------------------------------------------------------------------------

export interface PlanLineDetail {
  line: PlanLineResult;
  parts: {
    rmCode: string;
    name: string;
    qtyPerUnit: number;
    neededQty: number;
    reservedStock: number;
    freeStock: number;
    /** Share of runs where this part stopped the line. */
    limitingShare: number;
    notOrderedQty: number;
    /**
     * For a part nobody has ordered: the score assumes a PO goes out today (D-013) to the
     * part's usual supplier. About when it would be usable (median lead + quality check).
     */
    ifOrderedToday: { vendorName: string | null; leadDays: number | null; readyBy: string | null } | null;
    purchaseOrders: {
      poId: string;
      poLineId: string;
      vendorId: string;
      vendorName: string;
      status: "awaiting approval" | "with supplier" | "partly received";
      orderedQty: number;
      receivedQty: number;
      promisedDate: string;
      daysOverdue: number;
      buyer: string;
      supplier: VendorSummary;
    }[];
    awaitingQc: { receiptId: string; qty: number; arrived: string }[];
    explanation: string;
  }[];
}

export function planLineDetail(prep: Prepared, planLineId: string): PlanLineDetail | null {
  const result = scoreOf(prep);
  const line = result.lines.find((l) => l.planLineId === planLineId);
  const st = prep.s.lines.find((l) => l.planLineId === planLineId);
  if (!line || !st) return null;
  const { s } = prep;
  const sim = prep.base.get(st.soId)!;
  const k = sim.lineIdx.indexOf(st.idx);
  const binding = k >= 0 ? sim.binding[k] : new Map<string, number>();
  return {
    line,
    parts: (s.bomByFg.get(st.fgCode) ?? []).map((p) => ({
      rmCode: p.rmCode,
      name: s.names.product.get(p.rmCode) ?? p.rmCode,
      qtyPerUnit: p.qtyPerFg,
      neededQty: st.remaining * p.qtyPerFg,
      reservedStock: s.stock.get(st.soId)?.get(p.rmCode) ?? 0,
      freeStock: s.freeStock.get(p.rmCode) ?? 0,
      limitingShare: (binding.get(p.rmCode) ?? 0) / prep.params.runs,
      notOrderedQty: prep.ec.noPo.get(`${st.soId}|${p.rmCode}`) ?? 0,
      ifOrderedToday: ifOrderedToday(prep, st.soId, p.rmCode),
      purchaseOrders: s.openPoLines
        .filter((o) => o.soId === st.soId && o.rmCode === p.rmCode)
        .map((o) => ({
          poId: o.poId,
          poLineId: o.poLineId,
          vendorId: o.vendorId,
          vendorName: s.names.vendor.get(o.vendorId) ?? o.vendorId,
          status: o.approvedDay === null ? "awaiting approval" : o.firstReceiptDay !== null ? "partly received" : "with supplier",
          orderedQty: o.lineQty,
          receivedQty: o.receivedQty,
          promisedDate: fromDay(o.promisedDay),
          daysOverdue: Math.max(0, s.asOfDay - o.promisedDay),
          buyer: s.names.person.get(o.buyerId) ?? o.buyerId,
          supplier: prep.b.vendorSummary(o.vendorId),
        })),
      awaitingQc: s.pendingQc
        .filter((r) => r.soId === st.soId && r.rmCode === p.rmCode)
        .map((r) => ({ receiptId: r.receiptId, qty: r.qty, arrived: fromDay(r.grnDay) })),
      explanation: describe(prep, st.soId, p.rmCode),
    })),
  };
}

const describe = (prep: Prepared, so: string, rm: string) => describePartSupply(prep.ec, so, rm);

function ifOrderedToday(prep: Prepared, so: string, rm: string): PlanLineDetail["parts"][number]["ifOrderedToday"] {
  if (!prep.ec.noPo.get(`${so}|${rm}`) || !prep.params.assumeMissingPoRaisedToday) return null;
  const { s, b } = prep;
  const v = s.usualVendor.get(rm) ?? null;
  if (!v) return { vendorName: null, leadDays: null, readyBy: null };
  const lead = Math.max(0, b.vendorSummary(v).medianLead);
  return { vendorName: s.names.vendor.get(v) ?? v, leadDays: lead, readyBy: fromDay(s.asOfDay + lead + b.qcLagMedian) };
}

export { chaseList, chasePlan } from "./chase";
export { whatIf } from "./whatIf";
export { DEFAULT_PARAMS, withDefaults, paramsKey } from "./params";
export type * from "./types";
export { poDetail, lateWords, type PoDetail } from "./po";
