import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanAll, type RawTables } from "@/lib/data/clean";
import { parseCsvText } from "@/lib/data/csv";
import { readAllTables } from "@/lib/data/load";
import type { Issue } from "@/lib/data/types";

/** A tiny, hand-made factory with one example of each problem we care about. */
function fixture(): RawTables {
  const t = (lines: string[]) => parseCsvText(lines.join("\n"));
  return {
    customers: t(["customer_id,name,segment", "C1,Acme,Retail"]),
    vendors: t(["vendor_id,name,country,lane", "V1,Glassco,India,Domestic"]),
    people: t([
      "person_id,name,department,role",
      "P1,Sam,Sales,Salesperson", "P2,Bea,Procurement,Buyer", "P3,Quinn,Quality,IQC inspector",
    ]),
    products: t([
      "product_code,name,type,category,uom",
      "FG1,Chimney,FG,Chimney,pcs", "FG2,Hob,FG,Hob,pcs", "RM1,Glass,RM,Glass,pcs", "RM2,Screw,RM,Fasteners,pcs",
    ]),
    bom: t([
      "fg_code,rm_code,qty_per_fg,bom_version,bom_status",
      "FG1,RM1,1,1,approved", "FG1,RM2,4,1,pending", "FG2,RM1,1,1,approved",
    ]),
    salesOrders: t([
      "so_id,customer_id,created_at,due_date,salesperson_id,status",
      "SO1,C1,2026-10-01 10:00,2026-11-30,P1,confirmed",
      "SO2,C1,2026-10-01 10:00,2026-11-30,P1,cancelled",
    ]),
    salesOrderLines: t(["so_line_id,so_id,fg_code,qty,unit_price", "SO1-L1,SO1,FG1,100,5000", "SO2-L1,SO2,FG1,50,5000"]),
    productionPlan: t([
      "plan_line_id,plan_version,plan_status,build_date,so_id,fg_code,planned_qty",
      "PL1,2026-11 final,final,2026-11-10,SO1,FG1,100",
      "PL2,2026-11 final,final,2026-11-11,SO1,FG2,20", // FG2 is not on SO1
      "PL3,2026-11 final,final,2026-11-12,SO2,FG1,50", // SO2 is cancelled
    ]),
    productionActuals: t([
      "build_date,so_id,fg_code,built_qty",
      "2026-11-10,SO1,FG1,40", "2026-11-10,SO1,FG1,40", "2026-11-10,SO1,FG1,25",
    ]),
    purchaseOrders: t([
      "po_id,vendor_id,buyer_id,so_id,created_at,approved_at,currency,status",
      "PO1,V1,P2,SO1,2026-10-02 09:00,2026-10-05 12:00,INR,approved",
      "PO2,V1,P2,SO1,2026-10-02 09:00,,USD,draft",
    ]),
    purchaseOrderLines: t([
      "po_line_id,po_id,rm_code,qty,unit_price,promised_date,qty_received",
      "PO1-1,PO1,RM1,100,500,2026-10-20,100",
      "PO2-1,PO2,RM2,400,2,2026-10-25,0",
      "PO1-1,PO1,RM1,100,500,2026-10-20,100", // exact repeat of the id
    ]),
    receipts: t([
      "receipt_id,po_line_id,gate_date,grn_date,qty",
      "GRN-01,PO1-1,2026-10-21,2026-10-20,60", // gate after GRN: impossible
      "GRN-02,PO1-1,,2026-10-25,40", // no gate date; also no QC yet
      "GRN-04,NOPE,2026-10-25,2026-10-25,5", // unknown PO line; GRN-03 missing from sequence
    ]),
    qualityChecks: t(["receipt_id,checked_at,qty_passed,qty_rejected,checked_by", "GRN-01,2026-10-21 10:00,55,5,P3"]),
    inventorySnapshots: t([
      "snapshot_date,rm_code,so_id,qty_usable",
      "2026-11-02,RM1,SO1,55", "2026-11-02,RM2,,1000",
    ]),
    valueChainInbox: t([
      "customer,so_id,so_due_date,so_value,fg_code,fg_name,build_date,planned_qty,value_at_risk,rm_code,rm_name,qty_needed,qty_usable,stage,owner,days_in_stage,root_cause,severity,vendor,po_id",
      "Acme,SO1,2026-11-30,500000,FG2,Hob,2026-11-11,20,,RM1,Glass,20,0,PO not raised,Bea,3,No PO for this order,Critical,,",
    ]),
  };
}

const byType = (issues: Issue[], type: string) => issues.filter((i) => i.issueType === type);

