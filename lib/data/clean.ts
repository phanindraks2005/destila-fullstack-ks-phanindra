/**
 * cleanAll(): raw CSV rows in -> clean typed rows + a full list of data issues out.
 *
 * Pure function: no file or database access, so every rule can be unit-tested.
 * Tables are processed parent-first so reference checks can use the cleaned parents.
 *
 * Policy (applies to every rule below):
 *  - A row is only EXCLUDED when it cannot be used at all: unreadable required value,
 *    exact duplicate, duplicate id, dangling reference, impossible quantity.
 *  - A value is only CHANGED when it is impossible (gate date after GRN date -> NULL).
 *  - Everything else is KEPT and FLAGGED, so the score engine can decide what to do.
 *  - Every exclusion, change and flag writes an Issue. Nothing is silent.
 */
import * as s from "../db/schema";
import type { Issue, RawRow } from "./types";
import { parseTable, type ColKind, type ColSpec } from "./parse";
import {
  issue,
  rowRef,
  dedupeExactRows,
  dedupeByKey,
  dropUnknownReferences,
  dropQtyOutOfRange,
} from "./rules";
import { DATA_TODAY, PRICE_OUTLIER_FACTOR } from "./constants";

// ---------------------------------------------------------------------------------
// Files and row types
// ---------------------------------------------------------------------------------

/** CSV file for every table, relative to the data/ folder. */
export const TABLE_FILES = {
  customers: "tables/customers.csv",
  vendors: "tables/vendors.csv",
  people: "tables/people.csv",
  products: "tables/products.csv",
  bom: "tables/bom.csv",
  salesOrders: "tables/sales_orders.csv",
  salesOrderLines: "tables/sales_order_lines.csv",
  productionPlan: "tables/production_plan.csv",
  productionActuals: "tables/production_actuals.csv",
  purchaseOrders: "tables/purchase_orders.csv",
  purchaseOrderLines: "tables/purchase_order_lines.csv",
  receipts: "tables/receipts.csv",
  qualityChecks: "tables/quality_checks.csv",
  inventorySnapshots: "tables/inventory_snapshots.csv",
  valueChainInbox: "bonus/value_chain_inbox.csv",
} as const;

export type TableName = keyof typeof TABLE_FILES;
export type RawTables = Record<TableName, RawRow[]>;

/** Database table name for each key (what appears in data_issues.table_name). */
export const DB_TABLE: Record<TableName, string> = {
  customers: "customers",
  vendors: "vendors",
  people: "people",
  products: "products",
  bom: "bom",
  salesOrders: "sales_orders",
  salesOrderLines: "sales_order_lines",
  productionPlan: "production_plan",
  productionActuals: "production_actuals",
  purchaseOrders: "purchase_orders",
  purchaseOrderLines: "purchase_order_lines",
  receipts: "receipts",
  qualityChecks: "quality_checks",
  inventorySnapshots: "inventory_snapshots",
  valueChainInbox: "value_chain_inbox",
};

type Customer = typeof s.customers.$inferInsert;
type Vendor = typeof s.vendors.$inferInsert;
type Person = typeof s.people.$inferInsert;
type Product = typeof s.products.$inferInsert;
type BomLine = typeof s.bom.$inferInsert;
type SalesOrder = typeof s.salesOrders.$inferInsert;
type SalesOrderLine = typeof s.salesOrderLines.$inferInsert;
type PlanLine = typeof s.productionPlan.$inferInsert;
type Actual = typeof s.productionActuals.$inferInsert;
type PurchaseOrder = typeof s.purchaseOrders.$inferInsert;
type PurchaseOrderLine = typeof s.purchaseOrderLines.$inferInsert;
type Receipt = typeof s.receipts.$inferInsert;
type QualityCheck = typeof s.qualityChecks.$inferInsert;
type InventoryRow = typeof s.inventorySnapshots.$inferInsert;
type InboxRow = typeof s.valueChainInbox.$inferInsert;

export interface CleanTables {
  customers: Customer[];
  vendors: Vendor[];
  people: Person[];
  products: Product[];
  bom: BomLine[];
  salesOrders: SalesOrder[];
  salesOrderLines: SalesOrderLine[];
  productionPlan: PlanLine[];
  productionActuals: Actual[];
  purchaseOrders: PurchaseOrder[];
  purchaseOrderLines: PurchaseOrderLine[];
  receipts: Receipt[];
  qualityChecks: QualityCheck[];
  inventorySnapshots: InventoryRow[];
  valueChainInbox: InboxRow[];
}

export interface CleanResult {
  tables: CleanTables;
  issues: Issue[];
}

// ---------------------------------------------------------------------------------
// Column specs (CSV header -> typed property). Key = camelCase of the header.
// ---------------------------------------------------------------------------------

const camel = (h: string) => h.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const col = (csv: string, kind: ColKind, optional = false): ColSpec => ({ csv, key: camel(csv), kind, optional });
const oneOf = (values: readonly string[]): ColKind => ({ enum: values });

