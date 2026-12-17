/**
 * Types for the Plan Readiness engine.
 *
 * The engine is pure: it receives plain rows (EngineData) and returns plain results.
 * It never touches the database. lib/db/engine-data.ts loads EngineData from Postgres; lib/data/engine-input.ts builds it from the cleaned CSVs.
 */

// ---------------------------------------------------------------------------------
// Input: the rows the engine reads (a subset of the DB columns)
// ---------------------------------------------------------------------------------

export interface EngineData {
  products: { productCode: string; name: string; type: "FG" | "RM" }[];
  vendors: { vendorId: string; name: string; country: string; lane: "Domestic" | "Import" }[];
  people: { personId: string; name: string; department: string; role: string }[];
  customers: { customerId: string; name: string }[];
  bom: { fgCode: string; rmCode: string; qtyPerFg: number; bomStatus: "approved" | "pending" }[];
  salesOrders: { soId: string; customerId: string; createdAt: string; dueDate: string; status: "confirmed" | "cancelled" }[];
  salesOrderLines: { soId: string; fgCode: string; qty: number; unitPrice: number }[];
  productionPlan: {
    planLineId: string;
    planVersion: string;
    planStatus: "final" | "draft";
    buildDate: string;
    soId: string;
    fgCode: string;
    plannedQty: number;
  }[];
  productionActuals: { buildDate: string; soId: string; fgCode: string; builtQty: number; suspectedDuplicate: boolean }[];
  purchaseOrders: { poId: string; vendorId: string; buyerId: string; soId: string; createdAt: string; approvedAt: string | null }[];
  purchaseOrderLines: { poLineId: string; poId: string; rmCode: string; qty: number; promisedDate: string }[];
  receipts: { receiptId: string; poLineId: string; grnDate: string; qty: number }[];
  qualityChecks: { receiptId: string; checkedAt: string; qtyPassed: number; qtyRejected: number; checkedBy: string }[];
  inventorySnapshots: { snapshotDate: string; rmCode: string; soId: string | null; qtyUsable: number }[];
}

// ---------------------------------------------------------------------------------
// Parameters (see docs/01_PARAMETERS.md for what each one is and why)
// ---------------------------------------------------------------------------------

export interface EngineParams {
  /** Monte Carlo runs per score. */
  runs: number;
  /** Base seed: same seed + same data = same answer. */
  seed: number;
  /** Shrinkage strength: a vendor with k deliveries gets weight n / (n + k) vs its lane. */
  shrinkK: number;
  /** Mean (days) of the exponential tail used beyond the longest delay ever observed. */
  tailMeanDays: number;
  /** Correlation of delays between lines on the same PO; "learned" = measured from history. */
  samePoCorrelation: number | "learned";
  /**
   * On-time execution rate: share of units whose parts are there in time that really get
   * built by their date. "learned" = from past builds before the as-of date (D-027).
   * Applied to simulated on-time units only; units that slip still count by month end.
   */
  executionFactor: number | "learned";
  /** Used when fewer than 10 past builds exist (no builds before 5 Oct in this data). */
  executionFactorPrior: number;
  /**
   * How the rate is applied. "line" (default): in each run a line either makes its date
   * (probability = rate) or slips past it, as real lines do (89% are all-or-nothing).
   * "scale": every line's units are multiplied by the rate (rejected, D-027).
   */
  slipMode: "line" | "scale";
  /** Days between parts usable and the build. "learned" = sampled from past builds (D-026). */
  buildLagDays: number | "learned";
  /** Used when there is too little build history. */
  buildLagPriorDays: number;
  /**
   * Daily capacity per product family as a quantile of past daily output (0..1), or null =
   * off. Back-test candidate only (D-028): applied in lib/engine/backtest.ts, not in the engine.
   */
  capacityQuantile: number | null;
  /** Count production rows identical to an earlier row (the stock ledger says they were real). */
  countSuspectedDuplicateBuilds: boolean;
  /** Parts with no PO: assume a PO is raised today (true) or that nothing comes (false). */
  assumeMissingPoRaisedToday: boolean;
  /**
   * "Chase supplier" = the supplier ships now: GRN on max(promised, today + this quantile of
   * the supplier's order-to-GRN times). 0.1 = as fast as its fastest 10% of orders (D-029).
   */
  chaseArrivalQuantile: number;
  /** Steps in the greedy chase plan (D-030). */
  chasePlanSteps: number;
  /** Most candidate actions re-simulated for the chase list. */
  maxChaseCandidates: number;
}

// ---------------------------------------------------------------------------------
// What-if overrides
// ---------------------------------------------------------------------------------

export type WhatIfOverride =
  /** All open supply of this part (for one order, or all orders) arrives usable on `date`. */
  | { kind: "partArrives"; rmCode: string; soId?: string; date: string }
  /** The supplier's promised date for every line of this PO moves to `date`. */
  | { kind: "poPromisedDate"; poId: string; date: string }
  /** This PO is approved today. */
  | { kind: "poApproved"; poId: string }
  /** This receipt clears quality check today. */
  | { kind: "qcCleared"; receiptId: string }
  /** This product's BOM is approved today. */
  | { kind: "bomApproved"; fgCode: string };

// ---------------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------------

export interface Range {
  p10: number;
  p90: number;
}

