/**
 * The "known as of" snapshot: everything the engine may use for a given as-of date.
 *
 * As of D = the START of day D. An event is known if it happened on a day before D:
 *   POs created before D; approval known if approved before D; receipts with GRN before D;
 *   quality checks before D; builds before D; the latest inventory snapshot dated <= D.
 * Current-state columns (purchase_order_lines.qty_received, purchase_orders.status) are
 * never read: received qty is rebuilt from dated receipts.
 *
 * STOCK MODEL (found by reconciling the data, see docs/DECISIONS.md):
 *   Reserved stock for (order, part) at the start of day D =
 *       QC-passed qty of that order's receipts checked before D
 *     - parts consumed by that order's builds before D (built_qty x qty_per_fg)
 *   This "ledger" reproduces 14,343 of 14,392 reserved snapshot rows exactly. Snapshots
 *   also MISS rows where the ledger shows stock (789 cases), and in 49 cases hold a
 *   little extra (opening stock with no receipt on file). So:
 *     stock(order, part, D) = max(0, ledger(D) + surplus), where
 *     surplus = max(0, latest snapshot qty - ledger at that snapshot date).
 *   Free stock (no order) is taken from the latest snapshot as is: it is 10 consumables
 *   with 20,000-60,000 units each and does not move with builds.
 */
import type { EngineData, EngineParams } from "./types";
import { monthEndDay, monthOf, monthStartDay, toDay } from "./dates";

export interface BomPart {
  rmCode: string;
  qtyPerFg: number;
}

export interface PlanLineState {
  idx: number;
  planLineId: string;
  planVersion: string;
  month: string;
  buildDay: number;
  buildDate: string;
  soId: string;
  customerId: string;
  fgCode: string;
  plannedQty: number;
  /** Order price per unit; null if the product is not on the order. */
  unitPrice: number | null;
  /** Units of real builds (before as-of) matched to this line, built on/before its date. */
  builtOnTime: number;
  /** Units matched to this line but built after its date. */
  builtLate: number;
  /** Units matched to this line and built before the end of the line's month. */
  builtInMonth: number;
  /** Units still to build. */
  remaining: number;
  inScoredMonth: boolean;
}

export interface OpenPoLine {
  poId: string;
  poLineId: string;
  rmCode: string;
  soId: string;
  vendorId: string;
  buyerId: string;
  lineQty: number;
  receivedQty: number;
  remainingQty: number;
  /** Day of the first known receipt, null if nothing arrived yet. */
  firstReceiptDay: number | null;
  promisedDay: number;
  createdDay: number;
  /** Approval day if known as of the as-of date; null = not approved yet. */
  approvedDay: number | null;
}

export interface PendingQcReceipt {
  receiptId: string;
  poId: string;
  poLineId: string;
  rmCode: string;
  soId: string;
  vendorId: string;
  qty: number;
  grnDay: number;
}

export interface Snapshot {
  asOf: string;
  asOfDay: number;
  month: string;
  monthStartDay: number;
  monthEndDay: number;
  planVersion: string;
  planStatus: "final" | "draft";
  /** Lines the simulation needs: all non-cancelled operative lines up to month end, by build date. */
  lines: PlanLineState[];
  /** Plan lines of the scored month on cancelled orders (excluded from the score). */
  cancelledLines: PlanLineState[];
  bomByFg: Map<string, BomPart[]>;
  /** Products whose BOM has a pending line: cannot be built until approved. */
  pendingBomFgs: Set<string>;
  /** Reserved stock: soId -> rmCode -> qty usable now. */
  stock: Map<string, Map<string, number>>;
  freeStock: Map<string, number>;
  openPoLines: OpenPoLine[];
  pendingQc: PendingQcReceipt[];
  /** Latest inventory snapshot used, and how many reserved rows it was missing. */
  /**
   * Latest inventory snapshot used, how many reserved rows it was missing, and the parts
   * assumed freely available because no snapshot existed yet (see D-025).
   */
  stockInfo: { snapshotDate: string | null; recoveredMissingRows: number; surplusRows: number; assumedConsumables: string[] };
  /** Usual vendor / buyer of each part (most recent PO / most frequent buyer). */
  usualVendor: Map<string, string>;
  usualBuyer: Map<string, string>;
  names: { product: Map<string, string>; vendor: Map<string, string>; person: Map<string, string>; customer: Map<string, string> };
  vendorLane: Map<string, "Domestic" | "Import">;
  people: EngineData["people"];
  poById: Map<string, EngineData["purchaseOrders"][number]>;
  soDueDay: Map<string, number>;
}

