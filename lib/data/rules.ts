/**
 * The cleaning rule book.
 *
 * RULES is the single list of every check the loader runs. Each issue written to
 * `data_issues` uses one of these ids, so the docs, the database and (later) the UI
 * all speak the same names. A rule that finds nothing still exists here, which lets
 * us report "checked, 0 found" instead of staying silent.
 *
 * The generic rules (dedupe, duplicate keys, orphans, ranges) live in this file; the
 * domain-specific ones live in clean.ts.
 */
import type { Issue, Severity } from "./types";

interface RuleDef {
  severity: Severity;
  /** One plain sentence: what the rule looks for. */
  checks: string;
}

export const RULES = {
  // ----- generic (any table) -----
  invalid_value: { severity: "error", checks: "A required value is empty, not a number, not a real date, or not an allowed value." },
  exact_duplicate_row: { severity: "error", checks: "Two rows are identical in every column." },
  suspected_duplicate_build: { severity: "warning", checks: "A production row is identical to an earlier one (same day, order, product, qty): possible double entry, kept and marked." },
  duplicate_key: { severity: "error", checks: "Two rows share the same id and are identical in every column." },
  conflicting_duplicate_key: { severity: "error", checks: "Two rows share the same id but disagree on other columns." },
  unknown_reference: { severity: "error", checks: "A row points to an id that does not exist in the parent table (customer, vendor, person, product, order, PO, receipt)." },
  qty_out_of_range: { severity: "error", checks: "A quantity is zero or negative where it must be positive (or negative where zero is allowed)." },
  price_not_positive: { severity: "warning", checks: "A unit price is zero or negative." },
  dated_after_today: { severity: "warning", checks: "An event (receipt, check, build, PO, snapshot) is dated after 'today' (2026-12-15)." },
  current_state_only: { severity: "info", checks: "A column only shows today's state, with no date for when it changed (matters for 'as of' scoring)." },

  // ----- master data -----
  product_type_mismatch: { severity: "error", checks: "A code is used as a finished good but listed as a part (or the other way round)." },
  fg_without_bom: { severity: "warning", checks: "A finished good has no bill of materials." },
  rm_never_purchased: { severity: "info", checks: "A part never appears on any purchase order." },
  vendor_unused: { severity: "info", checks: "A vendor has no purchase orders." },
  bom_pending: { severity: "warning", checks: "A BOM line is still 'pending' (not approved), so the part list may change." },

  // ----- sales orders -----
  so_due_before_created: { severity: "warning", checks: "A sales order is due before it was created." },
  so_cancelled: { severity: "info", checks: "A sales order is cancelled; the file has no cancellation date." },
  so_without_lines: { severity: "warning", checks: "A sales order has no order lines." },
  so_line_duplicate_product: { severity: "warning", checks: "The same product appears twice on one sales order." },

  // ----- production plan / actuals -----
  plan_without_so_line: { severity: "warning", checks: "A plan line builds a product that is not on that sales order (so it has no price)." },
  plan_on_cancelled_so: { severity: "warning", checks: "A plan line builds for a cancelled sales order." },
  plan_exceeds_so_qty: { severity: "warning", checks: "Final plans add up to more than the sales order quantity for that product." },
  plan_month_mismatch: { severity: "warning", checks: "A plan line's build date is outside the month of its plan version." },
  plan_build_after_due: { severity: "info", checks: "Plan lines scheduled after the order's due date (late by plan, not a data error)." },
  actual_without_plan: { severity: "warning", checks: "Something was built for an order + product that was never planned." },
  actual_exceeds_so_qty: { severity: "warning", checks: "More was built for an order + product than was ordered." },
  actual_on_unplanned_date: { severity: "info", checks: "A build happened on a day that order + product was not planned for." },
  so_line_not_planned: { severity: "info", checks: "A sales order line has no plan line in any plan version." },

  // ----- purchasing -----
  po_not_approved: { severity: "info", checks: "A PO has no approval time (status draft): raised but not yet sent." },
  po_approval_status_mismatch: { severity: "warning", checks: "A PO's status disagrees with whether it has an approval time." },
  po_approved_before_created: { severity: "warning", checks: "A PO is approved before it was created." },
  po_without_lines: { severity: "warning", checks: "A PO has no lines." },
  po_line_promised_before_created: { severity: "warning", checks: "A PO line's promised date is before the PO was created." },
  po_line_promised_before_approval: { severity: "info", checks: "A PO line's promised date is before the PO was approved (approval delay eats the promise)." },
  po_line_over_received: { severity: "warning", checks: "More was received on a PO line than was ordered." },
  po_line_received_mismatch: { severity: "warning", checks: "qty_received on a PO line does not equal the sum of its receipts." },
  po_line_rm_not_in_so_bom: { severity: "warning", checks: "A PO line buys a part that is not in the BOM of any product on the PO's sales order." },
  price_outlier: { severity: "info", checks: "A PO line's unit price is more than 5x away from the median price of that part." },
  currency_price_scale: { severity: "info", checks: "Unit prices of foreign-currency POs are on a different scale from rupee POs (would mean they were not converted)." },

  // ----- receipts & quality -----
  receipt_missing_gate_date: { severity: "info", checks: "A receipt has no gate (truck arrival) date." },
  receipt_gate_after_grn: { severity: "warning", checks: "A receipt's gate date is after its GRN date (stock booked before the truck arrived: impossible)." },
  receipt_on_unapproved_po: { severity: "warning", checks: "Goods were received on a PO that is still not approved." },
  receipt_before_po_approval: { severity: "warning", checks: "Goods were received before the PO was approved." },
  receipt_before_po_created: { severity: "warning", checks: "Goods were received before the PO was created." },
  receipt_id_gap: { severity: "info", checks: "A receipt number is missing from the GRN sequence." },
  split_delivery: { severity: "info", checks: "A PO line was delivered in more than one receipt." },
  receipt_without_qc: { severity: "info", checks: "A receipt has no quality check yet, so none of it is usable." },
  qc_qty_mismatch: { severity: "warning", checks: "Passed + rejected on a quality check does not equal the received quantity." },
  qc_before_grn: { severity: "warning", checks: "A quality check is dated before the goods were booked in." },
  person_role_mismatch: { severity: "warning", checks: "A person acts outside their department (QC not by Quality, PO buyer not in Procurement, salesperson not in Sales)." },

  // ----- inventory -----
  free_stock: { severity: "info", checks: "Inventory rows with no sales order: free stock any order can use." },

  // ----- bonus inbox -----
  inbox_missing_value_at_risk: { severity: "warning", checks: "An inbox row has no value at risk." },
  inbox_no_po: { severity: "info", checks: "An inbox row has no PO / vendor." },
  inbox_name_mismatch: { severity: "warning", checks: "An inbox product/part name disagrees with products.csv." },
  inbox_owner_unknown: { severity: "warning", checks: "An inbox owner is not in people.csv." },
  inbox_value_repeated: { severity: "warning", checks: "Money in the inbox repeats on every row: value_at_risk per product (order + product + build date), so_value per order. Totals must count each once." },
  inbox_value_inconsistent: { severity: "error", checks: "Rows of the same product (or order) disagree on value_at_risk (or so_value), so 'count once' would be ambiguous." },
  inbox_need_already_covered: { severity: "warning", checks: "An inbox row says usable qty already covers the need (should not be open)." },
} as const satisfies Record<string, RuleDef>;

