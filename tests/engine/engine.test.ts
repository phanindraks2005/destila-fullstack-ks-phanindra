import { describe, expect, it } from "vitest";
import { prepare, scoreOf, chaseList, whatIf } from "@/lib/engine";
import { buildSnapshot, operativeVersions, type PlanLineState, type Snapshot } from "@/lib/engine/asOf";
import { allocate, BASE_SCENARIO } from "@/lib/engine/simulate";
import { kaplanMeier, quantile, sampleAtLeast } from "@/lib/engine/dist";
import { correlatedUniform, mulberry32, normal } from "@/lib/engine/rng";
import { withDefaults } from "@/lib/engine/params";
import type { ScoreNode } from "@/lib/engine/types";
import { AS_OF, MONTH, base, withOrder, withPo, withStock } from "./fixture";

/** Phase 2 parts logic, exactly: no build lag, no slips (execution is tested in calibration.test.ts). */
const PARTS_ONLY = { buildLagDays: 0, executionFactor: 1 } as const;
const quiet = { ...PARTS_ONLY, assumeMissingPoRaisedToday: false, runs: 300 };

describe("min over parts", () => {
  it("builds the number of units the scarcest part allows", () => {
    let d = withOrder(base(), "SO-1", "FG1", 1000, [{ id: "L1", date: "2026-12-20", qty: 100 }]);
    d = withStock(withStock(d, "SO-1", "RM-A", 30), "SO-1", "RM-B", 50); // RM-B: 2 per unit -> 25
    const r = scoreOf(prepare(d, AS_OF, MONTH, quiet));
    expect(r.tree.expectedUnits).toBe(25);
    expect(r.tree.unitsRange).toEqual({ p10: 25, p90: 25 });
    expect(r.lines[0].bindingPart).toBe("RM-B");
    expect(r.tree.score).toBeCloseTo(0.25, 10);
  });
});

describe("allocation", () => {
  const snap = {
    pendingBomFgs: new Set(["FG2"]),
    bomByFg: new Map([
      ["FG1", [{ rmCode: "RM-A", qtyPerFg: 1 }]],
      ["FG2", [{ rmCode: "RM-C", qtyPerFg: 1 }]],
    ]),
    freeStock: new Map([["RM-A", 5]]),
  } as unknown as Snapshot;
  const line = (buildDay: number, qty: number, fgCode = "FG1") => ({ buildDay, remaining: qty, fgCode }) as PlanLineState;

  it("serves lines in build-date order (backlog first) from reserved + free stock, then deliveries by the line's date", () => {
    const lines = [line(10, 12), line(12, 10), line(20, 10)];
    const out: [number, string | null][] = [];
    allocate(lines, snap, BASE_SCENARIO, new Map([["RM-A", 10]]), new Map([["RM-A", [{ day: 15, qty: 20 }]]]), (l) => l.buildDay, (_, u, lim) => out.push([u, lim]));
    // line 1: 10 reserved + 2 free; line 2: 3 free left, the delivery on day 15 is too late; line 3: the delivery
    expect(out).toEqual([[12, null], [3, "RM-A"], [10, null]]);
  });

  it("blocks products whose BOM is not approved, unless the scenario approves it", () => {
    const out: [number, string | null][] = [];
    const arrivals = new Map([["RM-C", [{ day: 1, qty: 50 }]]]);
    allocate([line(10, 5, "FG2")], snap, BASE_SCENARIO, new Map(), arrivals, (l) => l.buildDay, (_, u, lim) => out.push([u, lim]));
    allocate([line(10, 5, "FG2")], snap, { ...BASE_SCENARIO, unblockFgs: new Set(["FG2"]) }, new Map(), arrivals, (l) => l.buildDay, (_, u, lim) => out.push([u, lim]));
    expect(out).toEqual([[0, "BOM"], [5, null]]);
  });
});

describe("same-truck correlation", () => {
  it("correlatedUniform follows rho", () => {
    const corr = (rho: number) => {
      const r = mulberry32(7);
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i < 4000; i++) {
        const z = normal(r);
        xs.push(correlatedUniform(z, normal(r), rho));
        ys.push(correlatedUniform(z, normal(r), rho));
      }
      const m = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
      const mx = m(xs);
      const my = m(ys);
      const cov = m(xs.map((x, i) => (x - mx) * (ys[i] - my)));
      return cov / Math.sqrt(m(xs.map((x) => (x - mx) ** 2)) * m(ys.map((y) => (y - my) ** 2)));
    };
    expect(corr(0)).toBeLessThan(0.05);
    expect(corr(0.9)).toBeGreaterThan(0.8);
  });

  it("two parts on one PO arrive together more often when lines are correlated", () => {
    let d = withOrder(base(), "SO-1", "FG1", 1000, [{ id: "L1", date: "2026-12-20", qty: 100 }]);
    d = withPo(d, "PO-1", "SO-1", [{ rm: "RM-A", qty: 100, promised: "2026-12-18" }, { rm: "RM-B", qty: 200, promised: "2026-12-18" }]);
    const together = scoreOf(prepare(d, AS_OF, MONTH, { ...quiet, samePoCorrelation: 0.99 })).tree.expectedUnits;
    const apart = scoreOf(prepare(d, AS_OF, MONTH, { ...quiet, samePoCorrelation: 0 })).tree.expectedUnits;
    // each part makes it with p ~ 2/12: both ~ p when correlated, ~ p^2 when independent
    expect(together).toBeGreaterThan(apart * 2);
  });
});

