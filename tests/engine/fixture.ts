/**
 * A tiny factory for engine tests.
 *
 *   FG1 = 1 x RM-A + 2 x RM-B      (BOM approved)
 *   FG2 = 1 x RM-C                 (BOM approved)
 *   Supplier V1 (domestic) has 12 delivered past POs, 0..11 days late, so delay
 *   distributions exist. SO-H is a historical order those POs were bought for.
 *
 * Each test adds its own plan, orders, POs and stock on top of `base()`.
 */
import type { EngineData } from "@/lib/engine/types";

export const AS_OF = "2026-12-15";
export const MONTH = "2026-12";

type D = EngineData;

export function base(): D {
  const history = Array.from({ length: 12 }, (_, i) => i);
  const day = (d: number) => `2026-10-${String(d).padStart(2, "0")}`;
  return {
    products: [
      { productCode: "FG1", name: "Chimney 60", type: "FG" },
      { productCode: "FG2", name: "Hob 2", type: "FG" },
      { productCode: "RM-A", name: "Glass 60", type: "RM" },
      { productCode: "RM-B", name: "Bracket", type: "RM" },
      { productCode: "RM-C", name: "Burner", type: "RM" },
    ],
    vendors: [
      { vendorId: "V1", name: "Eastline Glass", country: "India", lane: "Domestic" },
      { vendorId: "V2", name: "Far Port Parts", country: "China", lane: "Import" },
    ],
    people: [
      { personId: "P1", name: "Rohan Buyer", department: "Purchase", role: "Buyer" },
      { personId: "P2", name: "Manish Head", department: "Purchase", role: "Purchase head" },
      { personId: "P3", name: "Anjali QC", department: "Quality", role: "IQC inspector" },
      { personId: "P4", name: "Tarun NPD", department: "NPD", role: "NPD head" },
    ],
    customers: [{ customerId: "C1", name: "Acme Retail" }],
    bom: [
      { fgCode: "FG1", rmCode: "RM-A", qtyPerFg: 1, bomStatus: "approved" },
      { fgCode: "FG1", rmCode: "RM-B", qtyPerFg: 2, bomStatus: "approved" },
      { fgCode: "FG2", rmCode: "RM-C", qtyPerFg: 1, bomStatus: "approved" },
    ],
    salesOrders: [{ soId: "SO-H", customerId: "C1", createdAt: "2026-09-01", dueDate: "2026-10-31", status: "confirmed" }],
    salesOrderLines: [],
    productionPlan: [],
    productionActuals: [],
    purchaseOrders: history.map((i) => ({
      poId: `PO-H${i}`,
      vendorId: "V1",
      buyerId: "P1",
      soId: "SO-H",
      createdAt: day(1),
      approvedAt: day(2),
    })),
    purchaseOrderLines: history.flatMap((i) => [
      { poLineId: `PO-H${i}-1`, poId: `PO-H${i}`, rmCode: "RM-A", qty: 10, promisedDate: day(10) },
      { poLineId: `PO-H${i}-2`, poId: `PO-H${i}`, rmCode: "RM-B", qty: 10, promisedDate: day(10) },
      { poLineId: `PO-H${i}-3`, poId: `PO-H${i}`, rmCode: "RM-C", qty: 10, promisedDate: day(10) },
    ]),
    receipts: history.flatMap((i) =>
      [1, 2, 3].map((k) => ({ receiptId: `GRN-H${i}-${k}`, poLineId: `PO-H${i}-${k}`, grnDate: day(10 + i), qty: 10 })),
    ),
    qualityChecks: history.flatMap((i) =>
      [1, 2, 3].map((k) => ({ receiptId: `GRN-H${i}-${k}`, checkedAt: day(11 + i), qtyPassed: 10, qtyRejected: 0, checkedBy: "P3" })),
    ),
    inventorySnapshots: [],
  };
}

/** Add a confirmed order with one product line and its plan lines (final plan of the month). */
export function withOrder(
  d: D,
  so: string,
  fg: string,
  price: number | null,
  plan: { id: string; date: string; qty: number; version?: string; status?: "final" | "draft" }[],
  status: "confirmed" | "cancelled" = "confirmed",
): D {
  const total = plan.reduce((a, p) => a + p.qty, 0);
  return {
    ...d,
    salesOrders: [...d.salesOrders, { soId: so, customerId: "C1", createdAt: "2026-11-01", dueDate: "2026-12-31", status }],
    salesOrderLines: price === null ? d.salesOrderLines : [...d.salesOrderLines, { soId: so, fgCode: fg, qty: total, unitPrice: price }],
    productionPlan: [
      ...d.productionPlan,
      ...plan.map((p) => ({
        planLineId: p.id,
        planVersion: p.version ?? `${p.date.slice(0, 7)} final`,
        planStatus: p.status ?? ("final" as const),
        buildDate: p.date,
        soId: so,
        fgCode: fg,
        plannedQty: p.qty,
      })),
    ],
  };
}

/** Reserved stock for an order on the as-of snapshot. */
export function withStock(d: D, so: string | null, rm: string, qty: number, date = AS_OF): D {
  return { ...d, inventorySnapshots: [...d.inventorySnapshots, { snapshotDate: date, rmCode: rm, soId: so, qtyUsable: qty }] };
}

/** An open PO for an order. */
export function withPo(
  d: D,
  po: string,
  so: string,
  lines: { rm: string; qty: number; promised: string }[],
  opts: { createdAt?: string; approvedAt?: string | null; vendor?: string; buyer?: string } = {},
): D {
  return {
    ...d,
    purchaseOrders: [
      ...d.purchaseOrders,
      {
        poId: po,
        vendorId: opts.vendor ?? "V1",
        buyerId: opts.buyer ?? "P1",
        soId: so,
        createdAt: opts.createdAt ?? "2026-12-01",
        approvedAt: opts.approvedAt === undefined ? "2026-12-02" : opts.approvedAt,
      },
    ],
    purchaseOrderLines: [
      ...d.purchaseOrderLines,
      ...lines.map((l, i) => ({ poLineId: `${po}-${i + 1}`, poId: po, rmCode: l.rm, qty: l.qty, promisedDate: l.promised })),
    ],
  };
}
