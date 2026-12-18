/**
 * Supplier scorecards (UI v3 part 2, D-072): pure, from what was known on the as-of date only.
 */
import { describe, expect, it } from "vitest";
import { openLines, roundDays, supplierBoard } from "@/lib/engine/scorecard";
import { AS_OF, base, withOrder, withPo } from "./fixture";

describe("roundDays", () => {
  it("rounds halves to the even day, so ties do not all round up", () => {
    expect(roundDays(8.5)).toBe(8);
    expect(roundDays(11.5)).toBe(12);
    expect(roundDays(5.5)).toBe(6);
    expect(roundDays(7.4)).toBe(7);
    expect(roundDays(7.6)).toBe(8);
    expect(roundDays(-0.5)).toBe(0);
  });
});

describe("supplierBoard", () => {
  // V1 delivered 36 lines, 0..11 days late (three each); V2 has none yet.
  const data = withPo(withOrder(base(), "SO-1", "FG1", 100, [{ id: "PL-1", date: "2026-12-20", qty: 10 }]), "PO-9", "SO-1", [
    { rm: "RM-A", qty: 10, promised: "2026-12-01" },
    { rm: "RM-B", qty: 20, promised: "2026-12-30" },
  ], { createdAt: "2026-11-20", approvedAt: null });

  it("learns delay and on-promise share from deliveries before the date", () => {
    const b = supplierBoard(data, AS_OF);
    const v1 = b.suppliers.find((s) => s.vendorId === "V1")!;
    expect(v1.deliveries).toBe(36);
    expect(v1.medianDelay).toBe(5.5);
    // Judged: 36 delivered + the open line whose promise has passed (1 Dec); not the one due 30 Dec.
    expect(v1.dueLines).toBe(37);
    expect(v1.onPromiseCount).toBe(3);
    expect(v1.onPromise).toBeCloseTo(3 / 37, 6);
    const v2 = b.suppliers.find((s) => s.vendorId === "V2")!;
    expect(v2.deliveries).toBe(0);
    expect(v2.medianDelay).toBeNull();
    expect(b.laneMedian.Domestic).toBe(5.5);
    expect(b.laneMedian.Import).toBeNull();
  });

  it("counts open and overdue PO lines, with the oldest overdue first, and sorts worst first", () => {
    const b = supplierBoard(data, AS_OF);
    const v1 = b.suppliers[0];
    expect(v1.vendorId).toBe("V1");
    expect(v1.openLines).toBe(2);
    expect(v1.overdueLines).toBe(1);
    expect(v1.oldestOverdueDays).toBe(14);
    expect(v1.oldestOverduePo).toBe("PO-9");
    expect(v1.unapprovedPos).toBe(1);
  });

  it("never reads the future: a receipt on or after the date does not count", () => {
    const later = { ...data, receipts: [...data.receipts, { receiptId: "GRN-X", poLineId: "PO-9-1", grnDate: AS_OF, qty: 10 }] };
    const v1 = supplierBoard(later, AS_OF).suppliers.find((s) => s.vendorId === "V1")!;
    expect(v1.deliveries).toBe(36);
    expect(v1.overdueLines).toBe(1);
    expect(openLines(later, AS_OF).map((o) => o.poLineId)).toContain("PO-9-1");
    // The day after, it has arrived: 14 days late, no longer open.
    const next = supplierBoard(later, "2026-12-16").suppliers.find((s) => s.vendorId === "V1")!;
    expect(next.deliveries).toBe(37);
    expect(next.overdueLines).toBe(0);
  });
});
