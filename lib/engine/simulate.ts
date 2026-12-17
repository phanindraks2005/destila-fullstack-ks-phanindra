/**
 * Monte Carlo simulation of the rest of the month.
 *
 * One run = one possible future:
 *   1. Every open supply item gets ONE sampled arrival:
 *      - approved open PO line: delay vs promise from its supplier's history, conditioned
 *        on not having arrived by the as-of date (survival / "PO age");
 *      - unapproved PO: first a sampled approval wait (conditioned on its age so far);
 *        the supplier's clock starts late by the extra wait;
 *      - lines on the same PO share a common shock (Gaussian copula, learned rho);
 *      - split deliveries: a share arrives first, the rest after a sampled gap; a line
 *        already partly received only waits for its balance;
 *      - each delivery then waits for quality check and loses a sampled rejected share;
 *      - receipts already in the building but not checked: only the QC wait remains;
 *      - parts with no PO at all: a PO raised today + the supplier's usual lead time.
 *   2. Supply is allocated to plan lines in build-date order, per order:
 *      stock reserved for the order, then free stock, then the order's POs as they
 *      arrive. (Every PO in the data is tagged to an order, so there is no untagged pool.)
 *   3. A line builds min over its BOM parts of floor(usable by build date / qty per unit).
 *
 * Orders are simulated independently (they share nothing but free stock, which is
 * 20,000+ units of consumables and almost never binding: see D-014), which lets the chase list re-run only
 * the order an action touches.
 */
import type { EngineParams } from "./types";
import type { Behaviour } from "./suppliers";
import type { Execution } from "./execution";
import { computeNoPoNeeds, type NoPoNeed, type OpenPoLine, type PendingQcReceipt, type PlanLineState, type Snapshot } from "./asOf";
import { sampleAtLeast } from "./dist";
import { correlatedUniform, hash32, normal, streamFor } from "./rng";

/** Changes to the world, used by the chase list and what-if. Empty = the base case. */
export interface Scenario {
  /** Products whose BOM is approved today. */
  unblockFgs: ReadonlySet<string>;
  /** POs approved today. */
  approvePos: ReadonlySet<string>;
  /** New promised day per PO (what-if "promise moves"). */
  promisedOverride: ReadonlyMap<string, number>;
  /** Forced arrival day per PO line. `usable` = arrives already checked (what-if), else QC applies (chase). */
  forcedLine: ReadonlyMap<string, { day: number; usable: boolean }>;
  /** Receipts cleared by QC on this day. */
  qcCleared: ReadonlyMap<string, number>;
  /** "order|part" with no PO: forced usable day (what-if "part arrives"). */
  forcedNoPo: ReadonlyMap<string, number>;
  /** "order|part" with no PO that will NOT be raised (counterfactual for "raise PO"). */
  suppressNoPo: ReadonlySet<string>;
}

export const BASE_SCENARIO: Scenario = {
  unblockFgs: new Set(),
  approvePos: new Set(),
  promisedOverride: new Map(),
  forcedLine: new Map(),
  qcCleared: new Map(),
  forcedNoPo: new Map(),
  suppressNoPo: new Set(),
};

export function scenario(partial: Partial<Scenario>): Scenario {
  return { ...BASE_SCENARIO, ...partial };
}

/** Result for one order: per scored line, units per run. */
export interface OrderSim {
  soId: string;
  /** Indexes (into snapshot.lines) of this order's lines in the scored month. */
  lineIdx: number[];
  /** Simulated extra units on time, per scored line, per run (execution factor applied). */
  onTime: Float64Array[];
  /** Simulated extra units by month end (on time or late), per scored line, per run. */
  byMonthEnd: Float64Array[];
  /** Per scored line: part code (or "BOM") -> number of runs it was the limiting one. */
  binding: Map<string, number>[];
}

/** Pre-grouped inputs, built once per snapshot. */
export interface SimContext {
  s: Snapshot;
  b: Behaviour;
  p: EngineParams;
  /** Build lag and on-time rate (learned from past builds or priors). */
  exec: Execution;
  soIds: string[];
  linesBySo: Map<string, PlanLineState[]>;
  openBySo: Map<string, OpenPoLine[]>;
  pendingBySo: Map<string, PendingQcReceipt[]>;
}

