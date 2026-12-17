/**
 * The chase list: what to do first to raise this month's score, and who does it.
 *
 * 1. Candidates come from the base simulation: for every upcoming plan line that loses
 *    units, the parts that most often stopped it. Each (order, part) suggests the action
 *    that fits its state: approve the PO, chase the supplier, clear quality check,
 *    raise a PO, or approve the BOM.
 * 2. Candidates are pre-ranked by "units lost x share of runs the part was to blame",
 *    and the top `maxChaseCandidates` are re-simulated with the problem fixed. Only the
 *    orders the action touches are re-run, with the same random numbers, so the
 *    difference is the effect of the action, not noise.
 * 3. Gain = expected extra units on time this month (and their value).
 *    For "raise PO" the base case already assumes the PO goes out today, so its gain is
 *    what is LOST if it is not raised: base minus a run where it never is.
 * Gains are measured one action at a time; two actions on the same order do not add up
 * exactly (documented).
 */
import type { ChaseAction, ChaseActionKind } from "./types";
import type { Prepared } from "./index";
import { scenario, simulate, type OrderSim, type Scenario } from "./simulate";
import { describePartSupply } from "./explain";
import { fromDay } from "./dates";

interface Candidate {
  kind: ChaseActionKind;
  target: string;
  /** Orders whose simulation changes. */
  sos: Set<string>;
  /** (order, part) pairs it helps, for wording and deadlines. */
  pairs: Set<string>;
  sc: Scenario;
  /** Pre-rank: sum over lines of units lost x share of runs blamed. */
  weight: number;
  neededByDay: number;
  ownerId: string | null;
  partCode: string | null;
}

/** Expected simulated units / value on time this month, per order (built units excluded: equal in both). */
export function expectedByOrder(prep: Prepared, sims: Map<string, OrderSim>): Map<string, { units: number; value: number }> {
  const out = new Map<string, { units: number; value: number }>();
  const byIdx = new Map(prep.s.lines.map((l) => [l.idx, l]));
  for (const [so, sim] of sims) {
    let units = 0;
    let value = 0;
    sim.lineIdx.forEach((idx, k) => {
      const runs = sim.onTime[k];
      let m = 0;
      for (let r = 0; r < runs.length; r++) m += runs[r];
      m /= runs.length;
      units += m;
      const price = byIdx.get(idx)!.unitPrice;
      if (price !== null) value += m * price;
    });
    out.set(so, { units, value });
  }
  return out;
}

const personByRole = (prep: Prepared, role: string) => prep.s.people.find((p) => p.role === role) ?? null;

export function chaseList(prep: Prepared, limit = 25): ChaseAction[] {
  const { s, params } = prep;
  const asOf = s.asOfDay;
  const byIdx = new Map(s.lines.map((l) => [l.idx, l]));
  const candidates = new Map<string, Candidate>();

  const upsert = (key: string, make: () => Omit<Candidate, "weight" | "neededByDay" | "pairs" | "sos">, so: string, pair: string | null, weight: number, neededBy: number, extraSos: string[] = []) => {
    if (!candidates.has(key)) candidates.set(key, { ...make(), weight: 0, neededByDay: neededBy, pairs: new Set(), sos: new Set() });
    const c = candidates.get(key)!;
    c.weight += weight;
    c.neededByDay = Math.min(c.neededByDay, neededBy);
    c.sos.add(so);
    for (const x of extraSos) c.sos.add(x);
    if (pair) c.pairs.add(pair);
  };

  // ----- collect candidates from the base run ---------------------------------------
  for (const [so, sim] of prep.base) {
    sim.lineIdx.forEach((idx, k) => {
      const line = byIdx.get(idx)!;
      if (line.remaining <= 0 || line.buildDay < asOf) return; // built, or already late
      const runs = sim.onTime[k];
      let mean = 0;
      for (let r = 0; r < runs.length; r++) mean += runs[r];
      mean /= runs.length;
      const lost = line.remaining - mean;
      if (lost < 0.5) return;
      for (const [part, count] of sim.binding[k]) {
        const share = count / params.runs;
        if (share < 0.05) continue;
        const w = lost * share;
        if (part === "BOM") {
          const sos = s.lines.filter((l) => l.fgCode === line.fgCode && l.inScoredMonth).map((l) => l.soId);
          upsert(`approve_bom|${line.fgCode}`, () => ({
            kind: "approve_bom", target: line.fgCode, sc: scenario({ unblockFgs: new Set([line.fgCode]) }),
            ownerId: personByRole(prep, "NPD head")?.personId ?? null, partCode: null,
          }), so, null, w, line.buildDay, sos);
          continue;
        }
        const pair = `${so}|${part}`;
        const open = s.openPoLines.filter((o) => o.soId === so && o.rmCode === part);
        for (const o of open) {
          if (o.approvedDay === null) {
            upsert(`approve_po|${o.poId}`, () => ({
              kind: "approve_po", target: o.poId, sc: scenario({ approvePos: new Set([o.poId]) }),
              ownerId: personByRole(prep, "Purchase head")?.personId ?? o.buyerId, partCode: part,
            }), so, pair, w, line.buildDay);
          } else {
            upsert(`chase_supplier|${o.poId}`, () => {
              const forced = new Map<string, { day: number; usable: boolean }>();
              for (const x of s.openPoLines.filter((y) => y.poId === o.poId && y.approvedDay !== null))
                forced.set(x.poLineId, { day: Math.max(x.promisedDay, asOf + params.chasedArrivalDays), usable: false });
              return { kind: "chase_supplier", target: o.poId, sc: scenario({ forcedLine: forced }), ownerId: o.buyerId, partCode: part };
            }, so, pair, w, line.buildDay);
          }
        }
        const pend = s.pendingQc.filter((r) => r.soId === so && r.rmCode === part);
        if (pend.length) {
          upsert(`clear_qc|${pair}`, () => ({
            kind: "clear_qc", target: pend.map((r) => r.receiptId).join(", "),
            sc: scenario({ qcCleared: new Map(pend.map((r) => [r.receiptId, asOf])) }),
            ownerId: personByRole(prep, "IQC inspector")?.personId ?? null, partCode: part,
          }), so, pair, w, line.buildDay);
        }
        if (prep.ec.noPo.has(pair)) {
          upsert(`raise_po|${pair}`, () => ({
            kind: "raise_po", target: pair, sc: scenario({ suppressNoPo: new Set([pair]) }),
            ownerId: s.usualBuyer.get(part) ?? personByRole(prep, "Purchase head")?.personId ?? null, partCode: part,
          }), so, pair, w, line.buildDay);
        }
      }
    });
  }

  // ----- re-simulate the most promising candidates -----------------------------------
  const ranked = [...candidates.values()].sort((a, c) => c.weight - a.weight).slice(0, params.maxChaseCandidates);
  const baseExp = expectedByOrder(prep, prep.base);
  const actions: ChaseAction[] = [];
  for (const c of ranked) {
    const sims = simulate(prep.ctx, c.sc, c.sos);
    const exp = expectedByOrder(prep, sims);
    let du = 0;
    let dv = 0;
    for (const so of c.sos) {
      const before = baseExp.get(so) ?? { units: 0, value: 0 };
      const after = exp.get(so) ?? before;
      du += after.units - before.units;
      dv += after.value - before.value;
    }
    // raise_po: the scenario is "never raised", so the gain of raising it is the loss avoided
    if (c.kind === "raise_po") {
      du = -du;
      dv = -dv;
    }
    if (du < 0.5) continue;
    actions.push(toAction(prep, c, du, dv));
  }
  return actions
    .sort((a, c) => c.gainUnits - a.gainUnits || c.gainValue - a.gainValue)
    .slice(0, limit)
    .map((a, i) => ({ ...a, rank: i + 1 }));
}

