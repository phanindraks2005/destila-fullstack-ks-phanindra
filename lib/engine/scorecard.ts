/**
 * Supplier scorecards (UI v3 part 2, D-072): each supplier's delivery record as known on the
 * as-of date, for the Suppliers screen and search. Pure: reads EngineData, uses only POs raised
 * and receipts dated before the as-of date (D-001), never a current-state column.
 *
 * The record counts first deliveries of PO lines against their promised date, so it only sees
 * what has arrived: a slow supplier's still-open lines are missing from it, which flatters it.
 * The score does not have that blind spot (suppliers.ts counts open lines as "at least this
 * late"); `expectedDelay` is that learned number, passed in by the caller.
 */
import type { EngineData } from "./types";
import { fromDay, toDay } from "./dates";

export interface SupplierCard {
  vendorId: string;
  name: string;
  lane: "Domestic" | "Import";
  /** PO lines with a first delivery before the date. */
  deliveries: number;
  /** Median days late of those first deliveries vs promise (negative = early); null if none. */
  medianDelay: number | null;
  /**
   * Share of PO lines that can be judged on the date (promise passed, or already arrived) whose
   * first delivery came on or before the promise; null if none. Open lines past their promise
   * count as missed, so this share is not flattered by what has not arrived.
   */
  onPromise: number | null;
  onPromiseCount: number;
  dueLines: number;
  /** PO lines raised before the date with something still to come. */
  openLines: number;
  /** Open PO lines past their promised date (nothing or only part received). */
  overdueLines: number;
  /** Days the most overdue open line is past its promise (0 if none). */
  oldestOverdueDays: number;
  /** The PO of that line, or null. */
  oldestOverduePo: string | null;
  /** Open POs not approved yet. */
  unapprovedPos: number;
}

export interface SupplierBoard {
  asOf: string;
  suppliers: SupplierCard[];
  /** All suppliers together: deliveries, and the share of due lines delivered on promise. */
  deliveries: number;
  onPromise: number | null;
  onPromiseCount: number;
  dueLines: number;
  /** Median first-delivery delay per lane, across every delivery of the lane. */
  laneMedian: { Domestic: number | null; Import: number | null };
  laneDeliveries: { Domestic: number; Import: number };
}