const BOM_BLOCK = "BOM";
// Salts give every purpose of an item its own random stream (common random numbers).
const SALT = { approval: 0x1a2b3c, delay: 0x2b3c4d, split: 0x3c4d5e, qc: 0x4d5e6f, reject: 0x5e6f70, nopo: 0x6f7081, lag: 0x708192, slip: 0x8192a3 };

export function makeContext(s: Snapshot, b: Behaviour, p: EngineParams, exec: Execution): SimContext {
  const group = <T extends { soId: string }>(xs: T[]) => {
    const m = new Map<string, T[]>();
    for (const x of xs) {
      if (!m.has(x.soId)) m.set(x.soId, []);
      m.get(x.soId)!.push(x);
    }
    return m;
  };
  const linesBySo = group(s.lines);
  return {
    s,
    b,
    p,
    exec,
    soIds: [...linesBySo.keys()].sort(),
    linesBySo,
    openBySo: group(s.openPoLines),
    pendingBySo: group(s.pendingQc),
  };
}

/** Simulate every order (or only `only`). */
export function simulate(ctx: SimContext, sc: Scenario, only?: Iterable<string>): Map<string, OrderSim> {
  const needs = computeNoPoNeeds(ctx.s, sc.unblockFgs);
  const needsBySo = new Map<string, NoPoNeed[]>();
  for (const n of needs) {
    if (!needsBySo.has(n.soId)) needsBySo.set(n.soId, []);
    needsBySo.get(n.soId)!.push(n);
  }
  const out = new Map<string, OrderSim>();
  for (const so of only ?? ctx.soIds) {
    if (!ctx.linesBySo.has(so)) continue;
    out.set(so, simulateOrder(ctx, sc, so, needsBySo.get(so) ?? []));
  }
  return out;
}

interface Delivery {
  day: number;
  qty: number;
}