function toAction(prep: Prepared, c: Candidate, gainUnits: number, gainValue: number): ChaseAction {
  const { s, b } = prep;
  const owner = c.ownerId ? s.people.find((p) => p.personId === c.ownerId) : undefined;
  const part = c.partCode ? s.names.product.get(c.partCode) ?? c.partCode : "";
  const po = c.kind === "approve_po" || c.kind === "chase_supplier" ? s.poById.get(c.target) : undefined;
  const vendorName = po ? s.names.vendor.get(po.vendorId) ?? po.vendorId : "";
  const pairs = [...c.pairs];
  const orders = [...c.sos].sort();

  let title = "";
  let leadDays = b.qcLagMedian;
  switch (c.kind) {
    case "approve_po":
      title = `Approve ${c.target} (${vendorName}, ${part})`;
      leadDays += Math.max(0, b.vendorSummary(po!.vendorId).medianLead);
      break;
    case "chase_supplier":
      title = `Chase ${vendorName} for ${c.target} (${part})`;
      break;
    case "clear_qc":
      title = `Clear quality check for ${part} (${c.target})`;
      leadDays = 0;
      break;
    case "raise_po": {
      const [so] = c.target.split("|");
      const qty = prep.ec.noPo.get(c.target) ?? 0;
      title = prep.ec.everOrdered.has(c.target)
        ? `Order the missing ${qty} ${part} for ${so}`
        : `Raise a PO for ${qty} ${part} for ${so}`;
      const v = s.usualVendor.get(c.partCode!);
      if (v) leadDays += Math.max(0, b.vendorSummary(v).medianLead);
      break;
    }
    case "approve_bom":
      title = `Approve the BOM for ${s.names.product.get(c.target) ?? c.target}`;
      break;
  }
  const actByDay = c.neededByDay - leadDays;
  const late = actByDay < s.asOfDay;
  const why =
    c.kind === "approve_bom"
      ? `${s.names.product.get(c.target) ?? c.target} cannot be built until its parts list is approved.`
      : pairs.length
        ? pairs.slice(0, 2).map((p) => { const [so, rm] = p.split("|"); return describePartSupply(prep.ec, so, rm); }).join(" ")
        : "";
  return {
    rank: 0,
    kind: c.kind,
    title,
    target: c.target,
    ownerId: owner?.personId ?? null,
    ownerName: owner?.name ?? "Unassigned",
    ownerRole: owner?.role ?? "",
    gainUnits,
    gainValue,
    neededBy: fromDay(c.neededByDay),
    actBy: fromDay(Math.max(actByDay, s.asOfDay)),
    ordersAffected: orders,
    reason: `${why} First needed ${fromDay(c.neededByDay)}${late ? "; already late, act today" : ""}.`,
  };
}
