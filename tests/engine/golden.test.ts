/**
 * Golden test on the real data (skipped when ./data is not present, e.g. in CI).
 * Pins the headline numbers so an engine change that moves them is noticed.
 */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanAll } from "@/lib/data/clean";
import { readAllTables } from "@/lib/data/load";
import { engineDataFromClean } from "@/lib/data/engine-input";
import { chaseList, chasePlan, prepare, scoreOf } from "@/lib/engine";
import { backtest } from "@/lib/engine/backtest";
import type { ScoreNode } from "@/lib/engine/types";

const DATA_DIR = "data";

// Real-data runs take 5-20 s each (a back-test is three full scores); Vitest's 5 s default is too tight.
describe.skipIf(!existsSync(`${DATA_DIR}/tables`))("engine on the real data", { timeout: 120_000 }, () => {
  const data = engineDataFromClean(cleanAll(readAllTables(DATA_DIR)).tables);
  const dec = prepare(data, "2026-12-15", "2026-12");
  const r = scoreOf(dec);

  it("scores December against the final plan, without the cancelled order", () => {
    expect(r.planVersion).toBe("2026-12 final");
    expect(r.tree.plannedUnits + r.excluded[0].plannedUnits).toBe(25_250);
    expect(r.excluded[0].plannedUnits).toBe(300);
    expect(r.tree.unknownValueUnits).toBe(800); // SO-128 CH-60-BB
    expect(r.tree.score).toBeCloseTo(0.246, 2); // 26.2% before the Phase 3 calibration
    expect(r.tree.scoreRange.p10).toBeLessThanOrEqual(r.tree.score);
    expect(r.tree.scoreRange.p90).toBeGreaterThanOrEqual(r.tree.score);
  });

  it("adds up at every level", () => {
    const check = (n: ScoreNode) => {
      if (!n.children?.length) return;
      expect(n.children.reduce((s, c) => s + c.expectedUnits, 0)).toBeCloseTo(n.expectedUnits, 6);
      expect(n.children.reduce((s, c) => s + c.plannedUnits, 0)).toBe(n.plannedUnits);
      n.children.forEach(check);
    };
    check(r.tree);
    expect(r.byOrder.reduce((s, n) => s + n.expectedUnits, 0)).toBeCloseTo(r.tree.expectedUnits, 6);
  });

  it("November, measured after the fact, matches what was built", () => {
    const nov = scoreOf(prepare(data, "2026-12-15", "2026-11", { runs: 1 })).tree;
    expect(nov.plannedUnits).toBe(21_800);
    expect(nov.builtOnTime).toBe(7_510);
    expect(nov.expectedUnits).toBe(7_510); // the month is over: nothing left to simulate
  });

  it("produces a chase list with owners and positive gains", () => {
    const actions = chaseList(dec, 10);
    expect(actions.length).toBe(10);
    for (const a of actions) {
      expect(a.gainUnits).toBeGreaterThan(0);
      expect(a.ownerName).not.toBe("Unassigned");
    }
  });

  it("back-test numbers are reproducible with the fixed seed (docs/03_BACKTEST.md)", () => {
    const nov = backtest(data, "2026-11-01", "2026-11");
    expect(backtest(data, "2026-11-01", "2026-11").predicted).toBe(nov.predicted);
    expect(nov.planned).toBe(21_800);
    expect(nov.actual).toBe(7_510);
    expect(nov.predicted / nov.planned).toBeCloseTo(0.359, 3);
    expect(nov.execution.lagDays).toBe(1);
    const oct = backtest(data, "2026-10-01", "2026-10");
    expect(oct.actual).toBe(6_050);
    expect(oct.predicted / oct.planned).toBeCloseTo(0.375, 3);
    const dec = backtest(data, "2026-12-01", "2026-12", {}, { linesBefore: "2026-12-15" });
    expect(dec.planned).toBe(10_650);
    expect(dec.predicted / dec.planned).toBeCloseTo(0.257, 3);
    const before = backtest(data, "2026-11-01", "2026-11", { buildLagDays: 0, executionFactor: 1 });
    expect(before.predicted / before.planned).toBeCloseTo(0.391, 3);
  });

  it("the December action plan adds up", () => {
    const plan = chasePlan(dec);
    expect(plan.steps.length).toBe(10);
    let units = plan.start.units;
    for (const s of plan.steps) {
      units += s.gainUnits;
      expect(s.cumulativeUnits).toBeCloseTo(units, 9);
    }
    expect(plan.start.score).toBeCloseTo(r.tree.score, 12);
  });
});