describe("cleanAll on a hand-made fixture", () => {
  const { tables, issues } = cleanAll(fixture());

  it("keeps an identical build row but marks it as a suspected duplicate", () => {
    expect(tables.productionActuals.map((r) => [r.builtQty, r.suspectedDuplicate])).toEqual([[40, false], [40, true], [25, false]]);
    expect(byType(issues, "suspected_duplicate_build")).toHaveLength(1);
  });

  it("drops the repeated PO line id and logs it", () => {
    expect(tables.purchaseOrderLines).toHaveLength(2);
    expect(byType(issues, "duplicate_key")[0].rowRef).toBe("PO1-1 (line 4)");
  });

  it("nulls an impossible gate date and keeps the original in the issue", () => {
    const grn1 = tables.receipts.find((r) => r.receiptId === "GRN-01")!;
    expect(grn1.gateDate).toBeNull();
    const i = byType(issues, "receipt_gate_after_grn")[0];
    expect(i.details).toContain("2026-10-21");
    expect(i.actionTaken).toContain("original value 2026-10-21");
  });

  it("keeps receipts with no gate date and flags them", () => {
    expect(tables.receipts.find((r) => r.receiptId === "GRN-02")?.gateDate).toBeNull();
    expect(byType(issues, "receipt_missing_gate_date").map((i) => i.rowRef)).toEqual(["GRN-02 (line 3)"]);
  });

  it("excludes a receipt for an unknown PO line, and spots the missing GRN number", () => {
    expect(tables.receipts.map((r) => r.receiptId)).toEqual(["GRN-01", "GRN-02"]);
    expect(byType(issues, "unknown_reference")[0].rowRef).toBe("GRN-04 (line 4)");
    // GRN-04 is excluded, so the highest loaded number is 02: no gap among loaded rows.
    expect(byType(issues, "receipt_id_gap")).toHaveLength(0);
  });

  it("flags receipts still waiting for a quality check", () => {
    expect(byType(issues, "receipt_without_qc").map((i) => i.rowRef)).toEqual(["GRN-02 (line 3)"]);
  });

  it("keeps an unapproved PO with approved_at = NULL and says so", () => {
    expect(tables.purchaseOrders.find((p) => p.poId === "PO2")?.approvedAt).toBeNull();
    expect(byType(issues, "po_not_approved").map((i) => i.rowRef)).toEqual(["PO2 (line 3)"]);
  });

  it("flags plan lines with no order line and plan lines on cancelled orders, but keeps them", () => {
    expect(tables.productionPlan).toHaveLength(3);
    expect(byType(issues, "plan_without_so_line").map((i) => i.rowRef)).toEqual(["PL2 (line 3)"]);
    expect(byType(issues, "plan_on_cancelled_so").map((i) => i.rowRef)).toEqual(["PL3 (line 4)"]);
  });

  it("documents free stock as one table-level note", () => {
    const free = byType(issues, "free_stock");
    expect(free).toHaveLength(1);
    expect(free[0].rowRef).toBeNull();
    expect(tables.inventorySnapshots.find((r) => r.rmCode === "RM2")?.soId).toBeNull();
  });

  it("flags pending BOM lines and the inbox row with no value at risk", () => {
    expect(byType(issues, "bom_pending")).toHaveLength(1);
    expect(byType(issues, "inbox_missing_value_at_risk")[0].details).toContain("not on SO1");
  });

  it("accounts for every input row: loaded + excluded-with-an-issue = rows in file", () => {
    const raw = fixture();
    const excludingRules = new Set(["invalid_value", "exact_duplicate_row", "duplicate_key", "conflicting_duplicate_key", "unknown_reference", "qty_out_of_range", "product_type_mismatch"]);
    const excluded = issues.filter((i) => excludingRules.has(i.issueType)).length;
    const rowsIn = Object.values(raw).reduce((a, rows) => a + rows.length, 0);
    const rowsOut = Object.values(tables).reduce((a, rows) => a + rows.length, 0);
    expect(rowsOut + excluded).toBe(rowsIn);
  });
});

// Golden numbers on the real take-home data, verified by hand while profiling.
// Skipped automatically when data/ is not present (it is not in git).
const DATA_DIR = "data";
describe.skipIf(!existsSync(`${DATA_DIR}/tables`))("cleanAll on the real data", () => {
  const raw = readAllTables(DATA_DIR);
  const { tables, issues } = cleanAll(raw);
  const count = (type: string) => byType(issues, type).length;

  it("finds the known problems", () => {
    expect(count("suspected_duplicate_build")).toBe(44);
    expect(count("duplicate_key")).toBe(5);
    expect(count("receipt_missing_gate_date")).toBe(346);
    expect(count("receipt_gate_after_grn")).toBe(6);
    expect(count("po_not_approved")).toBe(65);
    expect(count("receipt_without_qc")).toBe(24);
    expect(count("receipt_id_gap")).toBe(9);
    expect(count("bom_pending")).toBe(32);
    expect(count("plan_without_so_line")).toBe(4);
    expect(count("plan_on_cancelled_so")).toBe(3);
  });

  it("November built qty: 14,670 as filed, 12,210 without the suspected duplicates", () => {
    const nov = (rows: { buildDate: string; builtQty: number; suspectedDuplicate?: boolean }[]) =>
      rows.filter((r) => r.buildDate.startsWith("2026-11") && !r.suspectedDuplicate).reduce((a, r) => a + r.builtQty, 0);
    const rawNov = raw.productionActuals
      .filter((r) => r.values.build_date.startsWith("2026-11"))
      .reduce((a, r) => a + Number(r.values.built_qty), 0);
    expect(rawNov).toBe(14670);
    expect(nov(tables.productionActuals)).toBe(12210);
  });

  it("only PO lines lose rows (actuals keep all 325, 44 marked)", () => {
    expect(tables.productionActuals).toHaveLength(325);
    expect(tables.purchaseOrderLines).toHaveLength(2159);
    expect(tables.receipts).toHaveLength(2196);
    expect(tables.inventorySnapshots).toHaveLength(14512);
  });
});
