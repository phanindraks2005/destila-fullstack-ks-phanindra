/** "Why it's low": every cause gets an answer (Phase 5 review, D-044). */
import { describe, expect, it } from "vitest";
import type { ChaseAction, ChasePlan, ChasePlanStep } from "@/lib/engine/types";
import { answerFor } from "@/lib/ui/why-answer";
import type { WhyRow } from "@/lib/ui/overview";

const action = (p: Partial<ChaseAction>): ChaseAction => ({
  rank: 0, kind: "chase_supplier", title: "", target: "PO-1", ownerId: "P1", ownerName: "Rohan Mehta", ownerRole: "Buyer",
  gainUnits: 100, gainValue: 0, neededBy: "2026-12-22", actBy: "2026-12-15", ordersAffected: ["SO-1"], reason: "", actLate: false,
  partName: "Toughened glass", vendorName: "Sunrise Glass Works", poId: "PO-1", rmCode: "RM-GLS", readyBy: "2026-12-20", ...p,
});
const step = (p: Partial<ChaseAction>): ChasePlanStep => ({ ...action(p), singleGainUnits: 10, singleGainValue: 0, cumulativeUnits: 0, cumulativeValue: 0, cumulativeScore: 0, cumulativeValueScore: null });
const plan = (p: Partial<ChasePlan>): ChasePlan => ({
  asOf: "2026-12-15", month: "2026-12", plannedUnits: 1000, plannedValue: 0, start: { units: 0, value: 0, score: 0, valueScore: null },
  steps: [], protect: [], alternatives: [], candidatesEvaluated: 0, timingMs: 0, ...p,
});
const cause = (p: Partial<WhyRow>): WhyRow => ({ key: "part:RM-GLS", kind: "part", title: "Toughened glass", detail: "", units: 500, orders: 2, target: { line: "PL-1" }, worstSo: "SO-1", ...p });

describe("answerFor", () => {
  it("points to the plan step that acts on the part", () => {
    const a = answerFor(cause({}), plan({ steps: [step({ rmCode: "RM-X", target: "PO-9" }), step({})] }));
    expect(a).toMatchObject({ kind: "step", step: 2 });
    expect(a.note).toBeUndefined();
  });

  it("explains the PO in the detail when the step is for another order", () => {
    const a = answerFor(
      cause({ worstSo: "SO-2" }),
      plan({
        steps: [step({ ordersAffected: ["SO-1"] })],
        alternatives: [action({ kind: "approve_po", target: "PO-4800", poId: "PO-4800", ordersAffected: ["SO-2"], gainUnits: 1, readyBy: "2027-01-06", neededBy: "2026-12-28" })],
      }),
    );
    expect(a.kind).toBe("step");
    expect(a.note).toBe(
      "For SO-2: Approving PO-4800 to Sunrise Glass Works (toughened glass) today cannot land it in time: it would be ready about 6 Jan, and it is first needed on 28 Dec, so it adds only about 1 unit on time.",
    );
  });

  it("names the PO the score already assumes is raised", () => {
    const a = answerFor(cause({}), plan({ protect: [action({ kind: "raise_po", title: "Raise a PO for 800 toughened glass for SO-1", gainUnits: 300, readyBy: "2027-01-12" })] }));
    expect(a).toMatchObject({ kind: "assumed", lossIfNot: 300, late: true });
  });

  it("says plainly why there is no action, never nothing", () => {
    expect(answerFor(cause({ key: "lost", kind: "lost" }), plan({})).kind).toBe("none");
    expect(answerFor(cause({ key: "slips", kind: "slips" }), plan({})).text).toContain("factory's own pace");
    const tooLate = answerFor(cause({}), plan({ alternatives: [action({ gainUnits: 0, readyBy: "2027-01-10" })] }));
    expect(tooLate.text).toMatch(/cannot land it in time: it would be ready about 10 Jan, and it is first needed on 22 Dec\.$/);
    expect(answerFor(cause({}), plan({})).text.length).toBeGreaterThan(20);
  });
});
