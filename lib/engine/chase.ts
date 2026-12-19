/**
 * The chase list: what to do first to raise this month's score, and who does it.
 *
 * Candidates: for every upcoming plan line that loses units, the parts that most often
 * stopped it (>= 5% of runs). Each (order, part) suggests the action that fits its state:
 * approve the PO, chase the supplier, clear quality check, order the missing qty, or
 * approve the BOM. Candidates are pre-ranked by "units lost x share of runs blamed", and the
 * top `maxChaseCandidates` are re-simulated with the problem fixed. Only the orders an
 * action touches are re-run, with the same random numbers (D-016), so a difference is the
 * effect of the action, not noise.
 *
 * Two outputs:
 *  - chasePlan (default, D-030): GREEDY. Pick the best action, apply it, re-simulate, pick
 *    the best next action given the first is done, and so on. Each step's gain is measured
 *    after the steps above it, so cumulative = today's score + the sum of gains, exactly.
 *  - chaseList: every action's gain on its own (single-action). Gains overlap and do not add.
 *
 * "Chase supplier" means the supplier ships now: the PO reaches GRN on
 * max(promised, today + the supplier's fast delivery time), then passes QC (D-029).
 * "Raise PO" is special: the score already assumes missing POs go out today (D-013), so its
 * value is what is LOST if it is not raised. Those are listed apart ("protect"), never in
 * the plan's sums.
 */
import type { ChaseAction, ChaseActionKind, ChasePlan, ChasePlanStep } from "./types";
import { scoreOf, type Prepared } from "./index";
import { BASE_SCENARIO, scenario, simulate, type OrderSim, type Scenario } from "./simulate";
import { describePartSupply } from "./explain";
import { fromDay, shortDate } from "./dates";