const key = (a: string, b: string) => `${a}|${b}`;
/** Stock level used for parts assumed freely available. */
export const UNLIMITED = 1e12;

/** Pick the plan version that counts for each month: the final one, else the latest draft. */
export function operativeVersions(plan: EngineData["productionPlan"]): Map<string, { version: string; status: "final" | "draft" }> {
  const byMonth = new Map<string, Map<string, "final" | "draft">>();
  for (const l of plan) {
    const m = monthOf(l.buildDate);
    if (!byMonth.has(m)) byMonth.set(m, new Map());
    byMonth.get(m)!.set(l.planVersion, l.planStatus);
  }
  const out = new Map<string, { version: string; status: "final" | "draft" }>();
  for (const [m, versions] of byMonth) {
    const all = [...versions.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const finals = all.filter(([, s]) => s === "final");
    // FAIRNESS RULE: if a final version exists it is always the one scored; later drafts
    // that move builds around do not change this month's denominator.
    const [version, status] = (finals.length ? finals : all)[(finals.length ? finals : all).length - 1];
    out.set(m, { version, status });
  }
  return out;
}

export function buildSnapshot(data: EngineData, asOf: string, month: string, params: EngineParams): Snapshot {
  const asOfDay = toDay(asOf);
  const mStart = monthStartDay(month);
  const mEnd = monthEndDay(month);

  // ----- names & lookups --------------------------------------------------------------
  const product = new Map(data.products.map((p) => [p.productCode, p.name]));
  const vendor = new Map(data.vendors.map((v) => [v.vendorId, v.name]));
  const vendorLane = new Map(data.vendors.map((v) => [v.vendorId, v.lane]));
  const person = new Map(data.people.map((p) => [p.personId, p.name]));
  const customer = new Map(data.customers.map((c) => [c.customerId, c.name]));
  const soById = new Map(data.salesOrders.map((s) => [s.soId, s]));
  const soDueDay = new Map(data.salesOrders.map((s) => [s.soId, toDay(s.dueDate)]));
  const price = new Map(data.salesOrderLines.map((l) => [key(l.soId, l.fgCode), l.unitPrice]));

  const bomByFg = new Map<string, BomPart[]>();
  const pendingBomFgs = new Set<string>();
  for (const b of data.bom) {
    if (!bomByFg.has(b.fgCode)) bomByFg.set(b.fgCode, []);
    bomByFg.get(b.fgCode)!.push({ rmCode: b.rmCode, qtyPerFg: b.qtyPerFg });
    if (b.bomStatus === "pending") pendingBomFgs.add(b.fgCode);
  }

  // ----- operative plan + matching real builds to plan lines (first in, first out) ----
  const versions = operativeVersions(data.productionPlan);
  const scoredVersion = versions.get(month) ?? { version: "(no plan)", status: "final" as const };
  const operative = data.productionPlan
    .filter((l) => versions.get(monthOf(l.buildDate))?.version === l.planVersion)
    .map((l) => ({ ...l, buildDay: toDay(l.buildDate) }))
    .sort((a, b) => a.buildDay - b.buildDay || a.planLineId.localeCompare(b.planLineId));

  const actuals = data.productionActuals
    .filter((a) => toDay(a.buildDate) < asOfDay && (params.countSuspectedDuplicateBuilds || !a.suspectedDuplicate))
    .map((a) => ({ ...a, day: toDay(a.buildDate) }))
    .sort((a, b) => a.day - b.day);

  const all: PlanLineState[] = operative.map((l, idx) => ({
    idx,
    planLineId: l.planLineId,
    planVersion: l.planVersion,
    month: monthOf(l.buildDate),
    buildDay: l.buildDay,
    buildDate: l.buildDate,
    soId: l.soId,
    customerId: soById.get(l.soId)?.customerId ?? "",
    fgCode: l.fgCode,
    plannedQty: l.plannedQty,
    unitPrice: price.get(key(l.soId, l.fgCode)) ?? null,
    builtOnTime: 0,
    builtLate: 0,
    builtInMonth: 0,
    remaining: l.plannedQty,
    inScoredMonth: monthOf(l.buildDate) === month,
  }));
  // A real build fills the earliest unfilled plan line of the same order + product.
  // Counted on time if built on or before that line's date. "Built is built."
  const linesByKey = new Map<string, PlanLineState[]>();
  for (const l of all) {
    const k = key(l.soId, l.fgCode);
    if (!linesByKey.has(k)) linesByKey.set(k, []);
    linesByKey.get(k)!.push(l);
  }
  for (const a of actuals) {
    let left = a.builtQty;
    for (const l of linesByKey.get(key(a.soId, a.fgCode)) ?? []) {
      if (left <= 0) break;
      const take = Math.min(left, l.remaining);
      if (take <= 0) continue;
      l.remaining -= take;
      if (a.day <= l.buildDay) l.builtOnTime += take;
      else l.builtLate += take;
      if (a.day <= monthEndDay(l.month)) l.builtInMonth += take;
      left -= take;
    }
  }

  const isCancelled = (so: string) => soById.get(so)?.status === "cancelled";
  const lines = all.filter((l) => l.buildDay <= mEnd && !isCancelled(l.soId));
  const cancelledLines = all.filter((l) => l.inScoredMonth && isCancelled(l.soId));

  // ----- purchasing as known on the as-of date ---------------------------------------
  const knownPos = data.purchaseOrders.filter((p) => toDay(p.createdAt) < asOfDay);
  const poById = new Map(knownPos.map((p) => [p.poId, p]));
  const knownLines = data.purchaseOrderLines.filter((l) => poById.has(l.poId));
  const lineById = new Map(knownLines.map((l) => [l.poLineId, l]));
  const knownReceipts = data.receipts.filter((r) => lineById.has(r.poLineId) && toDay(r.grnDate) < asOfDay);
  const knownQc = new Map(
    data.qualityChecks.filter((q) => toDay(q.checkedAt) < asOfDay).map((q) => [q.receiptId, q]),
  );

  const receiptsByLine = new Map<string, typeof knownReceipts>();
  for (const r of knownReceipts) {
    if (!receiptsByLine.has(r.poLineId)) receiptsByLine.set(r.poLineId, []);
    receiptsByLine.get(r.poLineId)!.push(r);
  }

  const openPoLines: OpenPoLine[] = [];
  for (const l of knownLines) {
    const po = poById.get(l.poId)!;
    const rs = receiptsByLine.get(l.poLineId) ?? [];
    const received = rs.reduce((s, r) => s + r.qty, 0);
    // No line in the data was ever delivered in more than 2 parts: after a second
    // delivery the line is treated as closed even if a few units short.
    if (received >= l.qty || rs.length >= 2) continue;
    openPoLines.push({
      poId: l.poId,
      poLineId: l.poLineId,
      rmCode: l.rmCode,
      soId: po.soId,
      vendorId: po.vendorId,
      buyerId: po.buyerId,
      lineQty: l.qty,
      receivedQty: received,
      remainingQty: l.qty - received,
      firstReceiptDay: rs.length ? Math.min(...rs.map((r) => toDay(r.grnDate))) : null,
      promisedDay: toDay(l.promisedDate),
      createdDay: toDay(po.createdAt),
      approvedDay: po.approvedAt && toDay(po.approvedAt) < asOfDay ? toDay(po.approvedAt) : null,
    });
  }

  const pendingQc: PendingQcReceipt[] = knownReceipts
    .filter((r) => !knownQc.has(r.receiptId))
    .map((r) => {
      const l = lineById.get(r.poLineId)!;
      const po = poById.get(l.poId)!;
      return { receiptId: r.receiptId, poId: po.poId, poLineId: l.poLineId, rmCode: l.rmCode, soId: po.soId, vendorId: po.vendorId, qty: r.qty, grnDay: toDay(r.grnDate) };
    });

  // ----- stock: ledger + snapshot surplus --------------------------------------------
  /** Ledger of reserved stock at the start of `day`. */
  const ledgerAt = (day: number): Map<string, number> => {
    const led = new Map<string, number>();
    for (const r of data.receipts) {
      const q = qcByReceipt.get(r.receiptId);
      if (!q || toDay(q.checkedAt) >= day) continue;
      const l = allLineById.get(r.poLineId);
      const po = l && allPoById.get(l.poId);
      if (!l || !po) continue;
      const k = key(po.soId, l.rmCode);
      led.set(k, (led.get(k) ?? 0) + q.qtyPassed);
    }
    for (const a of data.productionActuals) {
      if (toDay(a.buildDate) >= day) continue;
      if (!params.countSuspectedDuplicateBuilds && a.suspectedDuplicate) continue;
      for (const p of bomByFg.get(a.fgCode) ?? []) {
        const k = key(a.soId, p.rmCode);
        led.set(k, (led.get(k) ?? 0) - a.builtQty * p.qtyPerFg);
      }
    }
    return led;
  };
  const qcByReceipt = new Map(data.qualityChecks.map((q) => [q.receiptId, q]));
  const allLineById = new Map(data.purchaseOrderLines.map((l) => [l.poLineId, l]));
  const allPoById = new Map(data.purchaseOrders.map((p) => [p.poId, p]));

  const snapDates = [...new Set(data.inventorySnapshots.map((s) => s.snapshotDate))].filter((d) => toDay(d) <= asOfDay).sort();
  const snapDate = snapDates.length ? snapDates[snapDates.length - 1] : null;
  const snapRows = snapDate ? data.inventorySnapshots.filter((s) => s.snapshotDate === snapDate) : [];
  const freeStock = new Map<string, number>();
  const snapReserved = new Map<string, number>();
  for (const s of snapRows) {
    if (s.soId === null) freeStock.set(s.rmCode, (freeStock.get(s.rmCode) ?? 0) + s.qtyUsable);
    else snapReserved.set(key(s.soId, s.rmCode), s.qtyUsable);
  }
  // No snapshot yet (before 5 Oct in this data): free stock is unknown. Parts of approved
  // BOMs that were never bought on any PO known by the date are bulk consumables (screws,
  // labels, manuals...) issued from a free pool that is replenished outside POs. Treat
  // them as available rather than as zero. On every later date the snapshot decides.
  const assumedConsumables: string[] = [];
  if (!snapDate) {
    const purchased = new Set(data.purchaseOrderLines.filter((l) => poById.has(l.poId)).map((l) => l.rmCode));
    const approvedParts = new Set(data.bom.filter((b) => !pendingBomFgs.has(b.fgCode)).map((b) => b.rmCode));
    for (const rm of [...approvedParts].sort()) {
      if (purchased.has(rm)) continue;
      freeStock.set(rm, UNLIMITED);
      assumedConsumables.push(rm);
    }
  }
  const ledgerNow = ledgerAt(asOfDay);
  const ledgerAtSnap = snapDate ? (toDay(snapDate) === asOfDay ? ledgerNow : ledgerAt(toDay(snapDate))) : new Map<string, number>();
  let recoveredMissingRows = 0;
  let surplusRows = 0;
  const stock = new Map<string, Map<string, number>>();
  const allKeys = new Set([...ledgerNow.keys(), ...snapReserved.keys()]);
  for (const k of allKeys) {
    const snapQty = snapReserved.get(k);
    const ledSnap = ledgerAtSnap.get(k) ?? 0;
    if (snapDate && snapQty === undefined && ledSnap > 0) recoveredMissingRows++;
    const surplus = snapQty === undefined ? 0 : Math.max(0, snapQty - ledSnap);
    if (surplus > 0) surplusRows++;
    const qty = Math.max(0, (ledgerNow.get(k) ?? 0) + surplus);
    if (qty <= 0) continue;
    const [so, rm] = k.split("|");
    if (!stock.has(so)) stock.set(so, new Map());
    stock.get(so)!.set(rm, qty);
  }

  // ----- usual vendor / buyer per part (from POs known as of the date) --------------
  const usualVendor = new Map<string, string>();
  const buyerCounts = new Map<string, Map<string, number>>();
  const byCreated = [...knownLines].sort((a, b) => poById.get(a.poId)!.createdAt.localeCompare(poById.get(b.poId)!.createdAt));
  for (const l of byCreated) {
    const po = poById.get(l.poId)!;
    usualVendor.set(l.rmCode, po.vendorId); // last one wins = most recent supplier
    if (!buyerCounts.has(l.rmCode)) buyerCounts.set(l.rmCode, new Map());
    const m = buyerCounts.get(l.rmCode)!;
    m.set(po.buyerId, (m.get(po.buyerId) ?? 0) + 1);
  }
  const usualBuyer = new Map<string, string>();
  for (const [rm, m] of buyerCounts) usualBuyer.set(rm, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]);

  return {
    asOf,
    asOfDay,
    month,
    monthStartDay: mStart,
    monthEndDay: mEnd,
    planVersion: scoredVersion.version,
    planStatus: scoredVersion.status,
    lines,
    cancelledLines,
    bomByFg,
    pendingBomFgs,
    stock,
    freeStock,
    openPoLines,
    pendingQc,
    stockInfo: { snapshotDate: snapDate, recoveredMissingRows, surplusRows, assumedConsumables },
    usualVendor,
    usualBuyer,
    names: { product, vendor, person, customer },
    vendorLane,
    people: data.people,
    poById,
    soDueDay,
  };
}

