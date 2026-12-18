/**
 * UI v3 Overview on the real data (skipped without ./data): the ring's segments add up to the
 * plan, each segment's orders add up to the segment, and the trend endpoint's first and last
 * points are the 1 Dec score and today's score.
 */
import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { cleanAll } from "@/lib/data/clean";
import { readAllTables } from "@/lib/data/load";
import { engineDataFromClean } from "@/lib/data/engine-input";
import { prepare, scoreOf } from "@/lib/engine";
import { buildOverview, headlineOf, segments, shareInWords } from "@/lib/ui/overview";

const DATA_DIR = "data";
const has = existsSync(`${DATA_DIR}/tables`);
const data = has ? engineDataFromClean(cleanAll(readAllTables(DATA_DIR)).tables) : null;

// The trend's server module reads through the engine cache; here it reads the CSVs instead.
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/engine-cache", () => ({
  loadEngineData: async () => data!,
  getPrepared: async (asOf: string, month: string) => prepare(data!, asOf, month),
}));

describe("headline in words", () => {
  it("rounds to a simple fraction only when it is within 2 points", () => {
    expect(shareInWords(0.246)).toBe("about a quarter");
    expect(shareInWords(0.37)).toBe("about 37%");
    expect(shareInWords(0.51)).toBe("about half");
    expect(shareInWords(0.01)).toBe("almost none");
  });
});

describe.skipIf(!has)("UI v3 Overview on the real data", { timeout: 300_000 }, () => {
  const r = scoreOf(prepare(data!, "2026-12-15", "2026-12"));
  const o = buildOverview(r);

  it("says December in the approved words", () => {
    expect(headlineOf(o, "December")).toBe("December will build about a quarter of its plan on time.");
  });

  it("ring segments add up to the plan, in units and in whole percents", () => {
    const s = segments(o, Infinity);
    expect(s.map((x) => x.key)).toEqual(["built", "expected", "atRisk", "lost"]);
    expect(s.reduce((a, x) => a + x.units, 0)).toBe(o.total.planned);
    expect(s.reduce((a, x) => a + x.pct, 0)).toBe(100);
    expect(s.map((x) => x.units)).toEqual([2660, 3490, 10810, 7990]);
    expect(s.map((x) => x.pct)).toEqual([11, 14, 43, 32]);
    // Each segment's orders add up to the segment (apportioned, D-039).
    for (const x of s) expect(x.top.reduce((a, r) => a + r.units, 0)).toBe(x.units);
    const risk = s[2];
    expect(risk.orders).toBe(21);
    expect(risk.top.slice(0, 2).map((r) => [r.soId, r.units])).toEqual([
      ["SO-168", 2081],
      ["SO-167", 1571],
    ]);
  });

  it("names the part that holds each day back most", () => {
    expect(o.days.find((d) => d.date === "2026-12-23")?.heldBackBy).toBe("Toughened glass 60cm black");
    expect(o.days.find((d) => d.date === "2026-12-01")?.heldBackBy).toBeNull(); // the day has passed
  });

  it("trend: first point is the 1 Dec score, last is today's, one point per day", async () => {
    const { getTrend } = await import("@/lib/server/trend");
    const t = await getTrend("2026-12", "2026-12-15");
    expect(t.points).toHaveLength(15);
    const dec1 = scoreOf(prepare(data!, "2026-12-01", "2026-12")).tree;
    expect(t.points[0]).toEqual({ date: "2026-12-01", score: dec1.score, low: dec1.scoreRange.p10, high: dec1.scoreRange.p90 });
    expect(t.points[14]).toEqual({ date: "2026-12-15", score: r.tree.score, low: r.tree.scoreRange.p10, high: r.tree.scoreRange.p90 });
    expect(t.points[0].score).toBeCloseTo(0.271, 3);
  });
});
