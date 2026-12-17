/**
 * Postgres schema for the Plan Readiness app (Drizzle ORM).
 *
 * Design rules:
 *  - One table per CSV, column names kept 1:1 with the CSV headers so anyone can
 *    trace a value back to the file. Drizzle is configured with `casing: "snake_case"`,
 *    so camelCase keys here map to the snake_case CSV column names.
 *  - Every date/timestamp column is kept. The score engine must be able to answer
 *    "what did we know as of date X?" (back-test as of 2026-11-01), so nothing is
 *    collapsed into a "current state" only.
 *  - Timestamps are stored WITHOUT time zone: the brief says all times are India time
 *    and the factory reasons in local time. Using `mode: "string"` keeps Drizzle from
 *    shifting them through JS Date + the server's time zone.
 *  - `sourceLine` = line number in the original CSV (header is line 1). Every row and
 *    every data issue can be traced back to the file.
 *  - Allowed values for categorical columns are Postgres enums; the loader validates
 *    against the same lists (`enumValues`), so there is one source of truth.
 */
import {
  pgTable,
  pgEnum,
  text,
  integer,
  numeric,
  date,
  timestamp,
  serial,
  boolean,
  unique,
  index,
} from "drizzle-orm/pg-core";

// ---------- enums ----------------------------------------------------------------

export const productType = pgEnum("product_type", ["FG", "RM"]);
export const vendorLane = pgEnum("vendor_lane", ["Domestic", "Import"]);
export const bomStatus = pgEnum("bom_status", ["approved", "pending"]);
export const soStatus = pgEnum("so_status", ["confirmed", "cancelled"]);
export const planStatus = pgEnum("plan_status", ["final", "draft"]);
export const poStatus = pgEnum("po_status", ["approved", "draft"]);
export const currency = pgEnum("currency", ["INR", "CNY", "USD"]);
export const issueSeverity = pgEnum("issue_severity", ["info", "warning", "error"]);
export const inboxStage = pgEnum("inbox_stage", [
  "BOM not approved",
  "PO not raised",
  "PO awaiting approval",
  "PO raised (with supplier)",
  "Partly received",
  "In quality check",
  "Received, short",
]);
export const inboxSeverity = pgEnum("inbox_severity", ["Critical", "Warning", "Watch"]);

// ---------- master data ----------------------------------------------------------

export const customers = pgTable("customers", {
  customerId: text().primaryKey(),
  name: text().notNull(),
  segment: text().notNull(),
  sourceLine: integer().notNull(),
});

export const vendors = pgTable("vendors", {
  vendorId: text().primaryKey(),
  name: text().notNull(),
  country: text().notNull(),
  lane: vendorLane().notNull(),
  sourceLine: integer().notNull(),
});

export const people = pgTable("people", {
  personId: text().primaryKey(),
  name: text().notNull(),
  department: text().notNull(),
  role: text().notNull(),
  sourceLine: integer().notNull(),
});

export const products = pgTable("products", {
  productCode: text().primaryKey(),
  name: text().notNull(),
  type: productType().notNull(),
  category: text().notNull(),
  uom: text().notNull(),
  sourceLine: integer().notNull(),
});

/** Bill of materials: parts (RM) and quantity needed for one finished good (FG). */
export const bom = pgTable(
  "bom",
  {
    id: serial().primaryKey(),
    fgCode: text().notNull().references(() => products.productCode),
    rmCode: text().notNull().references(() => products.productCode),
    qtyPerFg: integer().notNull(),
    bomVersion: integer().notNull(),
    bomStatus: bomStatus().notNull(),
    sourceLine: integer().notNull(),
  },
  (t) => [unique().on(t.fgCode, t.rmCode, t.bomVersion)],
);

// ---------- demand ---------------------------------------------------------------

export const salesOrders = pgTable("sales_orders", {
  soId: text().primaryKey(),
  customerId: text().notNull().references(() => customers.customerId),
  createdAt: timestamp({ mode: "string" }).notNull(),
  dueDate: date({ mode: "string" }).notNull(),
  salespersonId: text().notNull().references(() => people.personId),
  /** Current status only: the file has no cancellation date (see data notes). */
  status: soStatus().notNull(),
  sourceLine: integer().notNull(),
});