interface Candidate {
  key: string;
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

type Exp = { units: number; value: number };

/** Expected simulated units / value on time this month, per order (built units excluded: equal in both). */
export function expectedByOrder(prep: Prepared, sims: Map<string, OrderSim>): Map<string, Exp> {
  const out = new Map<string, Exp>();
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

/** Union of two scenarios (later entries win on the same key). */
export function mergeScenarios(a: Scenario, b: Scenario): Scenario {
  return {
    unblockFgs: new Set([...a.unblockFgs, ...b.unblockFgs]),
    approvePos: new Set([...a.approvePos, ...b.approvePos]),
    promisedOverride: new Map([...a.promisedOverride, ...b.promisedOverride]),
    forcedLine: new Map([...a.forcedLine, ...b.forcedLine]),
    qcCleared: new Map([...a.qcCleared, ...b.qcCleared]),
    forcedNoPo: new Map([...a.forcedNoPo, ...b.forcedNoPo]),
    suppressNoPo: new Set([...a.suppressNoPo, ...b.suppressNoPo]),
  };
}

const personByRole = (prep: Prepared, role: string) => prep.s.people.find((p) => p.role === role) ?? null;

/** Day the PO reaches GRN if its supplier ships now (D-029). */
export function chasedArrivalDay(prep: Prepared, vendorId: string, promisedDay: number): number {
  return Math.max(promisedDay, prep.s.asOfDay + prep.b.fastLead(vendorId));
}

/** Candidate actions from a state of the simulation (base, or after some plan steps). */
function collectCandidates(prep: Prepared, sims: Map<string, OrderSim>, skip: ReadonlySet<string>): Candidate[] {
  const { s, params } = prep;
  const asOf = s.asOfDay;
  const byIdx = new Map(s.lines.map((l) => [l.idx, l]));
  const candidates = new Map<string, Candidate>();

  const upsert = (key: string, make: () => Omit<Candidate, "key" | "weight" | "neededByDay" | "pairs" | "sos">, so: string, pair: string | null, weight: number, neededBy: number, extraSos: string[] = []) => {
    if (skip.has(key)) return;
    if (!candidates.has(key)) candidates.set(key, { ...make(), key, weight: 0, neededByDay: neededBy, pairs: new Set(), sos: new Set() });
    const c = candidates.get(key)!;
    c.weight += weight;
    c.neededByDay = Math.min(c.neededByDay, neededBy);
    c.sos.add(so);
    for (const x of extraSos) c.sos.add(x);
    if (pair) c.pairs.add(pair);
  };

  for (const [so, sim] of sims) {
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
        for (const o of s.openPoLines.filter((x) => x.soId === so && x.rmCode === part)) {
          if (o.approvedDay === null) {
            upsert(`approve_po|${o.poId}`, () => ({
              kind: "approve_po", target: o.poId, sc: scenario({ approvePos: new Set([o.poId]) }),
              ownerId: personByRole(prep, "Purchase head")?.personId ?? o.buyerId, partCode: part,
            }), so, pair, w, line.buildDay);
          } else {
            upsert(`chase_supplier|${o.poId}`, () => {
              const forced = new Map<string, { day: number; usable: boolean }>();
              for (const x of s.openPoLines.filter((y) => y.poId === o.poId && y.approvedDay !== null))
                forced.set(x.poLineId, { day: chasedArrivalDay(prep, x.vendorId, x.promisedDay), usable: false });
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
  return [...candidates.values()].sort((a, c) => c.weight - a.weight || a.key.localeCompare(c.key)).slice(0, params.maxChaseCandidates);
}

/** Gain of applying `c` on top of `current` (whose per-order expectations are `curExp`). */
function evaluate(prep: Prepared, c: Candidate, current: Scenario, curExp: Map<string, Exp>) {
  const sims = simulate(prep.ctx, c.kind === "raise_po" ? c.sc : mergeScenarios(current, c.sc), c.sos);
  const exp = expectedByOrder(prep, sims);
  let du = 0;
  let dv = 0;
  for (const so of c.sos) {
    const before = curExp.get(so) ?? { units: 0, value: 0 };
    const after = exp.get(so) ?? before;
    du += after.units - before.units;
    dv += after.value - before.value;
  }
  // raise_po: the scenario is "never raised", so the value of raising it is the loss avoided
  if (c.kind === "raise_po") {
    du = -du;
    dv = -dv;
  }
  return { du, dv, sims };
}

/** Single-action ranking: each action's gain on its own, from today's state. Gains overlap. */
export function chaseList(prep: Prepared, limit = 25): ChaseAction[] {
  const baseExp = expectedByOrder(prep, prep.base);
  const actions: ChaseAction[] = [];
  for (const c of collectCandidates(prep, prep.base, new Set())) {
    const { du, dv } = evaluate(prep, c, BASE_SCENARIO, baseExp);
    if (du < 0.5) continue;
    actions.push(toAction(prep, c, du, dv));
  }
  return actions
    .sort((a, c) => c.gainUnits - a.gainUnits || c.gainValue - a.gainValue || a.target.localeCompare(c.target))
    .slice(0, limit)
    .map((a, i) => ({ ...a, rank: i + 1 }));
}

/**
 * Greedy action plan (D-030). Step k's gain is measured with steps 1..k-1 already done, so
 * cumulative units after step k = today's expected units + gains 1..k, exactly.
 * Orders are simulated independently, so a candidate's gain is re-computed only when an
 * order it touches was changed by the last step.
 */
export function chasePlan(prep: Prepared, steps = prep.params.chasePlanSteps): ChasePlan {
  const t0 = performance.now();
  const { tree } = scoreOf(prep); // index.ts imports this file too; used at call time only
  let current: Scenario = BASE_SCENARIO;
  const curSims = new Map(prep.base);
  const curExp = expectedByOrder(prep, curSims);
  const baseExp = new Map(curExp);
  const version = new Map<string, number>();
  const cache = new Map<string, { stamp: string; du: number; dv: number; sims: Map<string, OrderSim> }>();
  const singles = new Map<string, { du: number; dv: number }>();
  const tried: Candidate[] = [];
  const done = new Set<string>();
  const stampOf = (c: Candidate) => [...c.sos].sort().map((so) => `${so}:${version.get(so) ?? 0}`).join(",");
  let evaluated = 0;

  let units = tree.expectedUnits;
  let value = tree.expectedValue;
  const out: ChasePlanStep[] = [];
  let protect: ChaseAction[] = [];

  for (let step = 1; step <= steps; step++) {
    const cands = collectCandidates(prep, curSims, done);
    if (step === 1) {
      // "raise PO" protects the score; report it apart, with its single-action value
      protect = cands
        .filter((c) => c.kind === "raise_po")
        .map((c) => {
          const { du, dv } = evaluate(prep, c, BASE_SCENARIO, baseExp);
          evaluated++;
          return toAction(prep, c, du, dv);
        })
        .filter((a) => a.gainUnits >= 0.5)
        .sort((a, c) => c.gainUnits - a.gainUnits)
        .map((a, i) => ({ ...a, rank: i + 1 }));
    }
    let best: { c: Candidate; du: number; dv: number; sims: Map<string, OrderSim> } | null = null;
    for (const c of cands) {
      if (c.kind === "raise_po") continue;
      const stamp = stampOf(c);
      let hit = cache.get(c.key);
      if (!hit || hit.stamp !== stamp) {
        const r = evaluate(prep, c, current, curExp);
        evaluated++;
        hit = { stamp, ...r };
        cache.set(c.key, hit);
      }
      if (step === 1) {
        singles.set(c.key, { du: hit.du, dv: hit.dv });
        tried.push(c);
      }
      if (!best || hit.du > best.du + 1e-9 || (Math.abs(hit.du - best.du) <= 1e-9 && c.key < best.c.key)) best = { c, du: hit.du, dv: hit.dv, sims: hit.sims };
    }
    if (!best || best.du < 0.5) break;

    // apply the step
    current = mergeScenarios(current, best.c.sc);
    done.add(best.c.key);
    const newExp = expectedByOrder(prep, best.sims);
    let du = 0;
    let dv = 0;
    for (const so of best.c.sos) {
      const before = curExp.get(so)!;
      const after = newExp.get(so) ?? before;
      du += after.units - before.units;
      dv += after.value - before.value;
      curSims.set(so, best.sims.get(so)!);
      curExp.set(so, after);
      version.set(so, (version.get(so) ?? 0) + 1);
    }
    units += du;
    value += dv;
    let single = singles.get(best.c.key);
    if (!single) {
      const r = evaluate(prep, best.c, BASE_SCENARIO, baseExp);
      evaluated++;
      single = { du: r.du, dv: r.dv };
    }
    out.push({
      ...toAction(prep, best.c, du, dv),
      rank: step,
      singleGainUnits: single.du,
      singleGainValue: single.dv,
      cumulativeUnits: units,
      cumulativeValue: value,
      cumulativeScore: tree.plannedUnits ? units / tree.plannedUnits : 0,
      cumulativeValueScore: tree.plannedValue ? value / tree.plannedValue : null,
    });
  }

  return {
    asOf: prep.s.asOf,
    month: prep.s.month,
    plannedUnits: tree.plannedUnits,
    plannedValue: tree.plannedValue,
    start: { units: tree.expectedUnits, value: tree.expectedValue, score: tree.score, valueScore: tree.valueScore },
    steps: out,
    protect,
    alternatives: tried
      .filter((c) => !done.has(c.key))
      .map((c) => toAction(prep, c, singles.get(c.key)!.du, singles.get(c.key)!.dv))
      .sort((a, c) => c.gainUnits - a.gainUnits || a.target.localeCompare(c.target)),
    candidatesEvaluated: evaluated,
    timingMs: performance.now() - t0,
  };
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
  let extra = "";
  let readyByDay: number | null = null;
  switch (c.kind) {
    case "approve_po":
      title = `Approve ${c.target} (${vendorName}, ${part})`;
      leadDays += Math.max(0, b.vendorSummary(po!.vendorId).medianLead);
      break;
    case "chase_supplier": {
      const fast = b.fastLead(po!.vendorId);
      const first = Math.min(...[...c.sc.forcedLine.values()].map((f) => f.day));
      title = `Chase ${vendorName} for ${c.target} (${part})`;
      extra = ` If ${vendorName} ships now, it can be at the gate by about ${shortDate(first)} (its fastest deliveries take ${fast} day${fast === 1 ? "" : "s"} from order).`;
      leadDays += fast;
      readyByDay = first + b.qcLagMedian;
      break;
    }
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
    reason: `${why}${extra} First needed ${shortDate(c.neededByDay)}${late ? "; already late, act today" : ""}.`,
    actLate: late,
    partName: part || null,
    vendorName: vendorName || null,
    poId: po ? c.target : null,
    rmCode: c.partCode ?? null,
    readyBy: fromDay(readyByDay ?? s.asOfDay + leadDays),
  };
}
