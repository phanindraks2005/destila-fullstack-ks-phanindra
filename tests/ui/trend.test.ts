import { describe, expect, it } from "vitest";
import { points, sparkPaths, trendDays, trendSummary, type TrendPoint } from "@/lib/ui/trend";

describe("score trend helpers (D-067)", () => {
  it("runs from the 1st of the month to the as-of date", () => {
    const d = trendDays("2026-12", "2026-12-15");
    expect(d[0]).toBe("2026-12-01");
    expect(d.at(-1)).toBe("2026-12-15");
    expect(d).toHaveLength(15);
    expect(trendDays("2026-12", "2026-12-01")).toEqual(["2026-12-01"]);
  });

  it("starts at the as-of month's 1st for a plan that starts later (January's draft)", () => {
    const d = trendDays("2027-01", "2026-12-15");
    expect(d[0]).toBe("2026-12-01");
    expect(d.at(-1)).toBe("2026-12-15");
  });

  it("has no trend for a month that is over", () => {
    expect(trendDays("2026-11", "2026-12-15")).toEqual([]);
    expect(trendSummary([])).toBeNull();
  });

  it("says the change and the range in points, as the design does", () => {
    const t: TrendPoint[] = [
      { date: "2026-12-01", score: 0.2709, low: 0.227, high: 0.318 },
      { date: "2026-12-15", score: 0.2465, low: 0.2309, high: 0.2659 },
    ];
    const s = trendSummary(t)!;
    expect(s.deltaPts).toBe(-2.4);
    expect([s.rangeFrom, s.rangeTo, s.rangeWord]).toEqual(["9 pts", "3.5 pts", "narrowed"]);
    expect(points(0.01)).toBe("1 pt");
  });

  it("draws the line, a closed band and the last point inside the box", () => {
    const t: TrendPoint[] = [0.27, 0.25, 0.26].map((score, i) => ({ date: `2026-12-0${i + 1}`, score, low: score - 0.03, high: score + 0.03 }));
    const p = sparkPaths(t, 260, 52);
    expect(p.line.startsWith("M")).toBe(true);
    expect(p.line.split("L")).toHaveLength(3);
    expect(p.band.endsWith("Z")).toBe(true);
    expect(p.lastX).toBeCloseTo(258, 5);
    expect(p.lastY).toBeGreaterThan(0);
    expect(p.lastY).toBeLessThan(52);
  });
});