describe("survival (PO age) conditioning", () => {
  const d = kaplanMeier(Array.from({ length: 12 }, (_, t) => ({ t, event: true })), 14);

  it("never samples a delay shorter than the time already waited", () => {
    for (let u = 0; u < 1; u += 0.01) {
      expect(sampleAtLeast(d, u, 5)).toBeGreaterThanOrEqual(5);
      expect(sampleAtLeast(d, u, 40)).toBeGreaterThanOrEqual(40); // beyond anything seen: exponential tail
    }
    expect(sampleAtLeast(d, 0.5, 8)).toBeGreaterThan(sampleAtLeast(d, 0.5, 0));
  });

  it("open (censored) POs push the delay distribution later", () => {
    const delivered = [1, 2, 3, 4].map((t) => ({ t, event: true }));
    const withOpen = kaplanMeier([...delivered, ...[20, 20, 20, 20].map((t) => ({ t, event: false }))], 14);
    const naive = kaplanMeier(delivered, 14);
    expect(naive.tailMass).toBe(0);
    expect(withOpen.tailMass).toBeGreaterThan(0.4);
    expect(quantile(withOpen, 0.8)).toBeGreaterThan(quantile(naive, 0.8));
  });
});

describe("as-of filtering", () => {
  // Known world on 15 Dec
  let known = withOrder(base(), "SO-1", "FG1", 1000, [
    { id: "L1", date: "2026-12-10", qty: 40 },
    { id: "L2", date: "2026-12-22", qty: 60 },
  ]);
  known = withPo(known, "PO-1", "SO-1", [{ rm: "RM-A", qty: 100, promised: "2026-12-18" }, { rm: "RM-B", qty: 200, promised: "2026-12-18" }]);
  known = withPo(known, "PO-2", "SO-1", [{ rm: "RM-A", qty: 10, promised: "2026-12-19" }], { approvedAt: null });
  known = { ...known, productionActuals: [{ buildDate: "2026-12-09", soId: "SO-1", fgCode: "FG1", builtQty: 40, suspectedDuplicate: false }] };
  known = withStock(withStock(known, "SO-1", "RM-A", 10, "2026-12-14"), "SO-1", "RM-B", 20, "2026-12-14");

  // The same world plus things that happen on or after 15 Dec
  let future = withPo(known, "PO-9", "SO-1", [{ rm: "RM-A", qty: 500, promised: "2026-12-16" }], { createdAt: "2026-12-15", approvedAt: "2026-12-15" });
  future = {
    ...future,
    purchaseOrders: future.purchaseOrders.map((p) => (p.poId === "PO-2" ? { ...p, approvedAt: "2026-12-16" } : p)),
    receipts: [...future.receipts, { receiptId: "GRN-F1", poLineId: "PO-1-1", grnDate: "2026-12-15", qty: 100 }],
    qualityChecks: [...future.qualityChecks, { receiptId: "GRN-F1", checkedAt: "2026-12-16", qtyPassed: 100, qtyRejected: 0, checkedBy: "P3" }],
    productionActuals: [...future.productionActuals, { buildDate: "2026-12-15", soId: "SO-1", fgCode: "FG1", builtQty: 60, suspectedDuplicate: false }],
    inventorySnapshots: [...future.inventorySnapshots, { snapshotDate: "2026-12-16", rmCode: "RM-B", soId: "SO-1", qtyUsable: 9999 }],
  };

  it("ignores POs, approvals, receipts, checks, builds and snapshots from the as-of date on", () => {
    const s = buildSnapshot(future, AS_OF, MONTH, withDefaults());
    expect(s.openPoLines.map((l) => l.poLineId).sort()).toEqual(["PO-1-1", "PO-1-2", "PO-2-1"]);
    expect(s.openPoLines.find((l) => l.poId === "PO-2")!.approvedDay).toBeNull();
    expect(s.pendingQc).toEqual([]);
    expect(s.stockInfo.snapshotDate).toBe("2026-12-14");
    expect(s.lines.find((l) => l.planLineId === "L2")!.remaining).toBe(60);
  });

  it("gives exactly the same score with or without the future rows", () => {
    const a = scoreOf(prepare(known, AS_OF, MONTH, PARTS_ONLY));
    const b = scoreOf(prepare(future, AS_OF, MONTH, PARTS_ONLY));
    expect(b.tree).toEqual(a.tree);
    expect(b.lines).toEqual(a.lines);
  });
});