const SPECS: Record<TableName, ColSpec[]> = {
  customers: [col("customer_id", "text"), col("name", "text"), col("segment", "text")],
  vendors: [col("vendor_id", "text"), col("name", "text"), col("country", "text"), col("lane", oneOf(s.vendorLane.enumValues))],
  people: [col("person_id", "text"), col("name", "text"), col("department", "text"), col("role", "text")],
  products: [
    // CSV header is product_code / type, same as the schema.
    col("product_code", "text"), col("name", "text"), col("type", oneOf(s.productType.enumValues)),
    col("category", "text"), col("uom", "text"),
  ],
  bom: [
    col("fg_code", "text"), col("rm_code", "text"), col("qty_per_fg", "int"),
    col("bom_version", "int"), col("bom_status", oneOf(s.bomStatus.enumValues)),
  ],
  salesOrders: [
    col("so_id", "text"), col("customer_id", "text"), col("created_at", "timestamp"),
    col("due_date", "date"), col("salesperson_id", "text"), col("status", oneOf(s.soStatus.enumValues)),
  ],
  salesOrderLines: [
    col("so_line_id", "text"), col("so_id", "text"), col("fg_code", "text"),
    col("qty", "int"), col("unit_price", "decimal"),
  ],
  productionPlan: [
    col("plan_line_id", "text"), col("plan_version", "text"), col("plan_status", oneOf(s.planStatus.enumValues)),
    col("build_date", "date"), col("so_id", "text"), col("fg_code", "text"), col("planned_qty", "int"),
  ],
  productionActuals: [col("build_date", "date"), col("so_id", "text"), col("fg_code", "text"), col("built_qty", "int")],
  purchaseOrders: [
    col("po_id", "text"), col("vendor_id", "text"), col("buyer_id", "text"), col("so_id", "text"),
    col("created_at", "timestamp"), col("approved_at", "timestamp", true),
    col("currency", oneOf(s.currency.enumValues)), col("status", oneOf(s.poStatus.enumValues)),
  ],
  purchaseOrderLines: [
    col("po_line_id", "text"), col("po_id", "text"), col("rm_code", "text"), col("qty", "int"),
    col("unit_price", "decimal"), col("promised_date", "date"), col("qty_received", "int"),
  ],
  receipts: [
    col("receipt_id", "text"), col("po_line_id", "text"), col("gate_date", "date", true),
    col("grn_date", "date"), col("qty", "int"),
  ],
  qualityChecks: [
    col("receipt_id", "text"), col("checked_at", "timestamp"), col("qty_passed", "int"),
    col("qty_rejected", "int"), col("checked_by", "text"),
  ],
  inventorySnapshots: [
    col("snapshot_date", "date"), col("rm_code", "text"), col("so_id", "text", true), col("qty_usable", "int"),
  ],
  valueChainInbox: [
    col("customer", "text"), col("so_id", "text"), col("so_due_date", "date"), col("so_value", "decimal"),
    col("fg_code", "text"), col("fg_name", "text"), col("build_date", "date"), col("planned_qty", "int"),
    col("value_at_risk", "decimal", true), col("rm_code", "text"), col("rm_name", "text"),
    col("qty_needed", "int"), col("qty_usable", "int"), col("stage", oneOf(s.inboxStage.enumValues)),
    col("owner", "text"), col("days_in_stage", "int"), col("root_cause", "text"),
    col("severity", oneOf(s.inboxSeverity.enumValues)), col("vendor", "text", true), col("po_id", "text", true),
  ],
};

/** Natural key column used in row references, per table. */
const KEY_COL: Partial<Record<TableName, string>> = {
  customers: "customer_id",
  vendors: "vendor_id",
  people: "person_id",
  products: "product_code",
  salesOrders: "so_id",
  salesOrderLines: "so_line_id",
  productionPlan: "plan_line_id",
  purchaseOrders: "po_id",
  purchaseOrderLines: "po_line_id",
  receipts: "receipt_id",
  qualityChecks: "receipt_id",
};

// ---------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------

/** Collects issues from every step. `keep` returns the rows that survived a step. */
class IssueLog {
  readonly all: Issue[] = [];
  keep<T>(step: { rows: T[]; issues: Issue[] }): T[] {
    this.all.push(...step.issues);
    return step.rows;
  }
  add(i: Issue): void {
    this.all.push(i);
  }
}

const dateOf = (ts: string) => ts.slice(0, 10);
const ids = <T>(rows: T[], f: (r: T) => string) => new Set(rows.map(f));
const fmt = (n: number) => n.toLocaleString("en-IN");

