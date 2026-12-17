/**
 * Supplier, approval and quality behaviour, learned from history known as of the date.
 *
 * Every distribution is a censoring-aware Kaplan-Meier estimate (see dist.ts): open POs
 * count as "not arrived yet, at least this late", so slow suppliers are not flattered by
 * only looking at what already arrived.
 *
 * Shrinkage: a vendor with n deliveries gets weight n / (n + k) on its own history and
 * the rest on its lane (Domestic / Import). With k = 20, a vendor with 10 deliveries is
 * one third itself, two thirds lane; one with 160 is 89% itself.
 */
import type { EngineData, EngineParams } from "./types";
import { kaplanMeier, mix, quantile, type Dist, type Observation } from "./dist";
import { toDay } from "./dates";
import type { Snapshot } from "./asOf";

export interface VendorSummary {
  vendorId: string;
  lane: "Domestic" | "Import";
  deliveries: number;
  /** Median days late vs promise (shrunk). Negative = early. */
  medianDelay: number;
  p90Delay: number;
  /** Median days from PO creation to first delivery (shrunk). */
  medianLead: number;
}

export interface Behaviour {
  /** First delivery minus promised date, days. */
  delay: (vendorId: string) => Dist;
  /** First delivery minus PO creation, days (for POs not raised yet). */
  lead: (vendorId: string | null) => Dist;
  /** PO approval minus creation, days. */
  approval: (buyerId: string) => Dist;
  approvalMedian: (buyerId: string) => number;
  /** Quality check minus GRN, days. */
  qcLag: Dist;
  qcLagMedian: number;
  /** Share of PO lines whose first delivery was only part of the order. */
  splitProb: number;
  /** First-delivery share of the line qty, for split lines (empirical list). */
  splitFracs: number[];
  /** Days between first and second delivery of a split line. */
  splitGap: Dist;
  /**
   * "If the supplier ships now": days from today to GRN, the fast tail (chaseArrivalQuantile)
   * of this supplier's order-to-GRN times, shrunk toward its lane. At least 1 day (D-029).
   */
  fastLead: (vendorId: string) => number;
  /** The same per lane, for docs and notes. */
  laneFastLead: { Domestic: number; Import: number };
  /** Rejected share per delivery: vendor list, lane list, vendor weight. */
  rejects: (vendorId: string | null) => { own: number[]; lane: number[]; w: number };
  /** Correlation of delays between lines of the same PO (the "same truck" effect). */
  rho: number;
  vendorSummary: (vendorId: string) => VendorSummary;
}