describe("totals add up", () => {
  let d = base();
  d = withOrder(d, "SO-1", "FG1", 1000, [{ id: "A1", date: "2026-12-16", qty: 30 }, { id: "A2", date: "2026-12-20", qty: 30 }]);
  d = withOrder(d, "SO-2", "FG2", 700, [{ id: "B1", date: "2026-12-16", qty: 40 }, { id: "B2", date: "2026-12-28", qty: 40 }]);
  d = withOrder(d, "SO-3", "FG1", null, [{ id: "C1", date: "2026-12-20", qty: 25 }]); // no price
  d = withPo(d, "PO-1", "SO-1", [{ rm: "RM-A", qty: 60, promised: "2026-12-17" }, { rm: "RM-B", qty: 120, promised: "2026-12-17" }]);
  d = withPo(d, "PO-2", "SO-2", [{ rm: "RM-C", qty: 80, promised: "2026-12-20" }]);
  d = withStock(withStock(d, "SO-3", "RM-A", 25), "SO-3", "RM-B", 30);
  const r = scoreOf(prepare(d, AS_OF, MONTH, PARTS_ONLY));

  const check = (n: ScoreNode) => {
    if (!n.children?.length) return;
    for (const f of ["plannedUnits", "plannedValue", "unknownValueUnits", "builtOnTime", "expectedUnits", "expectedValue", "expectedByMonthEnd"] as const)
      expect(n.children.reduce((s, c) => s + c[f], 0)).toBeCloseTo(n[f], 9);
    n.children.forEach(check);
  };

  it("every parent equals the sum of its children, at every level", () => check(r.tree));

  it("order, product and customer views add up to the month", () => {
    for (const view of [r.byOrder, r.byProduct, r.byCustomer]) {
      expect(view.reduce((s, n) => s + n.expectedUnits, 0)).toBeCloseTo(r.tree.expectedUnits, 9);
      expect(view.reduce((s, n) => s + n.plannedUnits, 0)).toBe(r.tree.plannedUnits);
      expect(view.reduce((s, n) => s + n.expectedValue, 0)).toBeCloseTo(r.tree.expectedValue, 6);
    }
    expect(r.lines.reduce((s, l) => s + l.expectedUnits, 0)).toBeCloseTo(r.tree.expectedUnits, 9);
  });

  it("counts lines without a price in units, and their value as unknown", () => {
    expect(r.tree.plannedUnits).toBe(165);
    expect(r.tree.unknownValueUnits).toBe(25);
    expect(r.tree.plannedValue).toBe(60 * 1000 + 80 * 700);
    expect(r.lines.find((l) => l.planLineId === "C1")!.expectedValue).toBeNull();
    expect(r.lines.find((l) => l.planLineId === "C1")!.expectedUnits).toBe(15); // RM-B 30 / 2
  });
});

describe("fairness rule", () => {
  let d = withOrder(base(), "SO-1", "FG1", 1000, [
    { id: "E1", date: "2026-12-16", qty: 50 },
    { id: "H1", date: "2026-12-28", qty: 50 }, // hard: no parts anywhere
  ]);
  d = withStock(withStock(d, "SO-1", "RM-A", 50), "SO-1", "RM-B", 100);
  // A later draft moves the hard build into January (same order, new plan versions)
  const withMove = {
    ...d,
    productionPlan: [
      ...d.productionPlan,
      { planLineId: "E1r", planVersion: "2026-12 rev2", planStatus: "draft" as const, buildDate: "2026-12-16", soId: "SO-1", fgCode: "FG1", plannedQty: 50 },
      { planLineId: "H1r", planVersion: "2027-01 draft", planStatus: "draft" as const, buildDate: "2027-01-05", soId: "SO-1", fgCode: "FG1", plannedQty: 50 },
    ],
  };

  it("always scores the month's final plan, even if a later draft exists", () => {
    expect(operativeVersions(withMove.productionPlan).get("2026-12")).toEqual({ version: "2026-12 final", status: "final" });
    expect(operativeVersions([{ ...withMove.productionPlan[0], planStatus: "draft", planVersion: "2026-12 draft" }]).get("2026-12")!.status).toBe("draft");
  });

  it("moving a hard build to next month does not raise this month's score", () => {
    const before = scoreOf(prepare(d, AS_OF, MONTH, quiet)).tree;
    const after = scoreOf(prepare(withMove, AS_OF, MONTH, quiet)).tree;
    expect(before.plannedUnits).toBe(100);
    expect(after.plannedUnits).toBe(100);
    expect(after.score).toBe(before.score);
    expect(before.score).toBe(0.5);
  });
});

