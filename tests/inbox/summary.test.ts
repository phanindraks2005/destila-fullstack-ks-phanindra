/**
 * The inbox's CEO overview (UI v3 part 2, D-074): stages in three phases, the lead sentence,
 * owners. Every value counts each product once (totals()).
 */
import { describe, expect, it } from "vitest";
import type { InboxRow } from "@/lib/inbox/model";
import { STAGES } from "@/lib/inbox/model";
import { crore, leadOf, median, ownerStats, PHASES, stageStats } from "@/lib/inbox/summary";

let id = 0;
const row = (p: Partial<InboxRow>): InboxRow => ({
  id: ++id,
  customer: "Acme",
  soId: "SO-1",
  soDueDate: "2026-12-31",
  soValue: 1000,
  fgCode: "FG-A",
  fgName: "Hob A",
  buildDate: "2026-12-20",
  plannedQty: 10,
  valueAtRisk: 300,
  rmCode: "RM-1",
  rmName: "Glass",
  qtyNeeded: 10,
  qtyUsable: 0,
  stage: "PO raised (with supplier)",
  owner: "Asha",
  daysInStage: 5,
  rootCause: "Supplier late",
  severity: "Warning",
  vendor: "V1",
  poId: "PO-1",
  link: null,
  ...p,
});

// Product A (₹300) waits on three parts at the gate; product B (₹200) on one with the supplier.
const rows = [
  row({ rmCode: "RM-1", stage: "Received, short", daysInStage: 10, severity: "Critical" }),
  row({ rmCode: "RM-2", stage: "Received, short", daysInStage: 20, owner: "Ravi" }),
  row({ rmCode: "RM-3", stage: "In quality check", daysInStage: 1 }),
  row({ fgCode: "FG-B", fgName: "Hob B", valueAtRisk: 200, rmCode: "RM-4", daysInStage: 7 }),
];

describe("stageStats", () => {
  it("has the seven stages in three phases, each stage in exactly one phase", () => {
    expect(PHASES.map((p) => p.title)).toEqual(["Before the order", "With the supplier", "At our gate"]);
    expect(PHASES.flatMap((p) => p.stages).sort()).toEqual([...STAGES].sort());
  });
  it("counts problems, values each product once, and gives typical days stuck", () => {
    const s = new Map(stageStats(rows).map((x) => [x.stage, x]));
    expect(s.get("Received, short")).toMatchObject({ parts: 2, valueAtRisk: 300, products: 1, typicalDays: 15 });
    expect(s.get("In quality check")).toMatchObject({ parts: 1, valueAtRisk: 300 });
    expect(s.get("PO raised (with supplier)")).toMatchObject({ parts: 1, valueAtRisk: 200 });
    expect(s.get("BOM not approved")).toMatchObject({ parts: 0, valueAtRisk: 0, typicalDays: 0 });
    expect([...s.values()].reduce((a, x) => a + x.parts, 0)).toBe(rows.length);
  });
  it("median rounds an even count's middle", () => {
    expect(median([1, 2, 3, 10])).toBe(3);
    expect(median([])).toBe(0);
  });
});

describe("leadOf", () => {
  it("says 'Most' only when the phase holds over half, and names its biggest stage in words", () => {
    const l = leadOf(rows)!;
    expect(l.phase).toBe("gate");
    expect(l.opening).toBe("Most are stuck");
    expect(`${l.opening} ${l.where} ${l.rest}: ${l.detail}`).toBe("Most are stuck after the supplier: 2 parts arrived short or were rejected.");
    expect(l.critical).toBe(1);
    const half = leadOf([rows[0], rows[3]])!;
    expect(half.opening).toBe("The biggest share is stuck");
    expect(leadOf([])).toBeNull();
  });
});

describe("ownerStats", () => {
  it("gives each owner's problems and the value they hold up, products once", () => {
    const o = ownerStats(rows, ["Asha", "Ravi"]);
    expect(o[0]).toMatchObject({ owner: "Asha", parts: 3, critical: 1, valueAtRisk: 500 });
    expect(o[1]).toMatchObject({ owner: "Ravi", parts: 1, valueAtRisk: 300 });
  });
  it("formats crore with two decimals", () => {
    expect(crore(220_000_000)).toBe("₹22.00 cr");
    expect(crore(90_512_345)).toBe("₹9.05 cr");
  });
});
