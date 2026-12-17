import { describe, expect, it } from "vitest";
import { prepare, scoreOf, whatIf } from "@/lib/engine";
import { learnExecution } from "@/lib/engine/execution";
import { scenario, simulate } from "@/lib/engine/simulate";
import { withDefaults } from "@/lib/engine/params";
import { toDay } from "@/lib/engine/dates";
import type { EngineData } from "@/lib/engine/types";
import { AS_OF, MONTH, base, withOrder, withPo, withStock } from "./fixture";

const novDay = (d: number) => `2026-11-${String(d).padStart(2, "0")}`;

describe("build lag", () => {
  // FG2 = 1 x RM-C. The only supply is a PO; what-if forces it to arrive usable on a date.
  let d = withOrder(base(), "SO-1", "FG2", 500, [{ id: "Q1", date: "2026-12-20", qty: 50 }]);
  d = withPo(d, "PO-9", "SO-1", [{ rm: "RM-C", qty: 50, promised: "2026-12-30" }]);
  const arrives = (date: string, lag: number) =>
    whatIf(prepare(d, AS_OF, MONTH, { buildLagDays: lag, executionFactor: 1 }), [{ kind: "partArrives", rmCode: "RM-C", date }]).after.expectedUnits;

  it("parts usable on the build date are on time only with no lag", () => {
    expect(arrives("2026-12-20", 0)).toBe(50);
    expect(arrives("2026-12-20", 1)).toBe(0);
  });

  it("with a 1-day lag, parts must be usable the day before", () => {
    expect(arrives("2026-12-19", 1)).toBe(50);
    expect(arrives("2026-12-19", 2)).toBe(0);
  });

  it("a late build still counts by month end", () => {
    const p = prepare(d, AS_OF, MONTH, { buildLagDays: 1, executionFactor: 1 });
    const sims = simulate(p.ctx, scenario({ forcedLine: new Map([["PO-9-1", { day: toDay("2026-12-20"), usable: true }]]) }));
    const sim = sims.get("SO-1")!;
    expect(Math.max(...sim.onTime[0])).toBe(0); // built on the 21st: late
    expect(Math.min(...sim.byMonthEnd[0])).toBe(50); // but within December
  });
});

describe("on-time rate", () => {
  // Fully buildable from stock: only execution can make it late.
  let d = withOrder(base(), "SO-1", "FG2", 500, [{ id: "Q1", date: "2026-12-20", qty: 50 }]);
  d = withStock(d, "SO-1", "RM-C", 50);

  it("a line either makes its date or slips as a whole (default)", () => {
    const line = scoreOf(prepare(d, AS_OF, MONTH, { buildLagDays: 0, executionFactor: 0.8 })).lines[0];
    expect(line.expectedUnits / 50).toBeGreaterThan(0.75);
    expect(line.expectedUnits / 50).toBeLessThan(0.85);
    expect(line.unitsRange).toEqual({ p10: 0, p90: 50 });
    expect(line.expectedByMonthEnd).toBe(50); // slipped lines are still built this month
  });

  it("'scale' (rejected) trims every run instead", () => {
    const line = scoreOf(prepare(d, AS_OF, MONTH, { buildLagDays: 0, executionFactor: 0.8, slipMode: "scale" })).lines[0];
    expect(line.expectedUnits).toBeCloseTo(40, 9);
    expect(line.unitsRange).toEqual({ p10: 40, p90: 40 });
  });
});

