import { describe, expect, it } from "vitest";
import { prepare, scoreOf, chaseList, chasePlan } from "@/lib/engine";
import { chasedArrivalDay, expectedByOrder, mergeScenarios } from "@/lib/engine/chase";
import { scenario, simulate } from "@/lib/engine/simulate";
import { toDay } from "@/lib/engine/dates";
import type { EngineData } from "@/lib/engine/types";
import { AS_OF, MONTH, base, withOrder, withPo } from "./fixture";

const PARTS_ONLY = { buildLagDays: 0, executionFactor: 1, assumeMissingPoRaisedToday: false } as const;

/** Add an import supplier (V2) whose 12 past orders took 30-41 days from order to GRN. */
function withImportHistory(d: EngineData): EngineData {
  const ids = Array.from({ length: 12 }, (_, i) => i);
  const oct = (n: number) => (n <= 31 ? `2026-10-${String(n).padStart(2, "0")}` : `2026-11-${String(n - 31).padStart(2, "0")}`);
  return {
    ...d,
    purchaseOrders: [...d.purchaseOrders, ...ids.map((i) => ({ poId: `PO-I${i}`, vendorId: "V2", buyerId: "P1", soId: "SO-H", createdAt: "2026-10-01", approvedAt: "2026-10-02" }))],
    purchaseOrderLines: [...d.purchaseOrderLines, ...ids.map((i) => ({ poLineId: `PO-I${i}-1`, poId: `PO-I${i}`, rmCode: "RM-C", qty: 10, promisedDate: "2026-10-31" }))],
    receipts: [...d.receipts, ...ids.map((i) => ({ receiptId: `GRN-I${i}`, poLineId: `PO-I${i}-1`, grnDate: oct(31 + i), qty: 10 }))],
    qualityChecks: [...d.qualityChecks, ...ids.map((i) => ({ receiptId: `GRN-I${i}`, checkedAt: oct(32 + i), qtyPassed: 10, qtyRejected: 0, checkedBy: "P3" }))],
  };
}

describe("lane-aware 'supplier ships now' arrival", () => {
  let d = withImportHistory(base());
  d = withOrder(d, "SO-D", "FG2", 500, [{ id: "D1", date: "2026-12-28", qty: 50 }]);
  d = withOrder(d, "SO-I", "FG2", 500, [{ id: "I1", date: "2026-12-28", qty: 50 }]);
  d = withPo(d, "PO-DOM", "SO-D", [{ rm: "RM-C", qty: 50, promised: "2026-11-20" }], { vendor: "V1" });
  d = withPo(d, "PO-IMP", "SO-I", [{ rm: "RM-C", qty: 50, promised: "2026-11-20" }], { vendor: "V2" });
  const p = prepare(d, AS_OF, MONTH, PARTS_ONLY);

  it("is learned per supplier from its fastest past orders, slower for imports", () => {
    expect(p.b.fastLead("V1")).toBeGreaterThanOrEqual(9); // V1's orders took 9-20 days
    expect(p.b.fastLead("V1")).toBeLessThanOrEqual(11);
    expect(p.b.fastLead("V2")).toBeGreaterThanOrEqual(30); // V2's took 30-41
    expect(p.b.laneFastLead.Import).toBeGreaterThan(p.b.laneFastLead.Domestic);
  });

  it("an overdue PO lands at today + that time; a PO not yet due keeps its promise", () => {
    expect(chasedArrivalDay(p, "V1", toDay("2026-11-20"))).toBe(toDay(AS_OF) + p.b.fastLead("V1"));
    expect(chasedArrivalDay(p, "V1", toDay("2027-01-10"))).toBe(toDay("2027-01-10"));
  });

  it("chasing the domestic PO saves the line; chasing the import one cannot make the date", () => {
    const actions = chaseList(p);
    const dom = actions.find((a) => a.target === "PO-DOM");
    expect(dom?.gainUnits).toBeGreaterThan(10);
    expect(dom?.reason).toContain("ships now");
    expect(actions.find((a) => a.target === "PO-IMP")).toBeUndefined();
  });
});