export function learnBehaviour(data: EngineData, s: Snapshot, params: EngineParams): Behaviour {
  const asOf = s.asOfDay;
  const T = params.tailMeanDays;
  const laneOf = (v: string | null) => (v ? s.vendorLane.get(v) ?? "Domestic" : "Domestic");

  const pos = data.purchaseOrders.filter((p) => toDay(p.createdAt) < asOf);
  const poById = new Map(pos.map((p) => [p.poId, p]));
  const lines = data.purchaseOrderLines.filter((l) => poById.has(l.poId));
  const receiptsByLine = new Map<string, { day: number; qty: number; id: string }[]>();
  for (const r of data.receipts) {
    const d = toDay(r.grnDate);
    if (d >= asOf) continue;
    if (!receiptsByLine.has(r.poLineId)) receiptsByLine.set(r.poLineId, []);
    receiptsByLine.get(r.poLineId)!.push({ day: d, qty: r.qty, id: r.receiptId });
  }
  for (const rs of receiptsByLine.values()) rs.sort((a, b) => a.day - b.day);

  // ----- delivery delay vs promise, and lead time from creation ----------------------
  const delayObs = new Map<string, Observation[]>(); // by vendor
  const leadObs = new Map<string, Observation[]>();
  const pairDelays = new Map<string, number[]>(); // poId -> delays of its delivered lines
  const splitFracs: number[] = [];
  const gapObs: Observation[] = [];
  let withReceipt = 0;
  let split = 0;
  const push = (m: Map<string, Observation[]>, k: string, o: Observation) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(o);
  };
  for (const l of lines) {
    const po = poById.get(l.poId)!;
    const promised = toDay(l.promisedDate);
    const created = toDay(po.createdAt);
    const rs = receiptsByLine.get(l.poLineId) ?? [];
    if (rs.length) {
      const first = rs[0].day;
      push(delayObs, po.vendorId, { t: first - promised, event: true });
      push(leadObs, po.vendorId, { t: first - created, event: true });
      if (!pairDelays.has(po.poId)) pairDelays.set(po.poId, []);
      pairDelays.get(po.poId)!.push(first - promised);
      withReceipt++;
      if (rs[0].qty < l.qty) {
        split++;
        splitFracs.push(rs[0].qty / l.qty);
        if (rs.length >= 2) gapObs.push({ t: rs[1].day - first, event: true });
        else gapObs.push({ t: asOf - 1 - first, event: false });
      }
    } else if (po.approvedAt && toDay(po.approvedAt) < asOf) {
      // Open and approved: still waiting, so at least (asOf - 1 - promised) days late.
      push(delayObs, po.vendorId, { t: asOf - 1 - promised, event: false });
      push(leadObs, po.vendorId, { t: asOf - 1 - created, event: false });
    }
  }

  // ----- approval delay per buyer ----------------------------------------------------
  const apprObs = new Map<string, Observation[]>();
  for (const po of pos) {
    const created = toDay(po.createdAt);
    if (po.approvedAt && toDay(po.approvedAt) < asOf) push(apprObs, po.buyerId, { t: toDay(po.approvedAt) - created, event: true });
    else push(apprObs, po.buyerId, { t: asOf - 1 - created, event: false });
  }

  // ----- quality check delay and rejections ------------------------------------------
  const qcByReceipt = new Map(data.qualityChecks.map((q) => [q.receiptId, q]));
  const qcObs: Observation[] = [];
  const rejectByVendor = new Map<string, number[]>();
  const rejectByLane = new Map<string, number[]>();
  const lineById = new Map(lines.map((l) => [l.poLineId, l]));
  for (const [lineId, rs] of receiptsByLine) {
    const l = lineById.get(lineId);
    const po = l && poById.get(l.poId);
    if (!po) continue;
    for (const r of rs) {
      const q = qcByReceipt.get(r.id);
      if (q && toDay(q.checkedAt) < asOf) {
        qcObs.push({ t: toDay(q.checkedAt) - r.day, event: true });
        const frac = q.qtyRejected / Math.max(1, q.qtyPassed + q.qtyRejected);
        if (!rejectByVendor.has(po.vendorId)) rejectByVendor.set(po.vendorId, []);
        rejectByVendor.get(po.vendorId)!.push(frac);
        const lane = laneOf(po.vendorId);
        if (!rejectByLane.has(lane)) rejectByLane.set(lane, []);
        rejectByLane.get(lane)!.push(frac);
      } else {
        qcObs.push({ t: asOf - 1 - r.day, event: false });
      }
    }
  }

  // ----- same-truck correlation: delays of two lines on the same PO ------------------
  let rho = 0;
  if (params.samePoCorrelation === "learned") {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const d of pairDelays.values()) if (d.length >= 2) { xs.push(d[0]); ys.push(d[1]); }
    rho = xs.length >= 10 ? Math.min(0.9, Math.max(0, pearson(xs, ys))) : 0;
  } else rho = params.samePoCorrelation;

  // ----- assemble with shrinkage -------------------------------------------------------
  const laneDist = (m: Map<string, Observation[]>, lane: string | null) => {
    const obs: Observation[] = [];
    for (const [v, o] of m) if (lane === null || laneOf(v) === lane) obs.push(...o);
    return kaplanMeier(obs, T);
  };
  const shrunk = (m: Map<string, Observation[]>) => {
    const lanes = { Domestic: laneDist(m, "Domestic"), Import: laneDist(m, "Import") };
    const pooled = laneDist(m, null);
    const cache = new Map<string, Dist>();
    return (v: string | null): Dist => {
      const k = v ?? "";
      if (!cache.has(k)) {
        const lane = v ? lanes[laneOf(v)] : pooled;
        const base = lane.n ? lane : pooled;
        const own = v ? kaplanMeier(m.get(v) ?? [], T) : base;
        cache.set(k, v ? mix(own, own.n / (own.n + params.shrinkK), base) : base);
      }
      return cache.get(k)!;
    };
  };
  const delay = shrunk(delayObs);
  const lead = shrunk(leadObs);

  const apprAll = kaplanMeier([...apprObs.values()].flat(), T);
  const apprCache = new Map<string, Dist>();
  const approval = (b: string) => {
    if (!apprCache.has(b)) {
      const own = kaplanMeier(apprObs.get(b) ?? [], T);
      apprCache.set(b, mix(own, own.n / (own.n + params.shrinkK), apprAll));
    }
    return apprCache.get(b)!;
  };
  const qcLag = kaplanMeier(qcObs, T);

  const allRejects = [...rejectByLane.values()].flat();
  const rejects = (v: string | null) => {
    const own = (v && rejectByVendor.get(v)) || [];
    const lane = rejectByLane.get(laneOf(v)) ?? allRejects;
    return { own, lane: lane.length ? lane : [0], w: own.length / (own.length + params.shrinkK) };
  };

  const vendorSummary = (v: string): VendorSummary => ({
    vendorId: v,
    lane: laneOf(v),
    deliveries: (delayObs.get(v) ?? []).filter((o) => o.event).length,
    medianDelay: quantile(delay(v), 0.5),
    p90Delay: quantile(delay(v), 0.9),
    medianLead: quantile(lead(v), 0.5),
  });

  const fast = (d: Dist) => Math.max(1, quantile(d, params.chaseArrivalQuantile));
  const laneFastLead = { Domestic: fast(laneDist(leadObs, "Domestic")), Import: fast(laneDist(leadObs, "Import")) };

  return {
    fastLead: (v) => fast(lead(v)),
    laneFastLead,
    delay: (v) => delay(v),
    lead,
    approval,
    approvalMedian: (b) => quantile(approval(b), 0.5),
    qcLag,
    qcLagMedian: quantile(qcLag, 0.5),
    splitProb: withReceipt ? split / withReceipt : 0,
    splitFracs: splitFracs.length ? splitFracs : [1],
    splitGap: kaplanMeier(gapObs, T),
    rejects,
    rho,
    vendorSummary,
  };
}

function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}