export function simulateOrder(ctx: SimContext, sc: Scenario, soId: string, needs: NoPoNeed[]): OrderSim {
  const { s, b, p } = ctx;
  const asOf = s.asOfDay;
  const lines = ctx.linesBySo.get(soId) ?? [];
  const open = ctx.openBySo.get(soId) ?? [];
  const pending = ctx.pendingBySo.get(soId) ?? [];
  const scoredPos = lines.map((l, i) => (l.inScoredMonth ? i : -1)).filter((i) => i >= 0);
  /** line index within this order -> position among scored lines (-1 = not scored). */
  const posOf = new Int32Array(lines.length).fill(-1);
  scoredPos.forEach((li, k) => (posOf[li] = k));
  const R = p.runs;
  const onTime = scoredPos.map(() => new Float64Array(R));
  const byMonthEnd = scoredPos.map(() => new Float64Array(R));
  const binding = scoredPos.map(() => new Map<string, number>());
  const monthOver = asOf > s.monthEndDay;
  const lagValues = ctx.exec.lagValues;
  const rate = ctx.exec.onTimeRate;
  const scale = p.slipMode === "scale";
  const lagOf = new Int32Array(lines.length);
  const slips = new Uint8Array(lines.length);

  const h = (id: string) => hash32(id);
  const lineH = lines.map((l) => h(l.planLineId));
  const openH = open.map((o) => ({ line: h(o.poLineId), po: h(o.poId) }));
  const pendH = pending.map((r) => h(r.receiptId));
  const needH = needs.map((n) => h(`${n.soId}|${n.rmCode}`));
  const reserved = s.stock.get(soId) ?? new Map<string, number>();

  for (let run = 0; run < R; run++) {
    // Execution for this future: each line's build lag, and whether it slips past its date.
    for (let li = 0; li < lines.length; li++) {
      lagOf[li] = lagValues.length === 1 ? lagValues[0] : lagValues[Math.floor(streamFor(p.seed, run, lineH[li] ^ SALT.lag)() * lagValues.length)];
      slips[li] = !scale && rate < 1 && streamFor(p.seed, run, lineH[li] ^ SALT.slip)() >= rate ? 1 : 0;
    }
    const arrivals = new Map<string, Delivery[]>();
    const add = (rm: string, day: number, qty: number) => {
      if (qty <= 0) return;
      if (!arrivals.has(rm)) arrivals.set(rm, []);
      arrivals.get(rm)!.push({ day, qty });
    };
    /** QC wait + rejection for a delivery arriving on `day`. */
    const afterQc = (rm: string, vendorId: string | null, day: number, qty: number, itemHash: number, k: number) => {
      const rq = streamFor(p.seed, run, itemHash ^ SALT.qc ^ k);
      const lag = sampleAtLeast(b.qcLag, rq(), 0);
      add(rm, day + lag, Math.floor(qty * (1 - pickReject(b, vendorId, streamFor(p.seed, run, itemHash ^ SALT.reject ^ k)))));
    };

    // ----- open PO lines ---------------------------------------------------------------
    for (let i = 0; i < open.length; i++) {
      const o = open[i];
      const forced = sc.forcedLine.get(o.poLineId);
      if (forced) {
        if (forced.usable) add(o.rmCode, forced.day, o.remainingQty);
        else afterQc(o.rmCode, o.vendorId, forced.day, o.remainingQty, openH[i].line, 0);
        continue;
      }
      // Approval: known, approved today (scenario), or sampled given how long it has waited.
      let shift = 0;
      if (o.approvedDay === null) {
        const waited = asOf - o.createdDay;
        const lag = sc.approvePos.has(o.poId)
          ? waited
          : sampleAtLeast(b.approval(o.buyerId), streamFor(p.seed, run, openH[i].line ^ SALT.approval)(), waited);
        shift = Math.max(0, lag - b.approvalMedian(o.buyerId));
      }
      const promised = (sc.promisedOverride.get(o.poId) ?? o.promisedDay) + shift;

      if (o.firstReceiptDay === null) {
        const rd = streamFor(p.seed, run, openH[i].line ^ SALT.delay);
        const poZ = normal(streamFor(p.seed, run, openH[i].po ^ SALT.delay));
        const u = correlatedUniform(poZ, normal(rd), b.rho);
        const first = promised + sampleAtLeast(b.delay(o.vendorId), u, asOf - promised);
        const rs = streamFor(p.seed, run, openH[i].line ^ SALT.split);
        const isSplit = rs() < b.splitProb;
        const frac = b.splitFracs[Math.floor(rs() * b.splitFracs.length)];
        const gap = sampleAtLeast(b.splitGap, rs(), 1);
        if (isSplit && o.remainingQty > 1) {
          const q1 = Math.min(o.remainingQty - 1, Math.max(1, Math.round(frac * o.lineQty)));
          afterQc(o.rmCode, o.vendorId, first, q1, openH[i].line, 1);
          afterQc(o.rmCode, o.vendorId, first + gap, o.remainingQty - q1, openH[i].line, 2);
        } else {
          afterQc(o.rmCode, o.vendorId, first, o.remainingQty, openH[i].line, 1);
        }
      } else {
        // Partly received: only the balance is still coming.
        const rs = streamFor(p.seed, run, openH[i].line ^ SALT.split);
        rs();
        rs();
        const gap = sampleAtLeast(b.splitGap, rs(), asOf - o.firstReceiptDay);
        afterQc(o.rmCode, o.vendorId, o.firstReceiptDay + gap, o.remainingQty, openH[i].line, 2);
      }
    }

    // ----- receipts waiting for quality check -----------------------------------------
    for (let i = 0; i < pending.length; i++) {
      const r = pending[i];
      const cleared = sc.qcCleared.get(r.receiptId);
      const lag = cleared !== undefined ? cleared - r.grnDay : sampleAtLeast(b.qcLag, streamFor(p.seed, run, pendH[i] ^ SALT.qc)(), asOf - r.grnDay);
      add(r.rmCode, r.grnDay + lag, Math.floor(r.qty * (1 - pickReject(b, r.vendorId, streamFor(p.seed, run, pendH[i] ^ SALT.reject)))));
    }

    // ----- parts with no PO -------------------------------------------------------------
    for (let i = 0; i < needs.length; i++) {
      const n = needs[i];
      const k = `${n.soId}|${n.rmCode}`;
      const forced = sc.forcedNoPo.get(k);
      if (forced !== undefined) {
        add(n.rmCode, forced, n.qty);
        continue;
      }
      if (!p.assumeMissingPoRaisedToday || sc.suppressNoPo.has(k)) continue;
      const vendor = s.usualVendor.get(n.rmCode) ?? null;
      const lead = sampleAtLeast(b.lead(vendor), streamFor(p.seed, run, needH[i] ^ SALT.nopo)(), 1);
      afterQc(n.rmCode, vendor, asOf + lead, n.qty, needH[i], 3);
    }

    for (const list of arrivals.values()) list.sort((a, c) => a.day - c.day);

    // ----- allocate: pass 1 = on time (by each line's build date) ----------------------
    // Parts must be usable `lag` days before the build date; past-due lines take what is here now.
    allocate(lines, s, sc, reserved, arrivals, (l, li) => (l.buildDay >= asOf ? l.buildDay - lagOf[li] : asOf), (li, units, short) => {
      const k = posOf[li];
      if (k < 0) return;
      const l = lines[li];
      if (l.buildDay >= asOf) onTime[k][run] = scale ? units * rate : slips[li] ? 0 : units;
      if (short && l.buildDay >= asOf) binding[k].set(short, (binding[k].get(short) ?? 0) + 1);
    });
    // ----- pass 2 = by month end (for the back-test comparison) ------------------------
    if (!monthOver) {
      allocate(lines, s, sc, reserved, arrivals, (_l, li) => s.monthEndDay - lagOf[li], (li, units) => {
        const k = posOf[li];
        if (k >= 0) byMonthEnd[k][run] = units;
      });
    }
  }

  return { soId, lineIdx: scoredPos.map((i) => lines[i].idx), onTime, byMonthEnd, binding };
}

