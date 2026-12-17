/**
 * The Problems inbox: the count-once rule (D-045), filters, the tree, urgency and "call first".
 * A tiny fixture first, then the real export (skipped without ./data).
 */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanAll } from "@/lib/data/clean";
import { readAllTables } from "@/lib/data/load";
import {
  applyFilters,
  buildTree,
  byUrgency,
  callFirst,
  EMPTY_FILTERS,
  facetCounts,
  FACETS,
  naiveSums,
  productKey,
  toInboxRows,
  totals,
  type InboxRow,
} from "@/lib/inbox/model";
import { inboxQuery, readInboxState } from "@/lib/inbox/url";

let id = 0;
function row(p: Partial<InboxRow>): InboxRow {
  return {
    id: ++id,
    customer: "Acme",
    soId: "SO-1",
    soDueDate: "2026-12-31",
    soValue: 1000,
    fgCode: "FG-A",
    fgName: "Hob A",
    buildDate: "2026-12-20",
    plannedQty: 10,
    valueAtRisk: 300,
    rmCode: "RM-1",
    rmName: "Glass",
    qtyNeeded: 10,
    qtyUsable: 0,
    stage: "PO raised (with supplier)",
    owner: "Asha",
    daysInStage: 5,
    rootCause: "Supplier late",
    severity: "Warning",
    vendor: "V1",
    poId: "PO-1",
    link: null,
    ...p,
  };
}

// Order SO-1 (₹1,000) has product A (₹300, three missing parts) and product B (₹200, one part).
// Order SO-2 (₹500, other customer) has product C with no value (unknown), two parts.
const rows: InboxRow[] = [
  row({ rmCode: "RM-1", owner: "Asha", vendor: "V1", severity: "Critical", buildDate: "2026-12-18" }),
  row({ rmCode: "RM-2", owner: "Ravi", vendor: "V2", poId: "PO-2", severity: "Critical", buildDate: "2026-12-18", stage: "Received, short" }),
  row({ rmCode: "RM-3", owner: "Asha", vendor: null, poId: null, severity: "Critical", buildDate: "2026-12-18", stage: "PO not raised" }),
  row({ fgCode: "FG-B", fgName: "Hob B", valueAtRisk: 200, rmCode: "RM-1", owner: "Asha", vendor: "V1", poId: "PO-1", daysInStage: 9 }),
  row({ customer: "Bolt", soId: "SO-2", soValue: 500, fgCode: "FG-C", fgName: "Chimney C", valueAtRisk: null, rmCode: "RM-4", owner: "Asha", vendor: "V1", poId: "PO-3", severity: "Watch" }),
  row({ customer: "Bolt", soId: "SO-2", soValue: 500, fgCode: "FG-C", fgName: "Chimney C", valueAtRisk: null, rmCode: "RM-5", owner: "Ravi", vendor: "V2", poId: "PO-4", severity: "Watch" }),
];

describe("count once (fixture)", () => {
  it("counts each product's value once and each order's value once", () => {
    const t = totals(rows);
    expect(t).toMatchObject({ parts: 6, products: 3, orders: 2, customers: 2, valueAtRisk: 500, unknownProducts: 1, orderValue: 1500, critical: 3 });
    // The trap: adding rows counts product A three times and SO-1 four times.
    expect(naiveSums(rows)).toEqual({ valueAtRisk: 300 * 3 + 200, orderValue: 1000 * 4 + 500 * 2 });
  });

  it("never turns an unknown value into ₹0 for a product", () => {
    const c = totals(rows.filter((r) => r.soId === "SO-2"));
    expect(c.valueAtRisk).toBe(0);
    expect(c.unknownProducts).toBe(c.products);
  });

  it("a filtered view still counts a product once, however many of its parts match", () => {
    const asha = applyFilters(rows, { ...EMPTY_FILTERS, owner: ["Asha"] });
    expect(asha).toHaveLength(4);
    expect(totals(asha).valueAtRisk).toBe(500); // A (300) once + B (200); C unknown
  });

  it("customer values add up to the total; owner values may overlap (and say so)", () => {
    const t = totals(rows);
    const byCustomer = facetCounts(rows, EMPTY_FILTERS, "customer");
    expect(byCustomer.reduce((a, c) => a + c.valueAtRisk, 0)).toBe(t.valueAtRisk);
    expect(byCustomer.reduce((a, c) => a + c.parts, 0)).toBe(t.parts);
    const byOwner = facetCounts(rows, EMPTY_FILTERS, "owner");
    expect(byOwner.reduce((a, c) => a + c.parts, 0)).toBe(t.parts); // parts always add up
    expect(byOwner.reduce((a, c) => a + c.valueAtRisk, 0)).toBeGreaterThan(t.valueAtRisk); // A waits on Asha and Ravi
  });

  it("the tree's group rows add up at every level", () => {
    const tree = buildTree(rows);
    const t = totals(rows);
    expect(tree.reduce((a, c) => a + c.totals.valueAtRisk, 0)).toBe(t.valueAtRisk);
    expect(tree.reduce((a, c) => a + c.totals.orderValue, 0)).toBe(t.orderValue);
    for (const c of tree) {
      expect(c.orders.reduce((a, o) => a + o.totals.valueAtRisk, 0)).toBe(c.totals.valueAtRisk);
      expect(c.orders.reduce((a, o) => a + o.totals.parts, 0)).toBe(c.totals.parts);
      for (const o of c.orders) {
        expect(o.products.reduce((a, p) => a + (p.valueAtRisk ?? 0), 0)).toBe(o.totals.valueAtRisk);
        expect(o.products.reduce((a, p) => a + p.parts.length, 0)).toBe(o.totals.parts);
      }
    }
    expect(tree[0].customer).toBe("Acme"); // most value first
  });
});