export const salesOrderLines = pgTable(
  "sales_order_lines",
  {
    soLineId: text().primaryKey(),
    soId: text().notNull().references(() => salesOrders.soId),
    fgCode: text().notNull().references(() => products.productCode),
    qty: integer().notNull(),
    /** Rupees, before tax. */
    unitPrice: numeric({ precision: 14, scale: 2, mode: "number" }).notNull(),
    sourceLine: integer().notNull(),
  },
  (t) => [index().on(t.soId, t.fgCode)],
);

// ---------- production -----------------------------------------------------------

export const productionPlan = pgTable(
  "production_plan",
  {
    planLineId: text().primaryKey(),
    /** e.g. "2026-11 final", "2027-01 draft v1". */
    planVersion: text().notNull(),
    planStatus: planStatus().notNull(),
    buildDate: date({ mode: "string" }).notNull(),
    soId: text().notNull().references(() => salesOrders.soId),
    fgCode: text().notNull().references(() => products.productCode),
    plannedQty: integer().notNull(),
    sourceLine: integer().notNull(),
  },
  (t) => [index().on(t.buildDate), index().on(t.soId, t.fgCode)],
);

/** What was actually built (up to 14 Dec). No natural key in the file, so a surrogate id. */
export const productionActuals = pgTable(
  "production_actuals",
  {
    id: serial().primaryKey(),
    buildDate: date({ mode: "string" }).notNull(),
    soId: text().notNull().references(() => salesOrders.soId),
    fgCode: text().notNull().references(() => products.productCode),
    builtQty: integer().notNull(),
    /**
     * Identical to an earlier row. Kept because the stock ledger shows its parts were
     * consumed; the engine counts it unless countSuspectedDuplicateBuilds = false.
     */
    suspectedDuplicate: boolean().notNull().default(false),
    sourceLine: integer().notNull(),
  },
  (t) => [index().on(t.buildDate), index().on(t.soId, t.fgCode)],
);

// ---------- supply ---------------------------------------------------------------

export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    poId: text().primaryKey(),
    vendorId: text().notNull().references(() => vendors.vendorId),
    buyerId: text().notNull().references(() => people.personId),
    soId: text().notNull().references(() => salesOrders.soId),
    createdAt: timestamp({ mode: "string" }).notNull(),
    /** NULL = not approved (status draft). */
    approvedAt: timestamp({ mode: "string" }),
    /** How the supplier bills. unit_price is ALWAYS rupees regardless of this. */
    currency: currency().notNull(),
    status: poStatus().notNull(),
    sourceLine: integer().notNull(),
  },
  (t) => [index().on(t.soId), index().on(t.vendorId)],
);

export const purchaseOrderLines = pgTable(
  "purchase_order_lines",
  {
    poLineId: text().primaryKey(),
    poId: text().notNull().references(() => purchaseOrders.poId),
    rmCode: text().notNull().references(() => products.productCode),
    qty: integer().notNull(),
    /** Rupees, before tax. */
    unitPrice: numeric({ precision: 14, scale: 2, mode: "number" }).notNull(),
    promisedDate: date({ mode: "string" }).notNull(),
    /**
     * Snapshot "as of today" (15 Dec). Equals SUM(receipts.qty) for every line.
     * For any as-of computation derive received qty from `receipts` instead.
     */
    qtyReceived: integer().notNull(),
    sourceLine: integer().notNull(),
  },
  (t) => [index().on(t.poId), index().on(t.rmCode)],
);

/** One row per delivery (GRN). A PO line can have several (split deliveries). */
export const receipts = pgTable(
  "receipts",
  {
    receiptId: text().primaryKey(),
    poLineId: text().notNull().references(() => purchaseOrderLines.poLineId),
    /** Truck at gate. Often missing; NULLed when it is after the GRN date (impossible). */
    gateDate: date({ mode: "string" }),
    /** Stock booked in. Always present: the reliable arrival date. */
    grnDate: date({ mode: "string" }).notNull(),
    qty: integer().notNull(),
    sourceLine: integer().notNull(),
  },
  (t) => [index().on(t.poLineId), index().on(t.grnDate)],
);