/** One node of the month -> day -> order -> product tree (or a flat rollup). */
export interface ScoreNode {
  id: string;
  level: "month" | "day" | "order" | "product" | "customer";
  label: string;
  /** Planned units in the month's final plan. */
  plannedUnits: number;
  /** Planned value in rupees, for lines with a known order price. */
  plannedValue: number;
  /** Planned units whose value is unknown (no order price). Counted in units only. */
  unknownValueUnits: number;
  /** Units already built on time (before the as-of date). */
  builtOnTime: number;
  /** Expected units built on or before their planned date (built + simulated). */
  expectedUnits: number;
  expectedValue: number;
  /** P10-P90 of units on time across runs. */
  unitsRange: Range;
  valueRange: Range;
  /** expectedUnits / plannedUnits, 0..1. */
  score: number;
  /** expectedValue / plannedValue, 0..1 (null if nothing has a known value). */
  valueScore: number | null;
  scoreRange: Range;
  /** Expected units built by month end (on time or late), for the back-test. */
  expectedByMonthEnd: number;
  children?: ScoreNode[];
}

export interface Reason {
  rmCode: string | null;
  /** Share of runs where this was the part that stopped the line (0..1). */
  share: number;
  text: string;
}

export interface PlanLineResult {
  planLineId: string;
  planVersion: string;
  buildDate: string;
  soId: string;
  customerId: string;
  fgCode: string;
  fgName: string;
  plannedQty: number;
  /** Order price per unit (null = unknown, e.g. the product is not on the order). */
  unitPrice: number | null;
  builtOnTime: number;
  builtLate: number;
  expectedUnits: number;
  expectedValue: number | null;
  unitsRange: Range;
  expectedByMonthEnd: number;
  /** "built" | "past due" | "upcoming" | "blocked" */
  status: "built" | "past due" | "upcoming" | "blocked";
  /** Which part limited it most often; null if nothing limits it. */
  bindingPart: string | null;
  reasons: Reason[];
}

export interface ExcludedSummary {
  reason: string;
  planLineIds: string[];
  plannedUnits: number;
  plannedValue: number;
}

export interface ScoreResult {
  asOf: string;
  month: string;
  planVersion: string;
  planStatus: "final" | "draft";
  runs: number;
  seed: number;
  /** Execution model used: learned or prior values (D-026, D-027). */
  execution: { buildLagDays: number; onTimeRate: number; source: string };
  /** The month total, with children day -> order -> product. */
  tree: ScoreNode;
  byOrder: ScoreNode[];
  byProduct: ScoreNode[];
  byCustomer: ScoreNode[];
  lines: PlanLineResult[];
  excluded: ExcludedSummary[];
  /** Plain-English notes about assumptions that affected this score. */
  notes: string[];
  timingMs: { prepare: number; simulate: number; total: number };
}

export type ChaseActionKind = "raise_po" | "approve_po" | "chase_supplier" | "clear_qc" | "approve_bom";

export interface ChaseAction {
  rank: number;
  kind: ChaseActionKind;
  /** Short imperative title, e.g. "Chase Eastline Glass for PO-5123". */
  title: string;
  target: string;
  ownerId: string | null;
  ownerName: string;
  ownerRole: string;
  /** Extra expected units on time this month if done (vs not done). */
  gainUnits: number;
  gainValue: number;
  /** Date the part must be usable by (earliest affected build). */
  neededBy: string;
  /** Latest sensible date to act. "today" if already late. */
  actBy: string;
  ordersAffected: string[];
  reason: string;
  /** The act-by date was already before today (actBy is then clamped to today). */
  actLate: boolean;
  /** Structured parts of the title, for the UI's own wording. */
  partName: string | null;
  vendorName: string | null;
  /** The PO acted on (approve / chase), or null. */
  poId: string | null;
  /** The part acted on, or null (approve BOM). */
  rmCode: string | null;
  /**
   * About when the part would be usable if this is done today (arrival + quality check).
   * For words only ("it would arrive about 12 Jan"); the gain comes from the simulation.
   */
  readyBy: string;
}

/** One step of the greedy action plan: its gain is measured with every step above it done. */
export interface ChasePlanStep extends ChaseAction {
  /** Gain if this action were done alone (from today's state). */
  singleGainUnits: number;
  singleGainValue: number;
  /** Expected units / value on time with this step and all steps above it done. */
  cumulativeUnits: number;
  cumulativeValue: number;
  cumulativeScore: number;
  cumulativeValueScore: number | null;
}

export interface ChasePlan {
  asOf: string;
  month: string;
  plannedUnits: number;
  plannedValue: number;
  /** The month's score today (nothing done beyond what the score assumes). */
  start: { units: number; value: number; score: number; valueScore: number | null };
  /** Greedy plan, best first. cumulative = start + sum of gains above, exactly. */
  steps: ChasePlanStep[];
  /**
   * POs the score already assumes are raised today (D-013). Not in the plan's sums: the
   * gain shown is what is lost if they are NOT raised.
   */
  protect: ChaseAction[];
  /**
   * Every other action tried at step 1, with its gain on its own (may be ~0): what the plan
   * did not pick, so the screens can say why a cause has no step (D-044). Not in any sum.
   */
  alternatives: ChaseAction[];
  candidatesEvaluated: number;
  timingMs: number;
}

export interface WhatIfResult {
  overrides: WhatIfOverride[];
  before: { expectedUnits: number; score: number; expectedValue: number; valueScore: number | null };
  after: { expectedUnits: number; score: number; expectedValue: number; valueScore: number | null };
  deltaUnits: number;
  deltaValue: number;
  byOrder: { soId: string; before: number; after: number; delta: number }[];
}
