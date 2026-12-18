/**
 * Server-only loaders for the pages. They call the same cached engine functions as the
 * API routes, so a page and /api/score show the same numbers. Errors become one plain
 * sentence (see lib/ui/copy.ts ERRORS); the detail goes to the server log only.
 */
import "server-only";
import { scoreOf } from "@/lib/engine";
import type { ChasePlan, ScoreResult } from "@/lib/engine/types";
import { ERRORS } from "@/lib/ui/copy";
import { monthName } from "@/lib/ui/format";
import { buildOverview, type OverviewData } from "@/lib/ui/overview";
import type { View } from "@/lib/ui/params";
import { needsAttention, type AttentionItem } from "@/lib/ui/attention";
import { totals } from "@/lib/inbox/model";
import { AS_OF_MAX } from "@/lib/ui/params";
import { getChasePlan, getPrepared, hasPlan } from "./engine-cache";
import { getInbox } from "./inbox";

export type Loaded<T> = { ok: true; data: T } | { ok: false; message: string };

function failure(err: unknown): { ok: false; message: string } {
  console.error(err);
  const msg = err instanceof Error ? err.message : String(err);
  return { ok: false, message: /DATABASE_URL|ECONNREFUSED|connect|relation .* does not exist|pglite/i.test(msg) ? ERRORS.dbDown : ERRORS.generic };
}

export async function load<T>(view: View, f: () => Promise<T>): Promise<Loaded<T>> {
  try {
    if (!(await hasPlan(view.month))) return { ok: false, message: ERRORS.noPlan(monthName(view.month, true)) };
    return { ok: true, data: await f() };
  } catch (err) {
    return failure(err);
  }
}

export async function loadAny<T>(f: () => Promise<T>): Promise<Loaded<T>> {
  try {
    return { ok: true, data: await f() };
  } catch (err) {
    return failure(err);
  }
}

export async function scoreFor(view: View): Promise<ScoreResult> {
  return scoreOf(await getPrepared(view.asOf, view.month));
}

export async function overviewFor(view: View): Promise<{ overview: OverviewData; plan: ChasePlan }> {
  const [score, plan] = await Promise.all([scoreFor(view), getChasePlan(view.asOf, view.month)]);
  return { overview: buildOverview(score), plan };
}

/**
 * "Needs attention" for the Overview (UI v3, D-068): the inputs as known on the as-of date,
 * decided by the pure rules in lib/ui/attention.ts. The inbox is today's export, so it only
 * counts when the as-of date is the data's today; if it cannot be read the item is left out.
 */
export async function attentionFor(view: View, plan: ChasePlan | null): Promise<AttentionItem[]> {
  const prep = await getPrepared(view.asOf, view.month);
  const { s } = prep;
  const scored = new Set(s.lines.filter((l) => l.buildDate.startsWith(view.month)).map((l) => l.soId));
  const age = new Map<string, { poId: string; soId: string; ageDays: number }>();
  for (const o of s.openPoLines)
    if (o.approvedDay === null && scored.has(o.soId) && !age.has(o.poId)) age.set(o.poId, { poId: o.poId, soId: o.soId, ageDays: s.asOfDay - o.createdDay });
  const cancelled = new Map<string, number>();
  for (const l of s.cancelledLines) cancelled.set(l.soId, (cancelled.get(l.soId) ?? 0) + l.plannedQty);
  const isToday = view.asOf === AS_OF_MAX;
  const critical = isToday ? await getInbox().then((rows) => totals(rows).critical).catch(() => 0) : 0;
  return needsAttention({
    asOf: view.asOf,
    isToday,
    plan,
    unapprovedPos: [...age.values()],
    criticalProblems: critical,
    cancelled: [...cancelled].map(([soId, units]) => ({ soId, units })).sort((a, b) => b.units - a.units),
  });
}

// ---------------------------------------------------------------------------------
// What-if: the things a change can be made to, as known on the date
// ---------------------------------------------------------------------------------

export interface WhatIfOptions {
  asOf: string;
  month: string;
  score: number;
  expectedUnits: number;
  plannedUnits: number;
  pos: { poId: string; vendor: string; approved: boolean; promised: string; soId: string; parts: { rmCode: string; name: string }[] }[];
  parts: { rmCode: string; name: string; orders: string[] }[];
  designs: { fgCode: string; name: string }[];
  receipts: { receiptId: string; label: string }[];
  orders: { soId: string; customer: string }[];
}

export async function whatIfOptions(view: View): Promise<WhatIfOptions> {
  const prep = await getPrepared(view.asOf, view.month);
  const r = scoreOf(prep);
  const { s } = prep;
  const name = (c: string) => s.names.product.get(c) ?? c;
  const byPo = new Map<string, WhatIfOptions["pos"][number]>();
  for (const o of s.openPoLines) {
    const cur = byPo.get(o.poId);
    const promised = new Date(o.promisedDay * 86_400_000).toISOString().slice(0, 10);
    if (cur) {
      if (!cur.parts.some((p) => p.rmCode === o.rmCode)) cur.parts.push({ rmCode: o.rmCode, name: name(o.rmCode) });
      if (promised < cur.promised) cur.promised = promised;
    } else
      byPo.set(o.poId, { poId: o.poId, vendor: s.names.vendor.get(o.vendorId) ?? o.vendorId, approved: o.approvedDay !== null, promised, soId: o.soId, parts: [{ rmCode: o.rmCode, name: name(o.rmCode) }] });
  }
  const scored = new Set(r.lines.map((l) => l.soId));
  const parts = new Map<string, Set<string>>();
  for (const l of r.lines)
    for (const p of s.bomByFg.get(l.fgCode) ?? []) {
      if (!parts.has(p.rmCode)) parts.set(p.rmCode, new Set());
      parts.get(p.rmCode)!.add(l.soId);
    }
  const customer = new Map(r.byCustomer.map((c) => [c.id, c.label]));
  return {
    asOf: r.asOf,
    month: r.month,
    score: r.tree.score,
    expectedUnits: r.tree.expectedUnits,
    plannedUnits: r.tree.plannedUnits,
    pos: [...byPo.values()].filter((p) => scored.has(p.soId)).sort((a, b) => a.poId.localeCompare(b.poId)),
    parts: [...parts].map(([rmCode, sos]) => ({ rmCode, name: name(rmCode), orders: [...sos].sort() })).sort((a, b) => a.name.localeCompare(b.name)),
    designs: [...s.pendingBomFgs].filter((fg) => r.lines.some((l) => l.fgCode === fg)).map((fg) => ({ fgCode: fg, name: name(fg) })),
    receipts: s.pendingQc.filter((q) => scored.has(q.soId)).map((q) => ({ receiptId: q.receiptId, label: `${q.receiptId}: ${q.qty} ${name(q.rmCode).toLowerCase()} for ${q.soId}` })),
    orders: [...new Map(r.lines.map((l) => [l.soId, customer.get(l.customerId) ?? l.customerId]))].map(([soId, c]) => ({ soId, customer: c })).sort((a, b) => a.soId.localeCompare(b.soId)),
  };
}