describe("learning the execution model from past builds only", () => {
  // SO-L: parts pass QC ON each line's date (parts late), and the build follows 2 days later.
  // SO-E: parts were in stock weeks early; 8 of 10 lines built on their date, 2 a day late.
  function history(): EngineData {
    let d = base();
    d = withOrder(d, "SO-L", "FG2", 100, Array.from({ length: 10 }, (_, k) => ({ id: `L${k}`, date: novDay(1 + k), qty: 10 })));
    d = withPo(d, "PO-L", "SO-L", Array.from({ length: 10 }, (_, k) => ({ rm: "RM-C", qty: 10, promised: novDay(1 + k) })), { createdAt: "2026-10-20", approvedAt: "2026-10-21" });
    d = withOrder(d, "SO-E", "FG2", 100, Array.from({ length: 10 }, (_, k) => ({ id: `E${k}`, date: novDay(15 + k), qty: 10 })));
    d = withPo(d, "PO-E", "SO-E", [{ rm: "RM-C", qty: 100, promised: "2026-10-24" }], { createdAt: "2026-10-10", approvedAt: "2026-10-11" });
    return {
      ...d,
      receipts: [
        ...d.receipts,
        ...Array.from({ length: 10 }, (_, k) => ({ receiptId: `R-L${k}`, poLineId: `PO-L-${k + 1}`, grnDate: novDay(1 + k), qty: 10 })),
        { receiptId: "R-E", poLineId: "PO-E-1", grnDate: "2026-10-24", qty: 100 },
      ],
      qualityChecks: [
        ...d.qualityChecks,
        ...Array.from({ length: 10 }, (_, k) => ({ receiptId: `R-L${k}`, checkedAt: novDay(1 + k), qtyPassed: 10, qtyRejected: 0, checkedBy: "P3" })),
        { receiptId: "R-E", checkedAt: "2026-10-25", qtyPassed: 100, qtyRejected: 0, checkedBy: "P3" },
      ],
      productionActuals: [
        ...Array.from({ length: 10 }, (_, k) => ({ buildDate: novDay(3 + k), soId: "SO-L", fgCode: "FG2", builtQty: 10, suspectedDuplicate: false })),
        ...Array.from({ length: 10 }, (_, k) => ({ buildDate: novDay(15 + k + (k >= 8 ? 1 : 0)), soId: "SO-E", fgCode: "FG2", builtQty: 10, suspectedDuplicate: false })),
      ],
    };
  }

  it("learns a 2-day lag and an 80% on-time rate from those builds", () => {
    const e = learnExecution(history(), toDay("2026-12-01"), withDefaults());
    expect(e.source).toEqual({ lag: "history", rate: "history", capacity: "off" });
    expect(e.lagValues).toEqual(Array(10).fill(2));
    expect(e.lagDays).toBe(2);
    expect(e.onTimeRate).toBeCloseTo(0.8, 10);
    expect(e.evidence).toEqual({ builds: 20, lagBuilds: 10, rateBuilds: 10 });
  });

  it("uses only builds before the date, and the October priors when there are none", () => {
    const none = learnExecution(history(), toDay("2026-11-01"), withDefaults());
    expect(none.source.lag).toBe("prior");
    expect(none.lagDays).toBe(1);
    expect(none.onTimeRate).toBe(0.94);
    // half of SO-L's builds are known on 8 Nov: too few to learn from
    expect(learnExecution(history(), toDay("2026-11-08"), withDefaults()).source.lag).toBe("prior");
  });
});

describe("no inventory snapshot yet", () => {
  // FG3 needs RM-C plus a consumable RM-K that is never bought on a PO.
  const withConsumable = (d: EngineData): EngineData => ({
    ...d,
    products: [...d.products, { productCode: "FG3", name: "Hob 3", type: "FG" }, { productCode: "RM-K", name: "Screws", type: "RM" }],
    bom: [...d.bom, { fgCode: "FG3", rmCode: "RM-C", qtyPerFg: 1, bomStatus: "approved" }, { fgCode: "FG3", rmCode: "RM-K", qtyPerFg: 4, bomStatus: "approved" }],
  });
  let d = withConsumable(withOrder(base(), "SO-1", "FG3", 500, [{ id: "K1", date: "2026-12-20", qty: 20 }]));
  // RM-C for SO-1 arrived and passed QC in November, so it is in the stock ledger
  d = withPo(d, "PO-C", "SO-1", [{ rm: "RM-C", qty: 20, promised: "2026-11-10" }], { createdAt: "2026-11-01", approvedAt: "2026-11-02" });
  d = { ...d, receipts: [...d.receipts, { receiptId: "R-C", poLineId: "PO-C-1", grnDate: "2026-11-10", qty: 20 }], qualityChecks: [...d.qualityChecks, { receiptId: "R-C", checkedAt: "2026-11-11", qtyPassed: 20, qtyRejected: 0, checkedBy: "P3" }] };
  const PARTS_ONLY = { buildLagDays: 0, executionFactor: 1, assumeMissingPoRaisedToday: false } as const;

  it("treats never-purchased parts as bulk consumables", () => {
    const p = prepare(d, AS_OF, MONTH, PARTS_ONLY);
    expect(p.s.stockInfo.assumedConsumables).toEqual(["RM-K"]);
    expect(scoreOf(p).tree.expectedUnits).toBe(20);
  });

  it("once a snapshot exists, the snapshot decides", () => {
    const snap = withStock(d, null, "RM-A", 1000); // a snapshot without RM-K
    const p = prepare(snap, AS_OF, MONTH, PARTS_ONLY);
    expect(p.s.stockInfo.assumedConsumables).toEqual([]);
    expect(scoreOf(p).tree.expectedUnits).toBe(0);
  });
});