describe("greedy action plan", () => {
  // FG1 needs RM-A (1) and RM-B (2), each on its own long-overdue PO: chasing one alone helps
  // little; chasing the second after the first saves the line.
  let d = withOrder(base(), "SO-1", "FG1", 1000, [{ id: "L1", date: "2026-12-28", qty: 50 }]);
  d = withPo(d, "PO-A", "SO-1", [{ rm: "RM-A", qty: 50, promised: "2026-11-01" }]);
  d = withPo(d, "PO-B", "SO-1", [{ rm: "RM-B", qty: 100, promised: "2026-11-01" }]);
  const p = prepare(d, AS_OF, MONTH, PARTS_ONLY);
  const plan = chasePlan(p);

  it("starts from today's score", () => {
    expect(plan.start.units).toBeCloseTo(scoreOf(p).tree.expectedUnits, 12);
    expect(plan.steps.map((s) => s.target).sort()).toEqual(["PO-A", "PO-B"]);
  });

  it("measures the second action's gain after the first is done", () => {
    const [first, second] = plan.steps;
    expect(first.gainUnits).toBeCloseTo(first.singleGainUnits, 9);
    expect(second.gainUnits).toBeGreaterThan(second.singleGainUnits + 5);
  });

  it("cumulative = start + gains above, exactly, and matches a full re-run with all steps done", () => {
    let units = plan.start.units;
    let value = plan.start.value;
    for (const s of plan.steps) {
      units += s.gainUnits;
      value += s.gainValue;
      expect(s.cumulativeUnits).toBeCloseTo(units, 9);
      expect(s.cumulativeValue).toBeCloseTo(value, 6);
      expect(s.cumulativeScore).toBeCloseTo(s.cumulativeUnits / plan.plannedUnits, 12);
    }
    // re-run every order with both chases applied
    const forced = (po: string) =>
      scenario({ forcedLine: new Map(p.s.openPoLines.filter((l) => l.poId === po).map((l) => [l.poLineId, { day: chasedArrivalDay(p, l.vendorId, l.promisedDay), usable: false }])) });
    const all = simulate(p.ctx, mergeScenarios(forced("PO-A"), forced("PO-B")));
    const total = [...expectedByOrder(p, all).values()].reduce((s, e) => s + e.units, 0);
    expect(plan.steps[plan.steps.length - 1].cumulativeUnits).toBeCloseTo(total, 9);
    expect(total).toBe(50); // both parts now arrive in time
  });
});

describe("what the plan did not pick (Phase 5, D-044)", () => {
  // Same two-part line as above, plus an import PO that cannot land in time.
  let d = withImportHistory(base());
  d = withOrder(d, "SO-1", "FG1", 1000, [{ id: "L1", date: "2026-12-28", qty: 50 }]);
  d = withPo(d, "PO-A", "SO-1", [{ rm: "RM-A", qty: 50, promised: "2026-11-01" }]);
  d = withPo(d, "PO-B", "SO-1", [{ rm: "RM-B", qty: 100, promised: "2026-11-01" }]);
  d = withOrder(d, "SO-I", "FG2", 500, [{ id: "I1", date: "2026-12-28", qty: 50 }]);
  d = withPo(d, "PO-IMP", "SO-I", [{ rm: "RM-C", qty: 50, promised: "2026-11-20" }], { vendor: "V2" });
  const p = prepare(d, AS_OF, MONTH, PARTS_ONLY);
  const plan = chasePlan(p);

  it("lists every other action tried, with its gain on its own, outside every sum", () => {
    const imp = plan.alternatives.find((a) => a.target === "PO-IMP");
    expect(imp).toBeDefined();
    expect(imp!.gainUnits).toBeLessThan(0.5);
    expect(plan.alternatives.some((a) => plan.steps.some((s) => s.target === a.target))).toBe(false);
    // The plan's own numbers do not change.
    expect(plan.steps.at(-1)!.cumulativeUnits).toBeCloseTo(plan.start.units + plan.steps.reduce((a, s) => a + s.gainUnits, 0), 9);
  });

  it("says when the part would be ready if acted on today", () => {
    const imp = plan.alternatives.find((a) => a.target === "PO-IMP")!;
    expect(imp.readyBy > imp.neededBy).toBe(true); // an import supplier: 30+ days
    for (const s of plan.steps) expect(s.readyBy >= AS_OF).toBe(true);
  });
});