describe("filters, search, urgency, call first (fixture)", () => {
  it("facet counts apply the other filters but not their own", () => {
    const f = { ...EMPTY_FILTERS, stage: ["Received, short"], owner: ["Ravi"] };
    const stages = facetCounts(rows, f, "stage");
    expect(stages.map((s) => s.key)).toEqual(["PO not raised", "PO raised (with supplier)", "Received, short"]); // stage order, all present
    expect(stages.find((s) => s.key === "PO raised (with supplier)")!.parts).toBe(1); // Ravi's other part
    expect(stages.find((s) => s.key === "Received, short")!.selected).toBe(true);
  });

  it("searches order, product, part, PO and supplier", () => {
    const q = (s: string) => applyFilters(rows, { ...EMPTY_FILTERS, q: s }).length;
    expect(q("so-2")).toBe(2);
    expect(q("chimney")).toBe(2);
    expect(q("RM-1")).toBe(2);
    expect(q("PO-4")).toBe(1);
    expect(q("v2 so-1")).toBe(1); // every word must match
    expect(q("nothing like this")).toBe(0);
  });

  it("orders work most urgent first: severity, then build date, then days in stage", () => {
    const sorted = [...rows].sort(byUrgency);
    expect(sorted.slice(0, 3).every((r) => r.severity === "Critical")).toBe(true);
    expect(sorted[3].severity).toBe("Warning");
    expect(sorted.at(-1)!.severity).toBe("Watch");
    const a = row({ severity: "Warning", buildDate: "2026-12-20", daysInStage: 3 });
    const b = row({ severity: "Warning", buildDate: "2026-12-20", daysInStage: 30 });
    expect([a, b].sort(byUrgency)[0]).toBe(b);
  });

  it("ranks suppliers by the value they hold up, each product once, and skips rows with no supplier", () => {
    const calls = callFirst(rows.filter((r) => r.owner === "Asha"));
    expect(calls.map((c) => c.vendor)).toEqual(["V1"]);
    expect(calls[0].valueAtRisk).toBe(500); // A + B, each once; C unknown
    expect(calls[0].unknownProducts).toBe(1);
    expect(calls[0].pos.map((p) => p.poId).sort()).toEqual(["PO-1", "PO-3"]);
    const all = callFirst(rows);
    expect(all.map((c) => c.vendor)).toEqual(["V1", "V2"]);
  });

  it("keeps the state in the URL and reads it back", () => {
    const f = { ...EMPTY_FILTERS, owner: ["Rohan Mehta"], stage: ["Received, short", "Partly received"], vendor: ["Ganga Wires & Harness"], q: "PO-48" };
    const qs = inboxQuery(new URLSearchParams("month=2026-12&asOf=2026-12-15&drop=me"), "work", f);
    expect(qs).toContain("month=2026-12");
    expect(qs).not.toContain("drop");
    const back = readInboxState(new URLSearchParams(qs));
    expect(back.mode).toBe("work");
    for (const k of FACETS) expect(back.filters[k]).toEqual(f[k]);
    expect(back.filters.q).toBe("PO-48");
  });
});

