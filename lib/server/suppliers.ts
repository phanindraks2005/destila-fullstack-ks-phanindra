/**
 * Server-only: the Suppliers screen's data (UI v3 part 2, D-072). Each supplier's record as known
 * on the as-of date (lib/engine/scorecard.ts), the delay the score itself expects (learned with
 * open POs counted, lib/engine/suppliers.ts), and each supplier's open POs for the row's list.
 */
import "server-only";
import { openLines, roundDays, supplierBoard, type SupplierCard } from "../engine/scorecard";
import type { View } from "../ui/params";
import { getPrepared } from "./engine-cache";

export interface SupplierPo {
  poId: string;
  soId: string;
  parts: string[];
  /** Earliest promised date of its open lines. */
  promised: string;
  /** Most days past a promise among its open lines (0 = none due yet). */
  overdueDays: number;
  approved: boolean;
  partlyReceived: boolean;
  ageDays: number;
}

export interface SupplierRow extends SupplierCard {
  /** Median days late the score expects for this supplier's next deliveries (open POs counted). */
  expectedDelay: number;
  pos: SupplierPo[];
}

export interface SuppliersView {
  asOf: string;
  deliveries: number;
  onPromise: number | null;
  onPromiseCount: number;
  dueLines: number;
  laneMedian: { Domestic: number | null; Import: number | null };
  laneDeliveries: { Domestic: number; Import: number };
  rows: SupplierRow[];
}

export async function suppliersFor(view: View): Promise<SuppliersView> {
  const prep = await getPrepared(view.asOf, view.month);
  const { data, s, b } = prep;
  const board = supplierBoard(data, view.asOf);
  const name = (c: string) => s.names.product.get(c) ?? c;
  const byPo = new Map<string, SupplierPo & { vendorId: string }>();
  for (const l of openLines(data, view.asOf)) {
    const cur = byPo.get(l.poId);
    if (cur) {
      if (!cur.parts.includes(name(l.rmCode))) cur.parts.push(name(l.rmCode));
      if (l.promised < cur.promised) cur.promised = l.promised;
      cur.overdueDays = Math.max(cur.overdueDays, l.overdueDays);
      cur.partlyReceived ||= l.received > 0;
    } else
      byPo.set(l.poId, {
        vendorId: l.vendorId,
        poId: l.poId,
        soId: l.soId,
        parts: [name(l.rmCode)],
        promised: l.promised,
        overdueDays: l.overdueDays,
        approved: l.approved,
        partlyReceived: l.received > 0,
        ageDays: l.ageDays,
      });
  }
  const posOf = new Map<string, SupplierPo[]>();
  for (const { vendorId, ...po } of byPo.values()) {
    if (!posOf.has(vendorId)) posOf.set(vendorId, []);
    posOf.get(vendorId)!.push(po);
  }
  // Not approved first, then the most overdue, then the earliest promise.
  const order = (a: SupplierPo, b: SupplierPo) => Number(a.approved) - Number(b.approved) || b.overdueDays - a.overdueDays || a.promised.localeCompare(b.promised);
  const rows = board.suppliers
    .filter((v) => v.deliveries > 0 || v.openLines > 0)
    .map((v) => ({ ...v, expectedDelay: roundDays(b.vendorSummary(v.vendorId).medianDelay), pos: (posOf.get(v.vendorId) ?? []).sort(order) }));
  return {
    asOf: board.asOf,
    deliveries: board.deliveries,
    onPromise: board.onPromise,
    onPromiseCount: board.onPromiseCount,
    dueLines: board.dueLines,
    laneMedian: board.laneMedian,
    laneDeliveries: board.laneDeliveries,
    rows,
  };
}
