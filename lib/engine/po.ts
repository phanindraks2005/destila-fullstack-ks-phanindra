/**
 * One purchase order as known on the as-of date, for the drill-down's last level:
 * its dates, lines, receipts, the supplier's real delivery record, and when the open
 * lines are expected (from the same learned delay distribution the simulation samples).
 * Pure: reads only `Prepared`, and only events dated before the as-of date (D-001).
 */
import type { Prepared } from "./index";
import { sampleAtLeast } from "./dist";
import { fromDay, shortDate, toDay } from "./dates";

export interface PoDetail {
  poId: string;
  soId: string;
  customer: string;
  vendorId: string;
  vendorName: string;
  lane: "Domestic" | "Import";
  buyer: { name: string; role: string };
  raised: string;
  /** null = not approved as of the date. */
  approved: string | null;
  /** "awaiting approval" | "with supplier" | "partly received" | "received" */
  status: "awaiting approval" | "with supplier" | "partly received" | "received";
  lines: {
    poLineId: string;
    rmCode: string;
    partName: string;
    qty: number;
    promised: string;
    /** Receipts known on the date (GRN), with the quality-check result if known. */
    receipts: { receiptId: string; date: string; qty: number; passed: number | null; rejected: number | null }[];
    receivedQty: number;
    /** Qty received and still waiting for quality check. */
    awaitingQc: number;
    /** Qty still to come from the supplier (0 if the line is closed). */
    toCome: number;
    daysOverdue: number;
    /** When the first delivery of a line with nothing received is expected (null otherwise). */
    expected: { likely: string; early: string; late: string } | null;
  }[];
  supplier: {
    deliveries: number;
    /** Learned (the number the score uses): median and 90th percentile days late vs promise. */
    medianDelay: number;
    p90Delay: number;
    /** "Ships now" time used by the action plan: days from today to the gate. */
    fastLeadDays: number;
    /** Real record: first deliveries before the as-of date, days late vs promise (negative = early). */
    history: { daysLate: number; lines: number }[];
    onTimeShare: number | null;
  };
  /** Plain-English summary line. */
  summary: string;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** "about 2-3 weeks" / "about 9 days" for a lateness in days. */
export function lateWords(days: number): string {
  if (days <= 0) return "on time";
  if (days < 14) return `about ${plural(days, "day")} late`;
  const w = days / 7;
  const lo = Math.floor(w);
  return lo === Math.round(w) && w - lo < 0.25 ? `about ${plural(lo, "week")} late` : `about ${lo}-${lo + 1} weeks late`;
}

export function poDetail(prep: Prepared, poId: string): PoDetail | null {
  const { data, s, b } = prep;
  const asOf = s.asOfDay;
  const po = data.purchaseOrders.find((p) => p.poId === poId && toDay(p.createdAt) < asOf);
  if (!po) return null;
  const approvedDay = po.approvedAt && toDay(po.approvedAt) < asOf ? toDay(po.approvedAt) : null;
  const qcByReceipt = new Map(data.qualityChecks.filter((q) => toDay(q.checkedAt) < asOf).map((q) => [q.receiptId, q]));
  const delay = b.delay(po.vendorId);
  const vs = b.vendorSummary(po.vendorId);

  const lines = data.purchaseOrderLines
    .filter((l) => l.poId === poId)
    .map((l) => {
      const receipts = data.receipts
        .filter((r) => r.poLineId === l.poLineId && toDay(r.grnDate) < asOf)
        .sort((a, b) => a.grnDate.localeCompare(b.grnDate))
        .map((r) => {
          const q = qcByReceipt.get(r.receiptId);
          return { receiptId: r.receiptId, date: r.grnDate, qty: r.qty, passed: q ? q.qtyPassed : null, rejected: q ? q.qtyRejected : null };
        });
      const receivedQty = receipts.reduce((a, r) => a + r.qty, 0);
      const open = s.openPoLines.find((o) => o.poLineId === l.poLineId);
      const promisedDay = toDay(l.promisedDate);
      const daysOverdue = open && !receipts.length ? Math.max(0, asOf - promisedDay) : 0;
      let expected: PoDetail["lines"][number]["expected"] = null;
      if (open && !receipts.length) {
        // Same rule as the simulation (D-008): an overdue line is sampled from the part of
        // the supplier's history that was at least this late.
        const at = (u: number) => fromDay(Math.max(asOf, promisedDay + sampleAtLeast(delay, u, daysOverdue)));
        expected = { likely: at(0.5), early: at(0.1), late: at(0.9) };
      }
      return {
        poLineId: l.poLineId,
        rmCode: l.rmCode,
        partName: s.names.product.get(l.rmCode) ?? l.rmCode,
        qty: l.qty,
        promised: l.promisedDate,
        receipts,
        receivedQty,
        awaitingQc: receipts.filter((r) => r.passed === null).reduce((a, r) => a + r.qty, 0),
        toCome: open ? open.remainingQty : 0,
        daysOverdue,
        expected,
      };
    });

  // The supplier's real record: first delivery vs promise, every line delivered before the date.
  const vendorPos = new Set(data.purchaseOrders.filter((p) => p.vendorId === po.vendorId && toDay(p.createdAt) < asOf).map((p) => p.poId));
  const firstGrn = new Map<string, number>();
  for (const r of data.receipts) {
    const d = toDay(r.grnDate);
    if (d >= asOf) continue;
    const cur = firstGrn.get(r.poLineId);
    if (cur === undefined || d < cur) firstGrn.set(r.poLineId, d);
  }
  const counts = new Map<number, number>();
  let onTime = 0;
  let n = 0;
  for (const l of data.purchaseOrderLines) {
    if (!vendorPos.has(l.poId)) continue;
    const g = firstGrn.get(l.poLineId);
    if (g === undefined) continue;
    const late = g - toDay(l.promisedDate);
    counts.set(late, (counts.get(late) ?? 0) + 1);
    n++;
    if (late <= 0) onTime++;
  }
  const history = [...counts].sort((a, b) => a[0] - b[0]).map(([daysLate, c]) => ({ daysLate, lines: c }));

  const anyReceived = lines.some((l) => l.receivedQty > 0);
  const anyOpen = lines.some((l) => l.toCome > 0);
  const status: PoDetail["status"] =
    approvedDay === null ? "awaiting approval" : !anyOpen ? "received" : anyReceived ? "partly received" : "with supplier";

  const vendorName = s.names.vendor.get(po.vendorId) ?? po.vendorId;
  const buyer = s.people.find((p) => p.personId === po.buyerId);
  const first = lines.find((l) => l.expected) ?? lines[0];
  const habit = vs.medianDelay > 0 ? `This supplier is usually ${lateWords(vs.medianDelay)}.` : "This supplier is usually on time.";
  let summary: string;
  if (status === "awaiting approval") summary = `Not approved yet: raised ${plural(asOf - toDay(po.createdAt), "day")} ago. ${habit}`;
  else if (status === "received") summary = `Everything on this PO has arrived.`;
  else if (first?.expected)
    summary = `Promised ${shortDate(toDay(first.promised))}${first.daysOverdue > 0 ? ` (${plural(first.daysOverdue, "day")} ago)` : ""}. ${habit} Expected around ${shortDate(toDay(first.expected.likely))}.`;
  else summary = `Part of the order has arrived; the rest is still to come. ${habit}`;

  return {
    poId,
    soId: po.soId,
    customer: s.names.customer.get(data.salesOrders.find((o) => o.soId === po.soId)?.customerId ?? "") ?? "",
    vendorId: po.vendorId,
    vendorName,
    lane: vs.lane,
    buyer: { name: buyer?.name ?? po.buyerId, role: buyer?.role ?? "" },
    raised: po.createdAt,
    approved: approvedDay === null ? null : fromDay(approvedDay),
    status,
    lines,
    supplier: {
      deliveries: n,
      medianDelay: vs.medianDelay,
      p90Delay: vs.p90Delay,
      fastLeadDays: b.fastLead(po.vendorId),
      history,
      onTimeShare: n ? onTime / n : null,
    },
    summary,
  };
}