/**
 * Greedy allocation in build-date order. `cutoff(line)` = last day parts may arrive
 * for that line. `emit(lineIndex, unitsBuilt, limitingPart | null)` reports each line.
 * Exported for tests.
 */
export function allocate(
  lines: PlanLineState[],
  s: Snapshot,
  sc: Scenario,
  reserved: ReadonlyMap<string, number>,
  arrivals: ReadonlyMap<string, Delivery[]>,
  cutoff: (l: PlanLineState, lineIndex: number) => number,
  emit: (lineIndex: number, units: number, limitingPart: string | null) => void,
): void {
  const avail = new Map(reserved);
  const free = new Map<string, number>();
  const ptr = new Map<string, number>();
  for (let li = 0; li < lines.length; li++) {
    const l = lines[li];
    if (l.remaining <= 0) {
      emit(li, 0, null);
      continue;
    }
    if (s.pendingBomFgs.has(l.fgCode) && !sc.unblockFgs.has(l.fgCode)) {
      emit(li, 0, BOM_BLOCK);
      continue;
    }
    const parts = s.bomByFg.get(l.fgCode) ?? [];
    const until = cutoff(l, li);
    let canBuild = Infinity;
    let limiting: string | null = null;
    for (const part of parts) {
      // bring in deliveries that are usable by the cutoff
      const list = arrivals.get(part.rmCode);
      if (list) {
        let i = ptr.get(part.rmCode) ?? 0;
        let a = avail.get(part.rmCode) ?? 0;
        while (i < list.length && list[i].day <= until) a += list[i++].qty;
        ptr.set(part.rmCode, i);
        avail.set(part.rmCode, a);
      }
      if (!free.has(part.rmCode)) free.set(part.rmCode, s.freeStock.get(part.rmCode) ?? 0);
      const n = Math.floor(((avail.get(part.rmCode) ?? 0) + free.get(part.rmCode)!) / part.qtyPerFg);
      if (n < canBuild) {
        canBuild = n;
        limiting = part.rmCode;
      }
    }
    if (parts.length === 0) canBuild = 0;
    const units = Math.max(0, Math.min(l.remaining, canBuild));
    // consume: reserved stock / arrivals first, then free stock
    for (const part of parts) {
      let needQty = units * part.qtyPerFg;
      const a = avail.get(part.rmCode) ?? 0;
      const fromOwn = Math.min(a, needQty);
      avail.set(part.rmCode, a - fromOwn);
      needQty -= fromOwn;
      if (needQty > 0) free.set(part.rmCode, free.get(part.rmCode)! - needQty);
    }
    emit(li, units, units < l.remaining ? limiting : null);
  }
}

function pickReject(b: Behaviour, vendorId: string | null, rng: () => number): number {
  const r = b.rejects(vendorId);
  const pool = r.own.length && rng() < r.w ? r.own : r.lane;
  return pool[Math.floor(rng() * pool.length)] ?? 0;
}
