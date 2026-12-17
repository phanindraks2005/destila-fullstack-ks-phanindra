/**
 * Golden test on the real data (skipped when ./data is not present, e.g. in CI).
 * Pins the headline numbers so an engine change that moves them is noticed.
 */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanAll } from "@/lib/data/clean";
import { readAllTables } from "@/lib/data/load";
import { engineDataFromClean } from "@/lib/data/engine-input";
import { chaseList, prepare, scoreOf } from "@/lib/engine";
import type { ScoreNode } from "@/lib/engine/types";

const DATA_DIR = "data";

describe.skipIf(!existsSync(`${DATA_DIR}/tables`))("engine on the real data", () => {
  const data = engineDataFromClean(cleanAll(readAllTables(DATA_DIR)).tables);
  const dec = prepare(data, "2026-12-15", "2026-12");
  const r = scoreOf(dec);

  it("scores December against the final plan, without the cancelled order", () => {
    expect(r.planVersion).toBe("2026-12 final");
    expect(r.tree.plannedUnits + r.excluded[0].plannedUnits).toBe(25_250);
    expect(r.excluded[0].plannedUnits).toBe(300);
    expect(r.tree.unknownValueUnits).toBe(800); // SO-128 CH-60-BB
    expect(r.tree.score).toBeCloseTo(0.262, 2);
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
});
