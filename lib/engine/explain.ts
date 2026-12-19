/**
 * Plain-English reasons a plan line loses units.
 * Written for a plant head: part names, PO numbers, supplier names, dates. No jargon.
 */
import { UNLIMITED, type Snapshot, type NoPoNeed } from "./asOf";
import type { Behaviour } from "./suppliers";
import type { Reason } from "./types";
import { shortDate } from "./dates";

const plural = (n: number, w: string) => `${n.toLocaleString("en-IN")} ${w}${n === 1 ? "" : "s"}`;

export interface ExplainContext {
  s: Snapshot;
  b: Behaviour;
  /** "order|part" -> qty nobody has ordered yet. */
  noPo: Map<string, number>;
  /** "order|part" pairs that already had at least one PO: their gap is a short order or rejections. */
  everOrdered: Set<string>;
}

export function makeExplainContext(s: Snapshot, b: Behaviour, needs: NoPoNeed[], everOrdered: Set<string>): ExplainContext {
  return { s, b, noPo: new Map(needs.map((n) => [`${n.soId}|${n.rmCode}`, n.qty])), everOrdered };
}

/** "usually 16 days late" / "usually on time" for a supplier. */
export function supplierHabit(ec: ExplainContext, vendorId: string): string {
  const v = ec.b.vendorSummary(vendorId);
  if (v.medianDelay <= 0) return "this supplier is usually on time";
  return `this supplier is usually ${plural(v.medianDelay, "day")} late`;
}

/** One sentence describing where a part stands for an order. */
export function describePartSupply(ec: ExplainContext, soId: string, rmCode: string): string {
  const { s } = ec;
  const name = s.names.product.get(rmCode) ?? rmCode;
  const bits: string[] = [];
  const asOf = s.asOfDay;

  for (const o of s.openPoLines.filter((x) => x.soId === soId && x.rmCode === rmCode).slice(0, 3)) {
    const vendor = s.names.vendor.get(o.vendorId) ?? o.vendorId;
    if (o.approvedDay === null) {
      bits.push(`${o.poId} to ${vendor} is not approved yet (raised ${plural(asOf - o.createdDay, "day")} ago)`);
    } else if (o.firstReceiptDay !== null) {
      bits.push(`${o.poId} from ${vendor}: ${o.receivedQty} of ${o.lineQty} received on ${shortDate(o.firstReceiptDay)}, the other ${o.remainingQty} still to come`);
    } else {
      const overdue = asOf - o.promisedDay;
      const when = overdue > 0 ? `was promised ${shortDate(o.promisedDay)} (${plural(overdue, "day")} overdue)` : `is promised ${shortDate(o.promisedDay)}`;
      bits.push(`${o.poId} from ${vendor} ${when}, ${supplierHabit(ec, o.vendorId)}`);
    }
  }
  const pend = s.pendingQc.filter((r) => r.soId === soId && r.rmCode === rmCode);
  if (pend.length) {
    const qty = pend.reduce((a, r) => a + r.qty, 0);
    bits.push(`${qty} pcs arrived (${pend.map((r) => r.receiptId).join(", ")}) and are waiting for quality check`);
  }
  const missing = ec.noPo.get(`${soId}|${rmCode}`);
  if (missing) {
    const v = s.usualVendor.get(rmCode);
    const lead = v ? ec.b.vendorSummary(v).medianLead : null;
    const gap = ec.everOrdered.has(`${soId}|${rmCode}`)
      ? `${missing} pcs still not on any PO (earlier POs were short or parts were rejected)`
      : `no PO raised yet for ${missing} pcs`;
    bits.push(
      v && lead !== null
        ? `${gap}; if ordered today, ${s.names.vendor.get(v)} usually delivers in about ${plural(lead, "day")}`
        : `${gap}, and no supplier has ever supplied this part`,
    );
  }
  if (!bits.length) {
    const have = s.stock.get(soId)?.get(rmCode) ?? 0;
    const free = s.freeStock.get(rmCode) ?? 0;
    // Free stock (common parts any order can use) counts as supply (D-014): say so, never "0 in stock".
    if (free >= UNLIMITED) bits.push(`a bulk consumable, counted as always in stock`);
    else if (have === 0 && free > 0) bits.push(`covered by free stock (${free.toLocaleString("en-IN")} pcs any order can use), nothing more on order`);
    else bits.push(`${have.toLocaleString("en-IN")} in stock for this order${free > 0 ? `, plus ${free.toLocaleString("en-IN")} free stock` : ""}, nothing more on order`);
  }
  return `${name}: ${bits.join("; ")}.`;
}

/** Reasons for one plan line, most frequent limiting part first. */
export function explainLine(
  ec: ExplainContext,
  line: { soId: string; fgCode: string; buildDay: number; remaining: number; plannedQty: number },
  binding: Map<string, number>,
  runs: number,
): Reason[] {
  const { s } = ec;
  const reasons: Reason[] = [];
  if (line.remaining > 0 && line.buildDay < s.asOfDay) {
    reasons.push({
      rmCode: null,
      share: 1,
      text: `Planned for ${shortDate(line.buildDay)} and not built by ${shortDate(s.asOfDay)}: ${plural(line.remaining, "unit")} are already late.`,
    });
    return reasons;
  }
  const sorted = [...binding.entries()].sort((a, b) => b[1] - a[1]);
  for (const [part, count] of sorted.slice(0, 3)) {
    const share = count / runs;
    if (share < 0.05) break;
    const text =
      part === "BOM"
        ? `${s.names.product.get(line.fgCode) ?? line.fgCode} cannot be built yet: its parts list (BOM) is still waiting for approval by product development.`
        : describePartSupply(ec, line.soId, part);
    reasons.push({ rmCode: part === "BOM" ? null : part, share, text });
  }
  return reasons;
}