function median(values: number[]): number {
  const v = [...values].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

/** Short list for table-level messages: "A, B, C (+12 more)". */
function sample(values: string[], max = 10): string {
  const head = values.slice(0, max).join(", ");
  return values.length > max ? `${head} (+${values.length - max} more)` : head;
}

/** Flag (keep) rows whose event date is after the dataset's "today". */
function flagFuture<T extends { sourceLine: number }>(
  log: IssueLog, table: string, rows: T[], field: string, dateOfRow: (r: T) => string | null | undefined, keyOf: (r: T) => string | undefined,
) {
  for (const r of rows) {
    const d = dateOfRow(r);
    if (d && d > DATA_TODAY)
      log.add(issue("dated_after_today", table, rowRef(keyOf(r), r.sourceLine),
        `${field} ${d} is after today (${DATA_TODAY})`,
        "Kept; 'as of' scoring ignores events after the as-of date anyway"));
  }
}

/**
 * Mark (do not drop) production rows identical to an earlier row. The first copy stays
 * unmarked; each later copy gets suspectedDuplicate = true and an issue naming its twin.
 */
function markSuspectedDuplicates(log: IssueLog, rows: Actual[]): Actual[] {
  const firstLine = new Map<string, number>();
  return rows.map((r) => {
    const key = `${r.buildDate}|${r.soId}|${r.fgCode}|${r.builtQty}`;
    const first = firstLine.get(key);
    if (first === undefined) {
      firstLine.set(key, r.sourceLine);
      return { ...r, suspectedDuplicate: false };
    }
    log.add(issue("suspected_duplicate_build", "production_actuals", rowRef(undefined, r.sourceLine),
      `Identical to line ${first}: ${r.buildDate} ${r.soId} ${r.fgCode} built ${r.builtQty}`,
      "Kept, marked suspected_duplicate = true. Stock snapshots show its parts were consumed, so the engine counts it by default"));
    return { ...r, suspectedDuplicate: true };
  });
}

// ---------------------------------------------------------------------------------
// The pipeline
// ---------------------------------------------------------------------------------

export function cleanAll(raw: RawTables): CleanResult {
  const log = new IssueLog();
  const parse = <T>(t: TableName) => log.keep(parseTable<T>(DB_TABLE[t], raw[t], SPECS[t], KEY_COL[t]));

  // ----- master data ---------------------------------------------------------------
  const customers = log.keep(dedupeByKey("customers", parse<Customer>("customers"), "customer_id", (r) => r.customerId));
  const vendorsAll = log.keep(dedupeByKey("vendors", parse<Vendor>("vendors"), "vendor_id", (r) => r.vendorId));
  const people = log.keep(dedupeByKey("people", parse<Person>("people"), "person_id", (r) => r.personId));
  const products = log.keep(dedupeByKey("products", parse<Product>("products"), "product_code", (r) => r.productCode));

  const productById = new Map(products.map((p) => [p.productCode, p]));
  const fgIds = ids(products.filter((p) => p.type === "FG"), (p) => p.productCode);
  const rmIds = ids(products.filter((p) => p.type === "RM"), (p) => p.productCode);
  const personById = new Map(people.map((p) => [p.personId, p]));

  /** Exclude rows whose code is a product of the wrong type (e.g. a part used as an FG). */
  function requireType<T extends { sourceLine: number }>(table: string, rows: T[], field: string, get: (r: T) => string, want: "FG" | "RM", keyOf: (r: T) => string | undefined): T[] {
    return rows.filter((r) => {
      const p = productById.get(get(r));
      if (!p || p.type === want) return true; // unknown codes are handled by the reference check
      log.add(issue("product_type_mismatch", table, rowRef(keyOf(r), r.sourceLine),
        `${field} ${get(r)} is a ${p.type} in products.csv, expected ${want}`, "Row excluded"));
      return false;
    });
  }

  /** Flag (keep) rows where a person acts outside their expected department. */
  function checkDepartment<T extends { sourceLine: number }>(table: string, rows: T[], field: string, get: (r: T) => string, dept: string, keyOf: (r: T) => string | undefined) {
    for (const r of rows) {
      const person = personById.get(get(r));
      if (person && person.department !== dept)
        log.add(issue("person_role_mismatch", table, rowRef(keyOf(r), r.sourceLine),
          `${field} ${person.personId} (${person.name}) is in ${person.department}, expected ${dept}`, "Kept; flagged"));
    }
  }

  // ----- BOM -----------------------------------------------------------------------
  let bom = parse<BomLine>("bom");
  const bomKey = (r: BomLine) => `${r.fgCode}/${r.rmCode}`;
  bom = log.keep(dropUnknownReferences("bom", bom, "fgCode", ids(products, (p) => p.productCode), "products", bomKey));
  bom = log.keep(dropUnknownReferences("bom", bom, "rmCode", ids(products, (p) => p.productCode), "products", bomKey));
  bom = requireType("bom", bom, "fg_code", (r) => r.fgCode, "FG", bomKey);
  bom = requireType("bom", bom, "rm_code", (r) => r.rmCode, "RM", bomKey);
  bom = log.keep(dropQtyOutOfRange("bom", bom, "qtyPerFg", 1, bomKey));
  bom = log.keep(dedupeByKey("bom", bom, "(fg_code, rm_code, bom_version)", (r) => `${bomKey(r)}/v${r.bomVersion}`));

  // Pending BOM lines: kept, flagged. Grouped per FG in the message because whole
  // products tend to be pending (new products still with NPD).
  const pendingByFg = new Map<string, number>();
  for (const r of bom) if (r.bomStatus === "pending") pendingByFg.set(r.fgCode, (pendingByFg.get(r.fgCode) ?? 0) + 1);
  const bomLinesByFg = new Map<string, number>();
  for (const r of bom) bomLinesByFg.set(r.fgCode, (bomLinesByFg.get(r.fgCode) ?? 0) + 1);
  for (const r of bom.filter((b) => b.bomStatus === "pending")) {
    log.add(issue("bom_pending", "bom", rowRef(bomKey(r), r.sourceLine),
      `BOM line for ${r.fgCode} is pending (${pendingByFg.get(r.fgCode)} of ${bomLinesByFg.get(r.fgCode)} lines of this product are pending)`,
      "Kept; flagged so the score can treat this product's part list as not final"));
  }
  for (const fg of fgIds) {
    if (!bomLinesByFg.has(fg))
      log.add(issue("fg_without_bom", "products", fg, `Finished good ${fg} has no BOM lines`, "Kept; its readiness cannot be computed"));
  }
  const rmsByFg = new Map<string, Set<string>>();
  for (const r of bom) {
    if (!rmsByFg.has(r.fgCode)) rmsByFg.set(r.fgCode, new Set());
    rmsByFg.get(r.fgCode)!.add(r.rmCode);
  }

  // ----- sales orders --------------------------------------------------------------
  let salesOrders = parse<SalesOrder>("salesOrders");
  const soKey = (r: SalesOrder) => r.soId;
  salesOrders = log.keep(dedupeByKey("sales_orders", salesOrders, "so_id", soKey));
  salesOrders = log.keep(dropUnknownReferences("sales_orders", salesOrders, "customerId", ids(customers, (c) => c.customerId), "customers", soKey));
  salesOrders = log.keep(dropUnknownReferences("sales_orders", salesOrders, "salespersonId", ids(people, (p) => p.personId), "people", soKey));
  checkDepartment("sales_orders", salesOrders, "salesperson_id", (r) => r.salespersonId, "Sales", soKey);
  for (const r of salesOrders) {
    if (r.dueDate < dateOf(r.createdAt))
      log.add(issue("so_due_before_created", "sales_orders", rowRef(r.soId, r.sourceLine),
        `due_date ${r.dueDate} is before created_at ${r.createdAt}`,
        "Kept as is; the order was effectively late from day one. Treated as due on due_date"));
    if (r.status === "cancelled")
      log.add(issue("so_cancelled", "sales_orders", rowRef(r.soId, r.sourceLine),
        "Order is cancelled; the file does not say when it was cancelled",
        "Kept; flagged. Plan lines for it are flagged too (plan_on_cancelled_so)"));
  }
  flagFuture(log, "sales_orders", salesOrders, "created_at", (r) => dateOf(r.createdAt), soKey);
  const soById = new Map(salesOrders.map((r) => [r.soId, r]));
  const soIds = new Set(soById.keys());

  let soLines = parse<SalesOrderLine>("salesOrderLines");
  const solKey = (r: SalesOrderLine) => r.soLineId;
  soLines = log.keep(dedupeByKey("sales_order_lines", soLines, "so_line_id", solKey));
  soLines = log.keep(dropUnknownReferences("sales_order_lines", soLines, "soId", soIds, "sales_orders", solKey));
  soLines = log.keep(dropUnknownReferences("sales_order_lines", soLines, "fgCode", ids(products, (p) => p.productCode), "products", solKey));
  soLines = requireType("sales_order_lines", soLines, "fg_code", (r) => r.fgCode, "FG", solKey);
  soLines = log.keep(dropQtyOutOfRange("sales_order_lines", soLines, "qty", 1, solKey));
  for (const r of soLines)
    if (r.unitPrice <= 0)
      log.add(issue("price_not_positive", "sales_order_lines", rowRef(r.soLineId, r.sourceLine), `unit_price = ${r.unitPrice}`, "Kept; value of this line shows as unknown"));
  const soLineByKey = new Map<string, SalesOrderLine>();
  for (const r of soLines) {
    const k = `${r.soId}/${r.fgCode}`;
    const prev = soLineByKey.get(k);
    if (prev)
      log.add(issue("so_line_duplicate_product", "sales_order_lines", rowRef(r.soLineId, r.sourceLine),
        `${r.fgCode} already on ${prev.soLineId} of ${r.soId}`, "Kept; quantities are added up per order + product"));
    else soLineByKey.set(k, r);
  }
  const soWithLines = ids(soLines, (r) => r.soId);
  for (const so of salesOrders)
    if (!soWithLines.has(so.soId))
      log.add(issue("so_without_lines", "sales_orders", rowRef(so.soId, so.sourceLine), "Order has no lines", "Kept; it has no products to build"));
  /** Ordered qty per order + product (summed, in case a product appears twice). */
  const soQty = new Map<string, number>();
  for (const r of soLines) soQty.set(`${r.soId}/${r.fgCode}`, (soQty.get(`${r.soId}/${r.fgCode}`) ?? 0) + r.qty);

  // ----- production plan -----------------------------------------------------------
  let plan = parse<PlanLine>("productionPlan");
  const planKey = (r: PlanLine) => r.planLineId;
  plan = log.keep(dedupeByKey("production_plan", plan, "plan_line_id", planKey));
  plan = log.keep(dropUnknownReferences("production_plan", plan, "soId", soIds, "sales_orders", planKey));
  plan = log.keep(dropUnknownReferences("production_plan", plan, "fgCode", ids(products, (p) => p.productCode), "products", planKey));
  plan = requireType("production_plan", plan, "fg_code", (r) => r.fgCode, "FG", planKey);
  plan = log.keep(dropQtyOutOfRange("production_plan", plan, "plannedQty", 1, planKey));

  let lateByPlan = 0;
  for (const r of plan) {
    const ref = rowRef(r.planLineId, r.sourceLine);
    const versionMonth = r.planVersion.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(versionMonth) && r.buildDate.slice(0, 7) !== versionMonth)
      log.add(issue("plan_month_mismatch", "production_plan", ref, `build_date ${r.buildDate} is outside plan version "${r.planVersion}"`, "Kept; the build date decides which month it counts in"));
    if (!soLineByKey.has(`${r.soId}/${r.fgCode}`)) {
      const onOrder = soLines.filter((l) => l.soId === r.soId).map((l) => l.fgCode);
      log.add(issue("plan_without_so_line", "production_plan", ref,
        `Plans ${r.plannedQty} x ${r.fgCode} for ${r.soId}, but ${r.soId} only orders ${onOrder.join(", ") || "nothing"}. No order price exists for this product`,
        "Kept in the plan (it is in the factory's final plan); its value shows as unknown, not zero"));
    }
    const so = soById.get(r.soId);
    if (so?.status === "cancelled")
      log.add(issue("plan_on_cancelled_so", "production_plan", ref,
        `${r.soId} is cancelled but still in plan "${r.planVersion}" (${r.plannedQty} x ${r.fgCode} on ${r.buildDate})`,
        "Kept and flagged; the score engine decides whether to count it (default: exclude from the plan it scores)"));
    if (so && r.buildDate > so.dueDate) lateByPlan++;
  }
  if (lateByPlan > 0)
    log.add(issue("plan_build_after_due", "production_plan", null,
      `${fmt(lateByPlan)} of ${fmt(plan.length)} plan lines are scheduled after their order's due date`,
      "Kept; this is a business signal (the plan itself is late), not a data error"));

  // Final plans should not add up to more than was ordered.
  const finalPlanned = new Map<string, number>();
  for (const r of plan.filter((p) => p.planStatus === "final"))
    finalPlanned.set(`${r.soId}/${r.fgCode}`, (finalPlanned.get(`${r.soId}/${r.fgCode}`) ?? 0) + r.plannedQty);
  for (const [k, planned] of finalPlanned) {
    const ordered = soQty.get(k);
    if (ordered !== undefined && planned > ordered)
      log.add(issue("plan_exceeds_so_qty", "production_plan", k,
        `Final plans total ${fmt(planned)} but the order line is for ${fmt(ordered)}`, "Kept; flagged"));
  }
  const plannedKeys = ids(plan, (r) => `${r.soId}/${r.fgCode}`);
  const unplannedLines = soLines.filter((l) => !plannedKeys.has(`${l.soId}/${l.fgCode}`));
  if (unplannedLines.length)
    log.add(issue("so_line_not_planned", "sales_order_lines", null,
      `${unplannedLines.length} of ${soLines.length} order lines are in no plan version: ${sample(unplannedLines.map((l) => l.soLineId))}`,
      "Kept; they are outside October-January planning (or not planned yet), so they are not scored"));

  // ----- production actuals --------------------------------------------------------
  let actuals = parse<Actual>("productionActuals");
  const actKey = () => undefined; // no natural key; row refs use the line number
  actuals = log.keep(dropUnknownReferences("production_actuals", actuals, "soId", soIds, "sales_orders", actKey));
  actuals = log.keep(dropUnknownReferences("production_actuals", actuals, "fgCode", ids(products, (p) => p.productCode), "products", actKey));
  actuals = log.keep(dropQtyOutOfRange("production_actuals", actuals, "builtQty", 1, actKey));
  // Fully identical rows (same day + order + product + qty) LOOK like double entry, but
  // the inventory ledger shows the parts for them were consumed (stock snapshots match
  // receipts minus builds in 99.7% of rows only when these rows are counted; 93.8% when
  // they are dropped). So they are KEPT and marked; the engine decides whether to count
  // them (parameter countSuspectedDuplicateBuilds). See docs/DECISIONS.md.
  actuals = markSuspectedDuplicates(log, actuals);
  flagFuture(log, "production_actuals", actuals, "build_date", (r) => r.buildDate, actKey);

  const plannedDays = ids(plan, (r) => `${r.buildDate}/${r.soId}/${r.fgCode}`);
  const builtTotal = new Map<string, number>();
  let offPlanDays = 0;
  for (const r of actuals) {
    const k = `${r.soId}/${r.fgCode}`;
    builtTotal.set(k, (builtTotal.get(k) ?? 0) + r.builtQty);
    if (!plannedKeys.has(k))
      log.add(issue("actual_without_plan", "production_actuals", rowRef(undefined, r.sourceLine),
        `${r.builtQty} x ${r.fgCode} built for ${r.soId} on ${r.buildDate}, but this was never planned`, "Kept; flagged"));
    else if (!plannedDays.has(`${r.buildDate}/${k}`)) offPlanDays++;
  }
  if (offPlanDays)
    log.add(issue("actual_on_unplanned_date", "production_actuals", null,
      `${offPlanDays} of ${actuals.length} builds happened on a day that order + product was not planned for (built early or late)`,
      "Kept; back-test compares plan vs built per order + product per month, not per exact day"));
  for (const [k, built] of builtTotal) {
    const ordered = soQty.get(k);
    if (ordered !== undefined && built > ordered)
      log.add(issue("actual_exceeds_so_qty", "production_actuals", k, `Built ${fmt(built)} but ordered ${fmt(ordered)}`, "Kept; flagged"));
  }

  // ----- purchase orders -----------------------------------------------------------
  let pos = parse<PurchaseOrder>("purchaseOrders");
  const poKey = (r: PurchaseOrder) => r.poId;
  pos = log.keep(dedupeByKey("purchase_orders", pos, "po_id", poKey));
  pos = log.keep(dropUnknownReferences("purchase_orders", pos, "vendorId", ids(vendorsAll, (v) => v.vendorId), "vendors", poKey));
  pos = log.keep(dropUnknownReferences("purchase_orders", pos, "buyerId", ids(people, (p) => p.personId), "people", poKey));
  pos = log.keep(dropUnknownReferences("purchase_orders", pos, "soId", soIds, "sales_orders", poKey));
  checkDepartment("purchase_orders", pos, "buyer_id", (r) => r.buyerId, "Procurement", poKey);
  for (const r of pos) {
    const ref = rowRef(r.poId, r.sourceLine);
    if (r.approvedAt === null || r.approvedAt === undefined) {
      log.add(issue("po_not_approved", "purchase_orders", ref,
        `No approved_at (status ${r.status}); created ${r.createdAt}`,
        "Kept with approved_at = NULL: treated as NOT approved, i.e. the supplier has not been asked yet"));
    } else if (r.approvedAt < r.createdAt) {
      log.add(issue("po_approved_before_created", "purchase_orders", ref, `approved_at ${r.approvedAt} < created_at ${r.createdAt}`, "Kept; flagged"));
    }
    const hasApproval = r.approvedAt != null;
    if (hasApproval !== (r.status === "approved"))
      log.add(issue("po_approval_status_mismatch", "purchase_orders", ref,
        `status "${r.status}" but approved_at is ${hasApproval ? r.approvedAt : "empty"}`,
        "Kept; approved_at is trusted over status because it carries a date"));
  }
  flagFuture(log, "purchase_orders", pos, "created_at", (r) => dateOf(r.createdAt), poKey);
  flagFuture(log, "purchase_orders", pos, "approved_at", (r) => (r.approvedAt ? dateOf(r.approvedAt) : null), poKey);
  log.add(issue("current_state_only", "purchase_orders", null,
    "status only shows today's state. approved_at carries the date, so 'approved as of X' = approved_at <= X",
    "Engine must use approved_at, never status, for any as-of date"));
  const poById = new Map(pos.map((r) => [r.poId, r]));

  // ----- purchase order lines ------------------------------------------------------
  let pol = parse<PurchaseOrderLine>("purchaseOrderLines");
  const polKey = (r: PurchaseOrderLine) => r.poLineId;
  pol = log.keep(dedupeByKey("purchase_order_lines", pol, "po_line_id", polKey));
  pol = log.keep(dropUnknownReferences("purchase_order_lines", pol, "poId", new Set(poById.keys()), "purchase_orders", polKey));
  pol = log.keep(dropUnknownReferences("purchase_order_lines", pol, "rmCode", ids(products, (p) => p.productCode), "products", polKey));
  pol = requireType("purchase_order_lines", pol, "rm_code", (r) => r.rmCode, "RM", polKey);
  pol = log.keep(dropQtyOutOfRange("purchase_order_lines", pol, "qty", 1, polKey));
  pol = log.keep(dropQtyOutOfRange("purchase_order_lines", pol, "qtyReceived", 0, polKey));

  // FGs each order needs: what it ordered plus what is planned for it.
  const fgsBySo = new Map<string, Set<string>>();
  for (const r of [...soLines, ...plan]) {
    if (!fgsBySo.has(r.soId)) fgsBySo.set(r.soId, new Set());
    fgsBySo.get(r.soId)!.add(r.fgCode);
  }
  let promisedBeforeApproval = 0;
  for (const r of pol) {
    const ref = rowRef(r.poLineId, r.sourceLine);
    const po = poById.get(r.poId)!;
    if (r.promisedDate < dateOf(po.createdAt))
      log.add(issue("po_line_promised_before_created", "purchase_order_lines", ref,
        `promised_date ${r.promisedDate} is before the PO was created (${po.createdAt})`, "Kept; flagged"));
    else if (po.approvedAt && r.promisedDate < dateOf(po.approvedAt)) promisedBeforeApproval++;
    if (r.unitPrice <= 0)
      log.add(issue("price_not_positive", "purchase_order_lines", ref, `unit_price = ${r.unitPrice}`, "Kept; PO prices are not used for order value"));
    const fgs = fgsBySo.get(po.soId) ?? new Set<string>();
    if (![...fgs].some((fg) => rmsByFg.get(fg)?.has(r.rmCode)))
      log.add(issue("po_line_rm_not_in_so_bom", "purchase_order_lines", ref,
        `${r.rmCode} is not in the BOM of any product on ${po.soId} (${[...fgs].join(", ") || "none"})`,
        "Kept; this stock will not be counted for that order's products"));
  }
  if (promisedBeforeApproval)
    log.add(issue("po_line_promised_before_approval", "purchase_order_lines", null,
      `${fmt(promisedBeforeApproval)} of ${fmt(pol.length)} PO lines have a promised date before the PO was approved`,
      "Kept; a signal that approval delays eat into supplier promises (useful for the score), not a data error"));

  // Price outliers per part (prices are rupees regardless of currency).
  const pricesByRm = new Map<string, number[]>();
  for (const r of pol) pricesByRm.set(r.rmCode, [...(pricesByRm.get(r.rmCode) ?? []), r.unitPrice]);
  const medianByRm = new Map([...pricesByRm].map(([rm, p]) => [rm, median(p)]));
  for (const r of pol) {
    const med = medianByRm.get(r.rmCode)!;
    if (r.unitPrice > 0 && (r.unitPrice * PRICE_OUTLIER_FACTOR < med || r.unitPrice > med * PRICE_OUTLIER_FACTOR))
      log.add(issue("price_outlier", "purchase_order_lines", rowRef(r.poLineId, r.sourceLine),
        `${r.rmCode} at Rs ${r.unitPrice} vs median Rs ${med.toFixed(2)} for this part (${poById.get(r.poId)!.currency} PO)`,
        "Kept; PO prices are not used to value orders (order value comes from sales order prices)"));
  }
  // Currency check: the brief says unit_price is always rupees. If foreign-currency POs
  // were NOT converted, their prices would sit on a very different scale.
  const pricesByCurrency = new Map<string, number[]>();
  for (const r of pol) {
    const cur = poById.get(r.poId)!.currency;
    pricesByCurrency.set(cur, [...(pricesByCurrency.get(cur) ?? []), r.unitPrice]);
  }
  const inrMedian = median(pricesByCurrency.get("INR") ?? [0]);
  for (const [cur, prices] of pricesByCurrency) {
    const m = median(prices);
    if (cur !== "INR" && inrMedian > 0 && (m * 3 < inrMedian || m > inrMedian * 3))
      log.add(issue("currency_price_scale", "purchase_order_lines", null,
        `Median ${cur} PO price Rs ${m.toFixed(2)} vs INR PO median Rs ${inrMedian.toFixed(2)}: looks unconverted`,
        "Kept; flagged. Do not use these prices for value"));
  }
  log.add(issue("current_state_only", "purchase_order_lines", null,
    "qty_received is today's total. It equals the sum of receipts, which carry dates",
    "Engine must derive 'received as of X' from receipts (grn_date <= X), never from qty_received"));

  // ----- receipts ------------------------------------------------------------------
  let receipts = parse<Receipt>("receipts");
  const rcKey = (r: Receipt) => r.receiptId;
  receipts = log.keep(dedupeByKey("receipts", receipts, "receipt_id", rcKey));
  const polById = new Map(pol.map((r) => [r.poLineId, r]));
  receipts = log.keep(dropUnknownReferences("receipts", receipts, "poLineId", new Set(polById.keys()), "purchase_order_lines", rcKey));
  receipts = log.keep(dropQtyOutOfRange("receipts", receipts, "qty", 1, rcKey));
  for (const r of receipts) {
    const ref = rowRef(r.receiptId, r.sourceLine);
    const po = poById.get(polById.get(r.poLineId)!.poId)!;
    if (!r.gateDate) {
      log.add(issue("receipt_missing_gate_date", "receipts", ref, `No gate_date; grn_date ${r.grnDate}`,
        "Kept with gate_date = NULL. grn_date (always present) is used as the arrival date"));
    } else if (r.gateDate > r.grnDate) {
      log.add(issue("receipt_gate_after_grn", "receipts", ref,
        `gate_date ${r.gateDate} is after grn_date ${r.grnDate}: stock cannot be booked before the truck arrives`,
        `gate_date set to NULL (original value ${r.gateDate} kept in this issue). grn_date is used as the arrival date`));
      r.gateDate = null;
    }
    if (r.grnDate < dateOf(po.createdAt))
      log.add(issue("receipt_before_po_created", "receipts", ref, `grn_date ${r.grnDate} before ${po.poId} was created (${po.createdAt})`, "Kept; flagged"));
    else if (!po.approvedAt)
      log.add(issue("receipt_on_unapproved_po", "receipts", ref,
        `Received ${r.qty} on ${r.grnDate} against ${po.poId}, which is still not approved`,
        "Kept: the goods are physically here. Flagged for procurement to regularise the PO"));
    else if (r.grnDate < dateOf(po.approvedAt))
      log.add(issue("receipt_before_po_approval", "receipts", ref,
        `Received on ${r.grnDate}, but ${po.poId} was approved later (${po.approvedAt})`,
        "Kept: goods are real. Flagged (approval was likely back-filled)"));
  }
  flagFuture(log, "receipts", receipts, "grn_date", (r) => r.grnDate, rcKey);

  // Gaps in GRN numbering explain the brief's counts (2,205 deliveries = highest GRN no.).
  const grnNumbers = receipts.map((r) => /^GRN-(\d+)$/.exec(r.receiptId)).filter((m) => m !== null).map((m) => Number(m![1]));
  if (grnNumbers.length) {
    const present = new Set(grnNumbers);
    const maxNo = Math.max(...grnNumbers);
    const width = receipts[0].receiptId.length - 4;
    const missing: string[] = [];
    for (let n = 1; n <= maxNo; n++) if (!present.has(n)) missing.push(`GRN-${String(n).padStart(width, "0")}`);
    for (const id of missing)
      log.add(issue("receipt_id_gap", "receipts", id,
        `${id} is missing from the GRN sequence (highest is GRN-${String(maxNo).padStart(width, "0")}, ${receipts.length} receipts present, ${missing.length} numbers missing)`,
        "Nothing to load. PO-line qty_received already matches the receipts present, so these look like voided GRNs, not lost deliveries"));
  }

  const receiptsByLine = new Map<string, Receipt[]>();
  for (const r of receipts) receiptsByLine.set(r.poLineId, [...(receiptsByLine.get(r.poLineId) ?? []), r]);
  const splitLines = [...receiptsByLine.values()].filter((rs) => rs.length > 1);
  if (splitLines.length)
    log.add(issue("split_delivery", "receipts", null,
      `${splitLines.length} PO lines were delivered in more than one receipt (max ${Math.max(...splitLines.map((x) => x.length))} receipts on one line)`,
      "Kept; received qty is summed per PO line, by GRN date"));

  // PO-line checks that need receipts.
  for (const r of pol) {
    const ref = rowRef(r.poLineId, r.sourceLine);
    const sum = (receiptsByLine.get(r.poLineId) ?? []).reduce((a, x) => a + x.qty, 0);
    if (sum !== r.qtyReceived)
      log.add(issue("po_line_received_mismatch", "purchase_order_lines", ref,
        `qty_received ${r.qtyReceived} but receipts add up to ${sum}`, "Kept; receipts are trusted (they are dated)"));
    if (r.qtyReceived > r.qty)
      log.add(issue("po_line_over_received", "purchase_order_lines", ref,
        `Received ${r.qtyReceived} against ${r.qty} ordered (+${r.qtyReceived - r.qty})`,
        "Kept; supplier over-delivery within normal tolerance. The extra is real stock"));
  }
  const posWithLines = ids(pol, (r) => r.poId);
  for (const po of pos)
    if (!posWithLines.has(po.poId))
      log.add(issue("po_without_lines", "purchase_orders", rowRef(po.poId, po.sourceLine), "PO has no lines", "Kept; it supplies nothing"));

  // ----- quality checks ------------------------------------------------------------
  let qc = parse<QualityCheck>("qualityChecks");
  const qcKey = (r: QualityCheck) => r.receiptId;
  qc = log.keep(dedupeByKey("quality_checks", qc, "receipt_id", qcKey));
  const receiptById = new Map(receipts.map((r) => [r.receiptId, r]));
  qc = log.keep(dropUnknownReferences("quality_checks", qc, "receiptId", new Set(receiptById.keys()), "receipts", qcKey));
  qc = log.keep(dropUnknownReferences("quality_checks", qc, "checkedBy", ids(people, (p) => p.personId), "people", qcKey));
  qc = log.keep(dropQtyOutOfRange("quality_checks", qc, "qtyPassed", 0, qcKey));
  qc = log.keep(dropQtyOutOfRange("quality_checks", qc, "qtyRejected", 0, qcKey));
  checkDepartment("quality_checks", qc, "checked_by", (r) => r.checkedBy, "Quality", qcKey);
  for (const r of qc) {
    const rc = receiptById.get(r.receiptId)!;
    const ref = rowRef(r.receiptId, r.sourceLine);
    if (r.qtyPassed + r.qtyRejected !== rc.qty)
      log.add(issue("qc_qty_mismatch", "quality_checks", ref,
        `passed ${r.qtyPassed} + rejected ${r.qtyRejected} = ${r.qtyPassed + r.qtyRejected}, received ${rc.qty}`,
        "Kept; only qty_passed counts as usable"));
    if (dateOf(r.checkedAt) < rc.grnDate)
      log.add(issue("qc_before_grn", "quality_checks", ref, `checked ${r.checkedAt}, booked in ${rc.grnDate}`, "Kept; flagged"));
  }
  flagFuture(log, "quality_checks", qc, "checked_at", (r) => dateOf(r.checkedAt), qcKey);
  const checked = ids(qc, (r) => r.receiptId);
  for (const r of receipts)
    if (!checked.has(r.receiptId))
      log.add(issue("receipt_without_qc", "receipts", rowRef(r.receiptId, r.sourceLine),
        `Booked in ${r.grnDate} (${r.qty} pcs), no quality check yet`,
        "Kept; counts as 'in quality check': received but NOT usable until it passes"));

  // ----- inventory -----------------------------------------------------------------
  let inv = parse<InventoryRow>("inventorySnapshots");
  const invKey = (r: InventoryRow) => `${r.snapshotDate}/${r.rmCode}/${r.soId ?? "free"}`;
  inv = log.keep(dropUnknownReferences("inventory_snapshots", inv, "rmCode", ids(products, (p) => p.productCode), "products", invKey));
  inv = requireType("inventory_snapshots", inv, "rm_code", (r) => r.rmCode, "RM", invKey);
  inv = log.keep(dropUnknownReferences("inventory_snapshots", inv, "soId", soIds, "sales_orders", invKey));
  inv = log.keep(dropQtyOutOfRange("inventory_snapshots", inv, "qtyUsable", 0, invKey));
  inv = log.keep(dedupeByKey("inventory_snapshots", inv, "(snapshot_date, rm_code, so_id)", invKey));
  flagFuture(log, "inventory_snapshots", inv, "snapshot_date", (r) => r.snapshotDate, invKey);
  const free = inv.filter((r) => r.soId == null);
  if (free.length)
    log.add(issue("free_stock", "inventory_snapshots", null,
      `${free.length} rows have no so_id: free stock for parts ${sample([...new Set(free.map((r) => r.rmCode))])}`,
      "Kept with so_id = NULL. Not an error: free stock is usable by any order (common parts like screws, labels)"));

  // ----- usage checks on master data -----------------------------------------------
  const purchasedRms = ids(pol, (r) => r.rmCode);
  const freeRms = ids(free, (r) => r.rmCode);
  for (const rm of rmIds)
    if (!purchasedRms.has(rm)) {
      const pendingFgs = bom.filter((b) => b.rmCode === rm && b.bomStatus === "pending").map((b) => b.fgCode);
      const why = freeRms.has(rm)
        ? "it is held as free stock (common consumable)"
        : pendingFgs.length ? `it is only used by pending BOM(s) ${[...new Set(pendingFgs)].join(", ")}` : "no stock or PO found";
      log.add(issue("rm_never_purchased", "products", rm, `${rm} (${productById.get(rm)!.name}) is on no PO: ${why}`, "Kept; flagged"));
    }
  const usedVendors = ids(pos, (r) => r.vendorId);
  for (const v of vendorsAll)
    if (!usedVendors.has(v.vendorId))
      log.add(issue("vendor_unused", "vendors", rowRef(v.vendorId, v.sourceLine), `${v.name} (${v.lane}) has no POs`, "Kept; no impact"));
  log.add(issue("current_state_only", "sales_orders", null,
    "status (confirmed / cancelled) has no date, so we cannot know if an order was already cancelled on a past as-of date",
    "Cancellation is treated as known on every date (small look-ahead risk for the back-test; documented)"));

  // ----- bonus: value chain inbox --------------------------------------------------
  let inbox = parse<InboxRow>("valueChainInbox");
  const ibKey = (r: InboxRow) => `${r.soId}/${r.fgCode}/${r.rmCode}`;
  inbox = log.keep(dropUnknownReferences("value_chain_inbox", inbox, "soId", soIds, "sales_orders", ibKey));
  inbox = log.keep(dropUnknownReferences("value_chain_inbox", inbox, "fgCode", ids(products, (p) => p.productCode), "products", ibKey));
  inbox = log.keep(dropUnknownReferences("value_chain_inbox", inbox, "rmCode", ids(products, (p) => p.productCode), "products", ibKey));
  inbox = log.keep(dropUnknownReferences("value_chain_inbox", inbox, "poId", new Set(poById.keys()), "purchase_orders", ibKey));
  inbox = log.keep(dedupeExactRows("value_chain_inbox", inbox, (r) => ibKey(r)));
  const peopleNames = ids(people, (p) => p.name);
  const noPoExpected = new Set(["PO not raised", "BOM not approved"]);
  let noPoCount = 0;
  for (const r of inbox) {
    const ref = rowRef(ibKey(r), r.sourceLine);
    if (r.valueAtRisk == null)
      log.add(issue("inbox_missing_value_at_risk", "value_chain_inbox", ref,
        `value_at_risk is empty for ${r.fgCode} on ${r.soId}` +
          (soLineByKey.has(`${r.soId}/${r.fgCode}`) ? "" : ` (${r.fgCode} is not on ${r.soId}, so it has no order price)`),
        "Kept with value_at_risk = NULL; shown as 'unknown', never as 0"));
    if (!r.poId) {
      if (noPoExpected.has(r.stage)) noPoCount++;
      else
        log.add(issue("inbox_no_po", "value_chain_inbox", ref, `No PO but stage is "${r.stage}"`, "Kept; flagged"));
    }
    if (productById.get(r.fgCode)?.name !== r.fgName || productById.get(r.rmCode)?.name !== r.rmName)
      log.add(issue("inbox_name_mismatch", "value_chain_inbox", ref, `Names differ from products.csv`, "Kept; products.csv names are used"));
    if (!peopleNames.has(r.owner))
      log.add(issue("inbox_owner_unknown", "value_chain_inbox", ref, `Owner "${r.owner}" is not in people.csv`, "Kept; flagged"));
    if (r.qtyUsable >= r.qtyNeeded)
      log.add(issue("inbox_need_already_covered", "value_chain_inbox", ref, `usable ${r.qtyUsable} >= needed ${r.qtyNeeded}`, "Kept; flagged"));
  }
  // Money repeats on every row (Phase 5, D-045): say so, with the numbers, and check it is consistent.
  const prodValue = new Map<string, number | null>();
  const orderValue = new Map<string, number>();
  let naiveRisk = 0;
  let naiveOrders = 0;
  for (const r of inbox) {
    const pk = `${r.soId}/${r.fgCode}/${r.buildDate}`;
    const v = r.valueAtRisk == null ? null : Number(r.valueAtRisk);
    naiveRisk += v ?? 0;
    naiveOrders += Number(r.soValue);
    if (prodValue.has(pk) && prodValue.get(pk) !== v)
      log.add(issue("inbox_value_inconsistent", "value_chain_inbox", rowRef(ibKey(r), r.sourceLine), `value_at_risk ${v} differs from ${prodValue.get(pk)} on another row of ${pk}`, "Kept; the first row's value is the product's"));
    else if (!prodValue.has(pk)) prodValue.set(pk, v);
    if (orderValue.has(r.soId) && orderValue.get(r.soId) !== Number(r.soValue))
      log.add(issue("inbox_value_inconsistent", "value_chain_inbox", rowRef(ibKey(r), r.sourceLine), `so_value ${r.soValue} differs from ${orderValue.get(r.soId)} on another row of ${r.soId}`, "Kept; the first row's value is the order's"));
    else if (!orderValue.has(r.soId)) orderValue.set(r.soId, Number(r.soValue));
  }
  if (inbox.length) {
    const cr = (n: number) => `Rs ${(n / 1e7).toFixed(1)} cr`;
    const once = [...prodValue.values()].reduce<number>((a, v) => a + (v ?? 0), 0);
    const unknown = [...prodValue.values()].filter((v) => v === null).length;
    log.add(issue("inbox_value_repeated", "value_chain_inbox", null,
      `value_at_risk is the product's value, repeated on each of its part rows: ${inbox.length} rows, ${prodValue.size} products (order + product + build date). Summing rows gives ${cr(naiveRisk)}; once per product ${cr(once)}${unknown ? ` (+ ${unknown} product with value unknown)` : ""}`,
      "Kept as is; every inbox total counts each product once (lib/inbox/model.ts)"));
    log.add(issue("inbox_value_repeated", "value_chain_inbox", null,
      `so_value is the order's value, repeated on every row of the order: summing rows gives ${cr(naiveOrders)}; once per order (${orderValue.size} orders) ${cr([...orderValue.values()].reduce((a, v) => a + v, 0))}`,
      "Kept as is; every inbox total counts each order once (lib/inbox/model.ts)"));
  }
  if (noPoCount)
    log.add(issue("inbox_no_po", "value_chain_inbox", null,
      `${noPoCount} rows have no PO / vendor; all are in stage "PO not raised" or "BOM not approved", where no PO can exist yet`,
      "Kept with vendor / po_id = NULL. Expected, not an error"));

  return {
    tables: {
      customers,
      vendors: vendorsAll,
      people,
      products,
      bom,
      salesOrders,
      salesOrderLines: soLines,
      productionPlan: plan,
      productionActuals: actuals,
      purchaseOrders: pos,
      purchaseOrderLines: pol,
      receipts,
      qualityChecks: qc,
      inventorySnapshots: inv,
      valueChainInbox: inbox,
    },
    issues: log.all,
  };
}
