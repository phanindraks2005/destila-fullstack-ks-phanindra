import { describe, expect, it } from "vitest";
import { scoreTopAction, WHY_THEY_DIFFER, type PlanStepLite } from "@/lib/inbox/score-action";

// My work shows our own plan's top action next to the inbox's "Call first" (Phase 6, D-052).
const step = (n: number, ownerName: string, vendorName: string | null, gainUnits = 100): PlanStepLite => ({
  n,
  ownerName,
  text: `Step ${n}`,
  gainUnits,
  singleGainUnits: gainUnits,
  vendorName,
});

describe("scoreTopAction", () => {
  const steps = [step(3, "Kavya", "Shakti"), step(1, "Rohan", "Sunrise Glass", 682), step(2, "Rohan", "Neelkanth")];

  it("picks the person's earliest step in plan order, not list order", () => {
    const top = scoreTopAction(steps, "Rohan", "Neelkanth");
    expect(top?.step.n).toBe(1);
    expect(top?.step.gainUnits).toBe(682);
  });

  it("says when our plan acts on the supplier Call first puts at the top", () => {
    expect(scoreTopAction(steps, "Rohan", "Neelkanth")?.sameSupplier).toBe(false);
    expect(scoreTopAction(steps, "Kavya", "Shakti")?.sameSupplier).toBe(true);
    expect(scoreTopAction(steps, "Kavya", null)?.sameSupplier).toBe(false);
  });

  it("returns null when no step of the plan is the person's", () => {
    expect(scoreTopAction(steps, "Tarun", "Riddhi Siddhi")).toBeNull();
  });

  it("explains the difference in plain words", () => {
    expect(WHY_THEY_DIFFER).toMatch(/value of the products waiting/);
    expect(WHY_THEY_DIFFER).toMatch(/units a call really gets built this month/);
    expect(WHY_THEY_DIFFER).not.toMatch(/\bP10\b|\bP90\b|Monte Carlo|survival|binding|quantile/i);
  });
});