/** Parts a set of plan lines still needs, per (order, part). */
export interface NoPoNeed {
  soId: string;
  rmCode: string;
  qty: number;
}

/**
 * Shortfall nobody has ordered yet: what the open lines (up to month end) still need,
 * minus reserved stock, free stock, open PO quantities and receipts waiting for QC.
 * Lines of products with a pending BOM count only if that product is unblocked.
 */
export function computeNoPoNeeds(s: Snapshot, unblockedFgs: ReadonlySet<string>): NoPoNeed[] {
  const need = new Map<string, number>();
  for (const l of s.lines) {
    if (l.remaining <= 0) continue;
    if (s.pendingBomFgs.has(l.fgCode) && !unblockedFgs.has(l.fgCode)) continue;
    for (const p of s.bomByFg.get(l.fgCode) ?? []) {
      const k = key(l.soId, p.rmCode);
      need.set(k, (need.get(k) ?? 0) + l.remaining * p.qtyPerFg);
    }
  }
  for (const o of s.openPoLines) {
    const k = key(o.soId, o.rmCode);
    if (need.has(k)) need.set(k, need.get(k)! - o.remainingQty);
  }
  for (const r of s.pendingQc) {
    const k = key(r.soId, r.rmCode);
    if (need.has(k)) need.set(k, need.get(k)! - r.qty);
  }
  const out: NoPoNeed[] = [];
  for (const [k, q] of need) {
    const [soId, rmCode] = k.split("|");
    const left = q - (s.stock.get(soId)?.get(rmCode) ?? 0) - (s.freeStock.get(rmCode) ?? 0);
    if (left > 0) out.push({ soId, rmCode, qty: left });
  }
  return out.sort((a, b) => a.soId.localeCompare(b.soId) || a.rmCode.localeCompare(b.rmCode));
}