/** Whole days, halves to the even day (8.5 -> 8, 11.5 -> 12), so ties do not all round up. */
export function roundDays(x: number): number {
  const f = Math.floor(x);
  const r = x - f;
  return r > 0.5 || (r === 0.5 && f % 2 !== 0) ? f + 1 : f;
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** One open PO line, for the scorecard and for search. */
export interface OpenLineFact {
  poId: string;
  poLineId: string;
  vendorId: string;
  soId: string;
  rmCode: string;
  promised: string;
  /** Days past the promise (0 if not due yet), whether nothing or only part has arrived. */
  overdueDays: number;
  received: number;
  qty: number;
  approved: boolean;
  /** Days since the PO was raised. */
  ageDays: number;
}

/** Open PO lines as known on the date: raised before it, with something still to come. */
export function openLines(data: EngineData, asOf: string): OpenLineFact[] {
  const day = toDay(asOf);
  const pos = new Map(data.purchaseOrders.filter((p) => toDay(p.createdAt) < day).map((p) => [p.poId, p]));
  const got = new Map<string, number>();
  for (const r of data.receipts) if (toDay(r.grnDate) < day) got.set(r.poLineId, (got.get(r.poLineId) ?? 0) + r.qty);
  const out: OpenLineFact[] = [];
  for (const l of data.purchaseOrderLines) {
    const po = pos.get(l.poId);
    if (!po) continue;
    const received = got.get(l.poLineId) ?? 0;
    if (received >= l.qty) continue;
    const promised = toDay(l.promisedDate);
    out.push({
      poId: l.poId,
      poLineId: l.poLineId,
      vendorId: po.vendorId,
      soId: po.soId,
      rmCode: l.rmCode,
      promised: l.promisedDate,
      overdueDays: Math.max(0, day - promised),
      received,
      qty: l.qty,
      approved: !!po.approvedAt && toDay(po.approvedAt) < day,
      ageDays: day - toDay(po.createdAt),
    });
  }
  return out;
}

export function supplierBoard(data: EngineData, asOf: string): SupplierBoard {
  const day = toDay(asOf);
  const pos = new Map(data.purchaseOrders.filter((p) => toDay(p.createdAt) < day).map((p) => [p.poId, p]));
  const firstGrn = new Map<string, number>();
  for (const r of data.receipts) {
    const d = toDay(r.grnDate);
    if (d >= day) continue;
    const cur = firstGrn.get(r.poLineId);
    if (cur === undefined || d < cur) firstGrn.set(r.poLineId, d);
  }
  const delays = new Map<string, number[]>();
  const due = new Map<string, { due: number; on: number }>();
  for (const l of data.purchaseOrderLines) {
    const po = pos.get(l.poId);
    if (!po) continue;
    const promised = toDay(l.promisedDate);
    const g = firstGrn.get(l.poLineId);
    // A line can be judged once its promise has passed or it has arrived (early ones count too).
    if (promised < day || g !== undefined) {
      const c = due.get(po.vendorId) ?? { due: 0, on: 0 };
      c.due++;
      if (g !== undefined && g <= promised) c.on++;
      due.set(po.vendorId, c);
    }
    if (g === undefined) continue;
    if (!delays.has(po.vendorId)) delays.set(po.vendorId, []);
    delays.get(po.vendorId)!.push(g - promised);
  }
  const open = openLines(data, asOf);
  const byVendor = new Map<string, OpenLineFact[]>();
  for (const o of open) {
    if (!byVendor.has(o.vendorId)) byVendor.set(o.vendorId, []);
    byVendor.get(o.vendorId)!.push(o);
  }

  const lanes = { Domestic: [] as number[], Import: [] as number[] };
  const suppliers: SupplierCard[] = data.vendors.map((v) => {
    const ds = delays.get(v.vendorId) ?? [];
    lanes[v.lane].push(...ds);
    const ol = byVendor.get(v.vendorId) ?? [];
    const overdue = ol.filter((o) => o.overdueDays > 0).sort((a, b) => b.overdueDays - a.overdueDays || a.poId.localeCompare(b.poId));
    const c = due.get(v.vendorId) ?? { due: 0, on: 0 };
    return {
      vendorId: v.vendorId,
      name: v.name,
      lane: v.lane,
      deliveries: ds.length,
      medianDelay: median(ds),
      onPromise: c.due ? c.on / c.due : null,
      onPromiseCount: c.on,
      dueLines: c.due,
      openLines: ol.length,
      overdueLines: overdue.length,
      oldestOverdueDays: overdue[0]?.overdueDays ?? 0,
      oldestOverduePo: overdue[0]?.poId ?? null,
      unapprovedPos: new Set(ol.filter((o) => !o.approved).map((o) => o.poId)).size,
    };
  });
  // Worst first: most overdue lines, then most open, then the oldest overdue, then the name.
  suppliers.sort(
    (a, b) => b.overdueLines - a.overdueLines || b.openLines - a.openLines || b.oldestOverdueDays - a.oldestOverdueDays || a.name.localeCompare(b.name),
  );
  const dueAll = suppliers.reduce((a, s) => a + s.dueLines, 0);
  const onP = suppliers.reduce((a, s) => a + s.onPromiseCount, 0);
  return {
    asOf: fromDay(day),
    suppliers,
    deliveries: suppliers.reduce((a, s) => a + s.deliveries, 0),
    onPromise: dueAll ? onP / dueAll : null,
    onPromiseCount: onP,
    dueLines: dueAll,
    laneMedian: { Domestic: median(lanes.Domestic), Import: median(lanes.Import) },
    laneDeliveries: { Domestic: lanes.Domestic.length, Import: lanes.Import.length },
  };
}