export type RuleId = keyof typeof RULES;

/** Readable row reference: "GRN-00708 (line 709)" or "line 34". */
export function rowRef(key: string | undefined | null, line?: number): string {
  if (key && line !== undefined) return `${key} (line ${line})`;
  if (key) return key;
  return `line ${line}`;
}

/** Build an issue; severity always comes from the rule book. */
export function issue(
  rule: RuleId,
  tableName: string,
  rowRefValue: string | null,
  details: string,
  actionTaken: string,
): Issue {
  return { tableName, rowRef: rowRefValue, issueType: rule, severity: RULES[rule].severity, details, actionTaken };
}

// ---------------------------------------------------------------------------------
// Generic rules. All are pure: they return the surviving rows and the issues found.
// ---------------------------------------------------------------------------------

type Row = { sourceLine: number } & Record<string, unknown>;

/** Comparable fingerprint of a row's data (ignores where it came from). */
function fingerprint(row: Row): string {
  const data: Record<string, unknown> = { ...row };
  delete data.sourceLine;
  return JSON.stringify(data);
}

/**
 * Remove rows that are identical in every column. The FIRST occurrence is kept;
 * every extra copy is logged with the line of the row it duplicates.
 */
export function dedupeExactRows<T extends Row>(
  table: string,
  rows: T[],
  describe: (r: T) => string,
): { rows: T[]; issues: Issue[] } {
  const firstLine = new Map<string, number>();
  const kept: T[] = [];
  const issues: Issue[] = [];
  for (const r of rows) {
    const fp = fingerprint(r);
    const first = firstLine.get(fp);
    if (first === undefined) {
      firstLine.set(fp, r.sourceLine);
      kept.push(r);
    } else {
      issues.push(
        issue("exact_duplicate_row", table, rowRef(undefined, r.sourceLine),
          `Identical to line ${first}: ${describe(r)}`,
          `Duplicate excluded; line ${first} kept`),
      );
    }
  }
  return { rows: kept, issues };
}

