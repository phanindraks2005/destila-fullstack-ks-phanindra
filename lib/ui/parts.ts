/**
 * One clear status per part of a plan line, for the parts table in the drill-down.
 * Decided from what covers the part's need, in the order the factory uses it:
 * stock first, then goods waiting for quality check, then open POs.
 */
import type { PlanLineDetail } from "@/lib/engine";

export type PartStatus = "built" | "in_stock" | "waiting_qc" | "po_on_time" | "po_late" | "po_unapproved" | "not_ordered" | "design";

export const PART_STATUS: Record<PartStatus, { label: string; tone: "good" | "info" | "warn" | "bad" | "neutral" }> = {
  built: { label: "Not needed: line built", tone: "neutral" },
  in_stock: { label: "In stock", tone: "good" },
  waiting_qc: { label: "Waiting for quality check", tone: "info" },
  po_on_time: { label: "On a PO, on time", tone: "info" },
  po_unapproved: { label: "On a PO, not approved", tone: "warn" },
  po_late: { label: "On a PO, late", tone: "bad" },
  not_ordered: { label: "Not ordered", tone: "bad" },
  design: { label: "Design not approved", tone: "bad" },
};

type Part = PlanLineDetail["parts"][number];

export function partStatus(p: Part, lineBlocked: boolean): PartStatus {
  if (lineBlocked) return "design";
  if (p.neededQty <= 0) return "built";
  const have = p.reservedStock + Math.min(p.freeStock, 1e9);
  if (have >= p.neededQty) return "in_stock";
  const qc = p.awaitingQc.reduce((a, r) => a + r.qty, 0);
  if (have + qc >= p.neededQty) return "waiting_qc";
  if (p.purchaseOrders.length) {
    if (p.purchaseOrders.some((o) => o.daysOverdue > 0)) return "po_late";
    if (p.purchaseOrders.some((o) => o.status === "awaiting approval")) return "po_unapproved";
    return "po_on_time";
  }
  if (p.notOrderedQty > 0) return "not_ordered";
  return have + qc > 0 ? "waiting_qc" : "not_ordered";
}

/** The part holding the line back: the one that stopped it in most futures (at least 5%). */
export function holdingPart(parts: Part[]): string | null {
  const top = [...parts].sort((a, b) => b.limitingShare - a.limitingShare)[0];
  return top && top.limitingShare >= 0.05 ? top.rmCode : null;
}