// ---------------------------------------------------------------------------------
// The real export
// ---------------------------------------------------------------------------------

const DATA_DIR = "data";
describe.skipIf(!existsSync(`${DATA_DIR}/bonus`))("the real inbox export", { timeout: 60_000 }, () => {
  const { tables, issues } = cleanAll(readAllTables(DATA_DIR));
  const real = toInboxRows(tables.valueChainInbox as never, new Map(tables.products.map((p) => [p.productCode, p.name])), tables.productionPlan);

  it("has the data trap: the naive sums are 5x and 13x too big", () => {
    expect(real).toHaveLength(518);
    const naive = naiveSums(real);
    expect(naive.valueAtRisk / 1e7).toBeCloseTo(179.7, 1);
    expect(naive.orderValue / 1e7).toBeCloseTo(627.1, 1);
    const t = totals(real);
    expect(t.valueAtRisk / 1e7).toBeCloseTo(34.8, 1);
    expect(t.products).toBe(99);
    expect(t.orderValue / 1e7).toBeCloseTo(49.3, 1);
    expect(t.orders).toBe(46);
  });

  it("every row of a product has the same value, so 'once per product' is well defined", () => {
    const v = new Map<string, number | null>();
    for (const r of real) {
      const k = productKey(r);
      if (v.has(k)) expect(r.valueAtRisk).toBe(v.get(k));
      v.set(k, r.valueAtRisk);
    }
    const o = new Map<string, number>();
    for (const r of real) {
      if (o.has(r.soId)) expect(r.soValue).toBe(o.get(r.soId));
      o.set(r.soId, r.soValue);
    }
  });

  it("the 12 rows with no value are SO-128 / CH-60-BB: one product, value unknown", () => {
    const empty = real.filter((r) => r.valueAtRisk === null);
    expect(empty).toHaveLength(12);
    expect(new Set(empty.map((r) => `${r.soId}/${r.fgCode}`))).toEqual(new Set(["SO-128/CH-60-BB"]));
    expect(totals(real).unknownProducts).toBe(1);
  });

  it("totals add up on every view of the screen", () => {
    const t = totals(real);
    const tree = buildTree(real);
    expect(tree.reduce((a, c) => a + c.totals.valueAtRisk, 0)).toBeCloseTo(t.valueAtRisk, 2);
    expect(tree.reduce((a, c) => a + c.totals.parts, 0)).toBe(518);
    expect(tree.flatMap((c) => c.orders).reduce((a, o) => a + o.orderValue, 0)).toBeCloseTo(t.orderValue, 2);
    for (const f of ["stage", "severity", "owner", "customer"] as const) expect(facetCounts(real, EMPTY_FILTERS, f).reduce((a, c) => a + c.parts, 0)).toBe(518);
    expect(facetCounts(real, EMPTY_FILTERS, "customer").reduce((a, c) => a + c.valueAtRisk, 0)).toBeCloseTo(t.valueAtRisk, 2);
    // Severity is the same on every part of a product, so severity values add up too.
    expect(facetCounts(real, EMPTY_FILTERS, "severity").reduce((a, c) => a + c.valueAtRisk, 0)).toBeCloseTo(t.valueAtRisk, 2);
    expect(facetCounts(real, EMPTY_FILTERS, "stage").map((s) => s.parts)).toEqual([28, 77, 46, 132, 41, 13, 181]);
  });

  it("links every product to a plan line in our score: 39 in December's final plan, 60 in January's draft", () => {
    const links = new Map(real.map((r) => [productKey(r), r.link]));
    expect([...links.values()].every(Boolean)).toBe(true);
    const by = (s: string) => [...links.values()].filter((l) => l!.planStatus === s).length;
    expect(by("final")).toBe(39);
    expect(by("draft")).toBe(60);
    expect([...links.values()].filter((l) => l!.planStatus === "final").every((l) => l!.month === "2026-12")).toBe(true);
  });

  it("the loader records the finding in data_issues", () => {
    const rep = issues.filter((i) => i.issueType === "inbox_value_repeated");
    expect(rep).toHaveLength(2);
    expect(rep[0].details).toContain("Rs 179.7 cr");
    expect(rep[0].details).toContain("Rs 34.8 cr");
    expect(rep[1].details).toContain("Rs 627.1 cr");
    expect(rep[1].details).toContain("Rs 49.3 cr");
    expect(issues.filter((i) => i.issueType === "inbox_value_inconsistent")).toHaveLength(0);
  });
});
