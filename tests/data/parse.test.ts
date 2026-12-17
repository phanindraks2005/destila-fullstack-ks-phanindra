import { describe, expect, it } from "vitest";
import { isValidDate, parseTable, parseValue } from "@/lib/data/parse";
import { parseCsvText } from "@/lib/data/csv";

describe("parseValue", () => {
  it("accepts real dates and rejects impossible ones", () => {
    expect(isValidDate("2026-12-15")).toBe(true);
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("15/12/2026")).toBe(false);
  });

  it("parses timestamps in 'YYYY-MM-DD HH:MM' (India time, kept as text)", () => {
    expect(parseValue("2026-07-20 14:00", "timestamp")).toEqual({ ok: true, value: "2026-07-20 14:00" });
    expect(parseValue("2026-07-20 25:00", "timestamp").ok).toBe(false);
  });

  it("rejects non-integers for int columns instead of rounding", () => {
    expect(parseValue("12.5", "int").ok).toBe(false);
    expect(parseValue("12", "int")).toEqual({ ok: true, value: 12 });
  });

  it("validates enum values", () => {
    expect(parseValue("draft", { enum: ["approved", "draft"] }).ok).toBe(true);
    expect(parseValue("Draft", { enum: ["approved", "draft"] }).ok).toBe(false);
  });
});

describe("parseTable", () => {
  const csv = [
    "receipt_id,po_line_id,gate_date,grn_date,qty",
    "GRN-1,L1,,2026-10-01,10", // empty optional gate_date -> null
    "GRN-2,L1,2026-10-01,,10", // empty required grn_date -> excluded
    "GRN-3,L1,2026-10-01,2026-10-02,ten", // bad number -> excluded
  ].join("\n");
  const spec = [
    { csv: "receipt_id", key: "receiptId", kind: "text" as const },
    { csv: "po_line_id", key: "poLineId", kind: "text" as const },
    { csv: "gate_date", key: "gateDate", kind: "date" as const, optional: true },
    { csv: "grn_date", key: "grnDate", kind: "date" as const },
    { csv: "qty", key: "qty", kind: "int" as const },
  ];

  it("turns empty optional values into null and keeps the line number", () => {
    const out = parseTable<Record<string, unknown>>("receipts", parseCsvText(csv), spec, "receipt_id");
    expect(out.rows).toEqual([{ sourceLine: 2, receiptId: "GRN-1", poLineId: "L1", gateDate: null, grnDate: "2026-10-01", qty: 10 }]);
  });

  it("excludes unreadable rows and logs the raw row, never guessing", () => {
    const out = parseTable("receipts", parseCsvText(csv), spec, "receipt_id");
    expect(out.issues.map((i) => i.rowRef)).toEqual(["GRN-2 (line 3)", "GRN-3 (line 4)"]);
    expect(out.issues[0].details).toContain("grn_date is empty");
    expect(out.issues[1].details).toContain('"ten" is not a whole number');
    expect(out.issues[1].details).toContain("Raw row");
  });

  it("throws when a whole column is missing (wrong file, not a data issue)", () => {
    const bad = parseCsvText("receipt_id,qty\nGRN-1,5");
    expect(() => parseTable("receipts", bad, spec)).toThrow(/missing column/);
  });
});