/**
 * Enforce a unique id. Identical repeats are excluded (`duplicate_key`); repeats that
 * disagree keep the first row and log both versions (`conflicting_duplicate_key`).
 */
export function dedupeByKey<T extends Row>(
  table: string,
  rows: T[],
  /** Human name of the key, e.g. "po_line_id" or "(fg_code, rm_code, bom_version)". */
  key: string,
  keyOf: (r: T) => string,
): { rows: T[]; issues: Issue[] } {
  const seen = new Map<string, T>();
  const kept: T[] = [];
  const issues: Issue[] = [];
  for (const r of rows) {
    const id = keyOf(r);
    const prev = seen.get(id);
    if (!prev) {
      seen.set(id, r);
      kept.push(r);
      continue;
    }
    if (fingerprint(prev) === fingerprint(r)) {
      issues.push(
        issue("duplicate_key", table, rowRef(id, r.sourceLine),
          `${key} ${id} appears again; identical to line ${prev.sourceLine}`,
          `Duplicate excluded; line ${prev.sourceLine} kept`),
      );
    } else {
      issues.push(
        issue("conflicting_duplicate_key", table, rowRef(id, r.sourceLine),
          `${key} ${id} also on line ${prev.sourceLine} with different values. Kept: ${fingerprint(prev)}. Excluded: ${fingerprint(r)}`,
          `Line ${prev.sourceLine} kept (first seen); this row excluded`),
      );
    }
  }
  return { rows: kept, issues };
}

/**
 * Exclude rows whose `field` points to an id that does not exist. Without this the
 * database foreign keys would reject the whole load. NULL is allowed (optional link).
 */
export function dropUnknownReferences<T extends Row>(
  table: string,
  rows: T[],
  field: keyof T & string,
  validIds: ReadonlySet<string>,
  parentTable: string,
  keyOf: (r: T) => string | undefined,
): { rows: T[]; issues: Issue[] } {
  const kept: T[] = [];
  const issues: Issue[] = [];
  for (const r of rows) {
    const v = r[field];
    if (v === null || v === undefined || validIds.has(String(v))) {
      kept.push(r);
    } else {
      issues.push(
        issue("unknown_reference", table, rowRef(keyOf(r), r.sourceLine),
          `${field} "${String(v)}" does not exist in ${parentTable}`,
          "Row excluded (it cannot be linked to anything)"),
      );
    }
  }
  return { rows: kept, issues };
}

/**
 * Exclude rows whose quantity is below `min` (1 for "must be positive",
 * 0 for "may be zero"). A zero or negative order/receipt quantity cannot be used safely.
 */
export function dropQtyOutOfRange<T extends Row>(
  table: string,
  rows: T[],
  field: keyof T & string,
  min: 0 | 1,
  keyOf: (r: T) => string | undefined,
): { rows: T[]; issues: Issue[] } {
  const kept: T[] = [];
  const issues: Issue[] = [];
  for (const r of rows) {
    const v = Number(r[field]);
    if (v >= min) kept.push(r);
    else
      issues.push(
        issue("qty_out_of_range", table, rowRef(keyOf(r), r.sourceLine),
          `${field} = ${v} (must be ${min === 1 ? "> 0" : ">= 0"})`,
          "Row excluded"),
      );
  }
  return { rows: kept, issues };
}
