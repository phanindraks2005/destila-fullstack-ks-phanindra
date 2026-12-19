/**
 * Server-only: the Ctrl K search index for one (asOf, month) view (UI v3 part 2, D-073).
 * Suppliers, purchase orders, orders, parts and customers as known on the as-of date, each with
 * one fact and the link it opens. Built once per view from the cached score and action plan,
 * then ranked per query by the pure lib/ui/search.ts.
 */
import "server-only";
import { roundDays, openLines, supplierBoard } from "../engine/scorecard";
import { toDay } from "../engine/dates";
import { scoreOf } from "../engine";
import type { ChaseAction } from "../engine/types";
import { buildOverview } from "../ui/overview";
import { day, plural, units } from "../ui/format";
import type { SearchEntry } from "../ui/search";
import { getChasePlan, getPrepared } from "./engine-cache";
import { processStore } from "./store";

const MAX_CACHED = 4;
const cache = processStore("search", () => new Map<string, Promise<SearchEntry[]>>());

export function getSearchIndex(asOf: string, month: string): Promise<SearchEntry[]> {
  const key = `${asOf}|${month}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = build(asOf, month);
    hit.catch(() => cache.delete(key));
    cache.set(key, hit);
    while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
  }
  return hit;
}

/** "usually 12 days late" from a supplier's median first-delivery delay. */
function habit(median: number | null): string {
  if (median === null) return "no deliveries yet";
  const d = roundDays(median);
  return d > 0 ? `usually ${plural(d, "day")} late` : "usually on time";
}

async function build(asOf: string, month: string): Promise<SearchEntry[]> {
  const [prep, plan] = await Promise.all([getPrepared(asOf, month), getChasePlan(asOf, month)]);
  const { data, s } = prep;
  const o = buildOverview(scoreOf(prep));
  const name = (c: string) => s.names.product.get(c) ?? c;
  const out: SearchEntry[] = [];

  // Suppliers: their delivery record as known on the date.
  const board = supplierBoard(data, asOf);
  for (const v of board.suppliers) {
    if (!v.deliveries && !v.openLines) continue;
    out.push({
      kind: "supplier",
      key: v.name,
      text: [v.lane, v.overdueLines ? `${plural(v.overdueLines, "PO line")} overdue` : v.openLines ? "nothing overdue" : "no open POs", habit(v.medianDelay)].join(" · "),
      fact: "scorecard",
      tone: "muted",
      path: "/suppliers",
      params: { vendor: v.vendorId },
      terms: `${v.name.toLowerCase()} ${v.lane.toLowerCase()} supplier`,
      weight: v.overdueLines,
      vendorId: v.vendorId,
    });
  }

  // Purchase orders: what each one would add if acted on today (the action plan's own numbers).
  const gain = new Map<string, { units: number; kind: ChaseAction["kind"] }>();
  const actedPart = new Map<string, string>();
  const note = (a: ChaseAction, u: number) => {
    if (!a.poId) return;
    if (a.rmCode && !actedPart.has(a.poId)) actedPart.set(a.poId, a.rmCode);
    const cur = gain.get(a.poId);
    if (!cur || u > cur.units) gain.set(a.poId, { units: u, kind: a.kind });
  };
  for (const st of plan.steps) note(st, st.singleGainUnits);
  for (const a of plan.alternatives) note(a, a.gainUnits);
  const open = openLines(data, asOf);
  const openByPo = new Map<string, typeof open>();
  for (const l of open) {
    if (!openByPo.has(l.poId)) openByPo.set(l.poId, []);
    openByPo.get(l.poId)!.push(l);
  }
  const day0 = toDay(asOf);
  const linesByPo = new Map<string, string[]>();
  for (const l of data.purchaseOrderLines) {
    if (!linesByPo.has(l.poId)) linesByPo.set(l.poId, []);
    if (!linesByPo.get(l.poId)!.includes(l.rmCode)) linesByPo.get(l.poId)!.push(l.rmCode);
  }
  for (const po of data.purchaseOrders) {
    if (toDay(po.createdAt) >= day0) continue;
    const vendor = s.names.vendor.get(po.vendorId) ?? po.vendorId;
    const g = gain.get(po.poId);
    const acted = actedPart.get(po.poId);
    const parts = (linesByPo.get(po.poId) ?? []).sort((a, b) => Number(b === acted) - Number(a === acted)).map(name);
    const ol = openByPo.get(po.poId) ?? [];
    const approved = !!po.approvedAt && toDay(po.approvedAt) < day0;
    const overdue = Math.max(0, ...ol.filter((l) => l.received === 0).map((l) => l.overdueDays));
    const partly = ol.some((l) => l.received > 0);
    let status: string;
    if (!ol.length) status = "all received";
    else if (!approved) status = `not approved, ${plural(day0 - toDay(po.createdAt), "day")}`;
    else if (overdue > 0) status = `${plural(overdue, "day")} overdue`;
    else if (partly) status = "partly received";
    else status = `due ${day(ol.map((l) => l.promised).sort()[0])}`;
    const gainUnits = g && ol.length ? Math.round(g.units) : 0;
    const [fact, tone]: [string, SearchEntry["tone"]] = !ol.length
      ? ["received", "muted"]
      : !approved
        ? ["approve", "urgent"]
        : gainUnits > 0
          ? [`+${units(gainUnits)} if shipped`, "good"]
          : overdue > 0
            ? ["late", "urgent"]
            : ["open", "muted"];
    out.push({
      kind: "po",
      key: po.poId,
      text: `${parts[0] ?? "No lines"}${parts.length > 1 ? ` and ${plural(parts.length - 1, "more part")}` : ""} · ${status}`,
      fact,
      tone,
      path: "/",
      params: { po: po.poId, order: po.soId },
      terms: [po.poId, vendor, po.soId, ...parts].join(" ").toLowerCase(),
      // Open ones first; among them the biggest gain, then not approved, then the most overdue.
      weight: ol.length ? 1e6 + gainUnits * 1000 + (approved ? 0 : 500) + overdue : 0,
      vendorIds: [po.vendorId],
    });
  }

  // Orders in this month's plan: units at risk, and the suppliers they wait on.
  const vendorsBySo = new Map<string, Set<string>>();
  const waitOn = (soId: string, v: string | undefined) => {
    if (!v) return;
    if (!vendorsBySo.has(soId)) vendorsBySo.set(soId, new Set());
    vendorsBySo.get(soId)!.add(v);
  };
  for (const l of open) waitOn(l.soId, l.vendorId);
  // A part with no PO for the order yet still waits on its usual supplier.
  for (const l of o.lines) if (l.atRisk > 0) for (const r of l.reasons) if (r.rmCode) waitOn(l.soId, s.usualVendor.get(r.rmCode));
  const bySo = new Map<string, { customer: string; atRisk: number; lost: number; planned: number; products: Set<string> }>();
  for (const l of o.lines) {
    const c = bySo.get(l.soId) ?? { customer: l.customer, atRisk: 0, lost: 0, planned: 0, products: new Set<string>() };
    c.atRisk += l.atRisk;
    c.lost += l.lost;
    c.planned += l.planned;
    c.products.add(l.product);
    bySo.set(l.soId, c);
  }
  for (const [soId, c] of bySo) {
    const risk = Math.round(c.atRisk);
    const lost = Math.round(c.lost);
    out.push({
      kind: "order",
      key: soId,
      text: `${c.customer} · ${risk > 0 ? `${units(risk)} units at risk` : lost > 0 ? `${units(lost)} units lost` : "on track"}`,
      fact: "drill in",
      tone: "muted",
      path: "/",
      params: { order: soId },
      terms: [soId, c.customer, ...c.products].join(" ").toLowerCase(),
      weight: risk,
      vendorIds: [...(vendorsBySo.get(soId) ?? [])],
    });
  }

  // Parts this month's plan needs: the units each one holds back, and where it costs most.
  const why = new Map(o.why.filter((w) => w.key.startsWith("part:")).map((w) => [w.key.slice(5), w]));
  const needed = new Set<string>();
  for (const l of s.lines) if (l.inScoredMonth) for (const p of s.bomByFg.get(l.fgCode) ?? []) needed.add(p.rmCode);
  for (const rm of needed) {
    const w = why.get(rm);
    const held = w ? Math.round(w.units) : 0;
    out.push({
      kind: "part",
      key: name(rm),
      text: held > 0 ? `${rm} · holds back ${units(held)} units on ${plural(w!.orders, "order")}` : `${rm} · not holding anything back`,
      fact: held > 0 ? "drill in" : "what-if",
      tone: "muted",
      path: held > 0 ? "/" : "/what-if",
      params: held > 0 ? { ...(w!.target.line ? { line: w!.target.line, part: rm } : { day: w!.target.day ?? "" }) } : { kind: "part", part: rm },
      terms: `${rm.toLowerCase()} ${name(rm).toLowerCase()} part`,
      weight: held,
    });
  }

  // Customers: their orders this month, and the problems inbox filtered to them.
  const byCustomer = new Map<string, { orders: Set<string>; atRisk: number }>();
  for (const [soId, c] of bySo) {
    const x = byCustomer.get(c.customer) ?? { orders: new Set<string>(), atRisk: 0 };
    x.orders.add(soId);
    x.atRisk += c.atRisk;
    byCustomer.set(c.customer, x);
  }
  for (const [customer, c] of byCustomer)
    out.push({
      kind: "customer",
      key: customer,
      text: `${plural(c.orders.size, "order")} this month · ${units(Math.round(c.atRisk))} units at risk`,
      fact: "problems",
      tone: "muted",
      path: "/inbox",
      params: { customer },
      terms: `${customer.toLowerCase()} customer`,
      weight: c.atRisk,
    });

  return out;
}