/** Incoming quality check, one per receipt. Only qty_passed is usable. */
export const qualityChecks = pgTable("quality_checks", {
  receiptId: text()
    .primaryKey()
    .references(() => receipts.receiptId),
  checkedAt: timestamp({ mode: "string" }).notNull(),
  qtyPassed: integer().notNull(),
  qtyRejected: integer().notNull(),
  checkedBy: text().notNull().references(() => people.personId),
  sourceLine: integer().notNull(),
});

/** Weekly (Mondays) + 15 Dec stock snapshots. so_id NULL = free stock. */
export const inventorySnapshots = pgTable(
  "inventory_snapshots",
  {
    id: serial().primaryKey(),
    snapshotDate: date({ mode: "string" }).notNull(),
    rmCode: text().notNull().references(() => products.productCode),
    /** Stock held for this order. NULL = free stock usable by any order. */
    soId: text().references(() => salesOrders.soId),
    qtyUsable: integer().notNull(),
    sourceLine: integer().notNull(),
  },
  (t) => [
    unique().on(t.snapshotDate, t.rmCode, t.soId).nullsNotDistinct(),
    index().on(t.snapshotDate, t.rmCode),
  ],
);

// ---------- bonus: value chain inbox --------------------------------------------

/** Export of the "Value Chain Inbox": one open problem per part per product per order. */
export const valueChainInbox = pgTable(
  "value_chain_inbox",
  {
    id: serial().primaryKey(),
    customer: text().notNull(),
    soId: text().notNull().references(() => salesOrders.soId),
    soDueDate: date({ mode: "string" }).notNull(),
    soValue: numeric({ precision: 16, scale: 2, mode: "number" }).notNull(),
    fgCode: text().notNull().references(() => products.productCode),
    fgName: text().notNull(),
    buildDate: date({ mode: "string" }).notNull(),
    plannedQty: integer().notNull(),
    /** NULL when the export had no value (order line has no price; see data notes). */
    valueAtRisk: numeric({ precision: 16, scale: 2, mode: "number" }),
    rmCode: text().notNull().references(() => products.productCode),
    rmName: text().notNull(),
    qtyNeeded: integer().notNull(),
    qtyUsable: integer().notNull(),
    stage: inboxStage().notNull(),
    owner: text().notNull(),
    daysInStage: integer().notNull(),
    rootCause: text().notNull(),
    severity: inboxSeverity().notNull(),
    /** NULL when no PO exists yet (stages "PO not raised" / "BOM not approved"). */
    vendor: text(),
    poId: text().references(() => purchaseOrders.poId),
    sourceLine: integer().notNull(),
  },
  (t) => [index().on(t.soId), index().on(t.owner), index().on(t.stage)],
);

// ---------- data quality bookkeeping --------------------------------------------

/**
 * Every problem the loader finds. Nothing is dropped or changed without a row here.
 * row_ref is NULL for table-level findings (e.g. "120 rows are free stock").
 */
export const dataIssues = pgTable(
  "data_issues",
  {
    id: serial().primaryKey(),
    tableName: text().notNull(),
    rowRef: text(),
    issueType: text().notNull(),
    severity: issueSeverity().notNull(),
    details: text().notNull(),
    actionTaken: text().notNull(),
  },
  (t) => [index().on(t.tableName), index().on(t.issueType)],
);

/** Row counts per table for the last load: in the file vs. loaded. */
export const loadStats = pgTable("load_stats", {
  tableName: text().primaryKey(),
  sourceFile: text().notNull(),
  rowsInFile: integer().notNull(),
  rowsLoaded: integer().notNull(),
  rowsExcluded: integer().notNull(),
  loadedAt: timestamp({ mode: "string" }).notNull().defaultNow(),
});
