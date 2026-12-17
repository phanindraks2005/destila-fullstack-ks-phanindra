import { describe, expect, it } from "vitest";
import {
  dedupeByKey,
  dedupeExactRows,
  dropQtyOutOfRange,
  dropUnknownReferences,
  RULES,
} from "@/lib/data/rules";

type Build = { sourceLine: number; buildDate: string; soId: string; builtQty: number };
const build = (sourceLine: number, builtQty: number, buildDate = "2026-11-05"): Build => ({
  sourceLine, buildDate, soId: "SO-1", builtQty,
});

describe("dedupeExactRows", () => {
  it("keeps the first copy and logs every extra copy", () => {
    const rows = [build(2, 100), build(3, 100), build(4, 100), build(5, 50)];
    const out = dedupeExactRows("production_actuals", rows, (r) => `${r.builtQty}`);

    expect(out.rows.map((r) => r.sourceLine)).toEqual([2, 5]);
    expect(out.issues).toHaveLength(2);
    expect(out.issues.every((i) => i.issueType === "exact_duplicate_row")).toBe(true);
    expect(out.issues[0].details).toContain("Identical to line 2");
    expect(out.issues[0].rowRef).toBe("line 3");
  });

  it("does not treat same day + order with a different qty as a duplicate", () => {
    const out = dedupeExactRows("production_actuals", [build(2, 100), build(3, 150)], () => "");
    expect(out.rows).toHaveLength(2);
    expect(out.issues).toHaveLength(0);
  });

  it("ignores the source line when comparing", () => {
    const out = dedupeExactRows("t", [build(10, 1), build(99, 1)], () => "");
    expect(out.rows).toHaveLength(1);
  });

  it("never loses quantity silently: kept + logged rows add back to the input", () => {
    const rows = [build(2, 100), build(3, 100), build(4, 70)];
    const out = dedupeExactRows("t", rows, () => "");
    expect(out.rows.length + out.issues.length).toBe(rows.length);
  });
});

describe("dedupeByKey", () => {
  type Line = { sourceLine: number; poLineId: string; qty: number };
  const key = (r: Line) => r.poLineId;

  it("drops an identical repeat as duplicate_key", () => {
    const out = dedupeByKey<Line>("purchase_order_lines",
      [{ sourceLine: 2, poLineId: "A", qty: 5 }, { sourceLine: 9, poLineId: "A", qty: 5 }], "po_line_id", key);
    expect(out.rows).toHaveLength(1);
    expect(out.issues[0].issueType).toBe("duplicate_key");
    expect(out.issues[0].rowRef).toBe("A (line 9)");
  });

  it("keeps the first and logs both versions when the repeat disagrees", () => {
    const out = dedupeByKey<Line>("purchase_order_lines",
      [{ sourceLine: 2, poLineId: "A", qty: 5 }, { sourceLine: 9, poLineId: "A", qty: 7 }], "po_line_id", key);
    expect(out.rows).toEqual([{ sourceLine: 2, poLineId: "A", qty: 5 }]);
    expect(out.issues[0].issueType).toBe("conflicting_duplicate_key");
    expect(out.issues[0].details).toContain('"qty":5');
    expect(out.issues[0].details).toContain('"qty":7');
  });
});

describe("dropUnknownReferences", () => {
  type Rc = { sourceLine: number; receiptId: string; poLineId: string | null };
  it("excludes dangling links, allows NULL, and logs each exclusion", () => {
    const rows: Rc[] = [
      { sourceLine: 2, receiptId: "R1", poLineId: "L1" },
      { sourceLine: 3, receiptId: "R2", poLineId: "NOPE" },
      { sourceLine: 4, receiptId: "R3", poLineId: null },
    ];
    const out = dropUnknownReferences("receipts", rows, "poLineId", new Set(["L1"]), "purchase_order_lines", (r) => r.receiptId);
    expect(out.rows.map((r) => r.receiptId)).toEqual(["R1", "R3"]);
    expect(out.issues).toHaveLength(1);
    expect(out.issues[0]).toMatchObject({ issueType: "unknown_reference", rowRef: "R2 (line 3)", severity: "error" });
  });
});

describe("dropQtyOutOfRange", () => {
  type Q = { sourceLine: number; qty: number };
  it("min 1 rejects zero and negatives", () => {
    const out = dropQtyOutOfRange<Q>("t", [{ sourceLine: 2, qty: 0 }, { sourceLine: 3, qty: -4 }, { sourceLine: 4, qty: 1 }], "qty", 1, () => undefined);
    expect(out.rows).toEqual([{ sourceLine: 4, qty: 1 }]);
    expect(out.issues).toHaveLength(2);
  });
  it("min 0 allows zero stock", () => {
    const out = dropQtyOutOfRange<Q>("t", [{ sourceLine: 2, qty: 0 }], "qty", 0, () => undefined);
    expect(out.rows).toHaveLength(1);
  });
});

describe("rule book", () => {
  it("every rule has a severity and a plain description", () => {
    for (const [id, rule] of Object.entries(RULES)) {
      expect(["info", "warning", "error"], id).toContain(rule.severity);
      expect(rule.checks.length, id).toBeGreaterThan(10);
    }
  });
});