describe("cancelled orders", () => {
  it("are left out of the score and reported separately", () => {
    let d = withOrder(base(), "SO-1", "FG2", 500, [{ id: "K1", date: "2026-12-20", qty: 10 }]);
    d = withOrder(d, "SO-X", "FG2", 500, [{ id: "X1", date: "2026-12-20", qty: 90 }], "cancelled");
    d = withStock(d, "SO-1", "RM-C", 10);
    const r = scoreOf(prepare(d, AS_OF, MONTH, quiet));
    expect(r.tree.plannedUnits).toBe(10);
    expect(r.tree.score).toBe(1);
    expect(r.excluded).toEqual([{ reason: expect.stringContaining("Cancelled"), planLineIds: ["X1"], plannedUnits: 90, plannedValue: 45000 }]);
  });
});

describe("determinism", () => {
  let d = withOrder(base(), "SO-1", "FG1", 1000, [{ id: "L1", date: "2026-12-22", qty: 100 }]);
  d = withPo(d, "PO-1", "SO-1", [{ rm: "RM-A", qty: 100, promised: "2026-12-18" }, { rm: "RM-B", qty: 200, promised: "2026-12-19" }]);

  it("same data + same seed = same answer; another seed = a different sample", () => {
    const a = scoreOf(prepare(d, AS_OF, MONTH, PARTS_ONLY));
    const b = scoreOf(prepare(d, AS_OF, MONTH, PARTS_ONLY));
    const c = scoreOf(prepare(d, AS_OF, MONTH, { ...PARTS_ONLY, seed: 1 }));
    expect(b.tree).toEqual(a.tree);
    expect(c.tree.expectedUnits).not.toBe(a.tree.expectedUnits);
    expect(Math.abs(c.tree.expectedUnits - a.tree.expectedUnits)).toBeLessThan(10);
  });
});

describe("chase list and what-if", () => {
  let d = withOrder(base(), "SO-1", "FG2", 800, [{ id: "Q1", date: "2026-12-24", qty: 50 }]);
  d = withPo(d, "PO-9", "SO-1", [{ rm: "RM-C", qty: 50, promised: "2026-12-16" }], { createdAt: "2026-12-08", approvedAt: null });
  const prep = prepare(d, AS_OF, MONTH, PARTS_ONLY);

  it("ranks approving a stuck PO, owned by the purchase head, with its gain", () => {
    const actions = chaseList(prep);
    const a = actions.find((x) => x.kind === "approve_po")!;
    expect(a).toBeDefined();
    expect(a.target).toBe("PO-9");
    expect(a.ownerName).toBe("Manish Head");
    expect(a.gainUnits).toBeGreaterThan(5);
    expect(a.gainValue).toBeCloseTo(a.gainUnits * 800, 6);
    expect(a.neededBy).toBe("2026-12-24");
  });

  it("what-if 'PO approved' gives the same gain (same random numbers)", () => {
    const w = whatIf(prep, [{ kind: "poApproved", poId: "PO-9" }]);
    const a = chaseList(prep).find((x) => x.kind === "approve_po")!;
    expect(w.deltaUnits).toBeCloseTo(a.gainUnits, 9);
    expect(w.after.expectedUnits - w.before.expectedUnits).toBeCloseTo(w.deltaUnits, 9);
    expect(w.before.expectedUnits).toBeCloseTo(scoreOf(prep).tree.expectedUnits, 9);
  });

  it("what-if 'part arrives' on time makes the line fully buildable", () => {
    const w = whatIf(prep, [{ kind: "partArrives", rmCode: "RM-C", date: "2026-12-20" }]);
    expect(w.after.expectedUnits).toBe(50);
    expect(w.after.score).toBe(1);
  });

  it("a pending BOM blocks the product and suggests approving it", () => {
    const blocked = { ...d, bom: d.bom.map((b) => (b.fgCode === "FG2" ? { ...b, bomStatus: "pending" as const } : b)) };
    const p = prepare(withStock(blocked, "SO-1", "RM-C", 50), AS_OF, MONTH, PARTS_ONLY);
    expect(scoreOf(p).lines[0].status).toBe("blocked");
    expect(scoreOf(p).tree.expectedUnits).toBe(0);
    const a = chaseList(p).find((x) => x.kind === "approve_bom")!;
    expect(a.ownerName).toBe("Tarun NPD");
    expect(a.gainUnits).toBe(50);
  });
});
