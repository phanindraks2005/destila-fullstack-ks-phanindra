/**
 * The Value Chain Inbox (bonus): the company's own export of open part problems, one row
 * per part per product per order. Pure: no database, no Next.js.
 *
 * THE COUNT-ONCE RULE (D-045). The export repeats money on every row:
 *  - value_at_risk is the PRODUCT's value (order x product x build date) and is repeated on
 *    every part row of that product. Summing rows counts a product once per missing part.
 *  - so_value is the ORDER's value and is repeated on every row of the order.
 * So every total here counts each product once (by productKey) and each order once (by
 * soId), whatever rows are selected. A product with an empty value is "value unknown":
 * counted in products, never as ₹0.
 */

export const STAGES = [
  "BOM not approved",
  "PO not raised",
  "PO awaiting approval",
  "PO raised (with supplier)",
  "Partly received",
  "In quality check",
  "Received, short",
] as const;
export type Stage = (typeof STAGES)[number];

export const SEVERITIES = ["Critical", "Warning", "Watch"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** Where an inbox product sits in our own score: its plan line (December final or January draft). */
export interface PlanLink {
  month: string;
  planLineId: string;
  planStatus: "final" | "draft";
}

export interface InboxRow {
  id: number;
  customer: string;
  soId: string;
  soDueDate: string;
  soValue: number;
  fgCode: string;
  fgName: string;
  buildDate: string;
  plannedQty: number;
  /** The product's value at risk (repeated on its part rows). null = unknown. */
  valueAtRisk: number | null;
  rmCode: string;
  rmName: string;
  qtyNeeded: number;
  qtyUsable: number;
  stage: Stage;
  owner: string;
  daysInStage: number;
  rootCause: string;
  severity: Severity;
  vendor: string | null;
  poId: string | null;
  link: PlanLink | null;
}

/** One product = one order x product x build date. value_at_risk repeats within it. */
export const productKey = (r: Pick<InboxRow, "soId" | "fgCode" | "buildDate">) => `${r.soId}|${r.fgCode}|${r.buildDate}`;

// ---------------------------------------------------------------------------------
// Totals, counted once
// ---------------------------------------------------------------------------------

export interface Totals {
  /** Part rows (problems). Each row is one part of one product: rows do add up. */
  parts: number;
  products: number;
  orders: number;
  customers: number;
  /** Sum of value_at_risk, each product once; unknown values left out (see unknownProducts). */
  valueAtRisk: number;
  /** Products whose value at risk is empty in the export. */
  unknownProducts: number;
  /** Sum of so_value, each order once. */
  orderValue: number;
  critical: number;
}

export function totals(rows: readonly InboxRow[]): Totals {
  const products = new Map<string, number | null>();
  const orders = new Map<string, number>();
  const customers = new Set<string>();
  let critical = 0;
  for (const r of rows) {
    products.set(productKey(r), r.valueAtRisk);
    orders.set(r.soId, r.soValue);
    customers.add(r.customer);
    if (r.severity === "Critical") critical++;
  }
  let valueAtRisk = 0;
  let unknownProducts = 0;
  for (const v of products.values()) {
    if (v === null) unknownProducts++;
    else valueAtRisk += v;
  }
  let orderValue = 0;
  for (const v of orders.values()) orderValue += v;
  return { parts: rows.length, products: products.size, orders: orders.size, customers: customers.size, valueAtRisk, unknownProducts, orderValue, critical };
}

/** What NOT to do, kept for the tests and the data notes: every row's value added up. */
export function naiveSums(rows: readonly InboxRow[]): { valueAtRisk: number; orderValue: number } {
  return { valueAtRisk: rows.reduce((a, r) => a + (r.valueAtRisk ?? 0), 0), orderValue: rows.reduce((a, r) => a + r.soValue, 0) };
}

// ---------------------------------------------------------------------------------
// Filters (they live in the URL)
// ---------------------------------------------------------------------------------

export const FACETS = ["customer", "owner", "stage", "severity", "vendor", "cause"] as const;
export type Facet = (typeof FACETS)[number];

export type Filters = Record<Facet, string[]> & { q: string };

export const EMPTY_FILTERS: Filters = { customer: [], owner: [], stage: [], severity: [], vendor: [], cause: [], q: "" };

/** The row's value for a facet. A row with no supplier yet has vendor "No supplier yet". */
export const NO_VENDOR = "No supplier yet";
export function facetValue(r: InboxRow, f: Facet): string {
  switch (f) {
    case "customer":
      return r.customer;
    case "owner":
      return r.owner;
    case "stage":
      return r.stage;
    case "severity":
      return r.severity;
    case "vendor":
      return r.vendor ?? NO_VENDOR;
    case "cause":
      return r.rootCause;
  }
}

/** Free-text search: order, product, part, PO, supplier (and customer), case and spacing ignored. */
export function matchesText(r: InboxRow, q: string): boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [r.soId, r.fgCode, r.fgName, r.rmCode, r.rmName, r.poId ?? "", r.vendor ?? "", r.customer].join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** Rows that pass every filter, except `skip` (for a facet's own counts: see facetCounts). */
export function applyFilters(rows: readonly InboxRow[], f: Filters, skip?: Facet): InboxRow[] {
  return rows.filter((r) => FACETS.every((k) => k === skip || !f[k].length || f[k].includes(facetValue(r, k))) && matchesText(r, f.q));
}

export function activeCount(f: Filters): number {
  return FACETS.reduce((a, k) => a + f[k].length, 0) + (f.q.trim() ? 1 : 0);
}

export interface FacetCount {
  key: string;
  parts: number;
  products: number;
  /** Value of the products this group touches, each once within the group. */
  valueAtRisk: number;
  unknownProducts: number;
  selected: boolean;
}

/**
 * Counts for each option of a facet, with every OTHER filter applied (so choosing a stage
 * still shows the other stages to add). Part counts add up to the filtered parts; values
 * add up only for customer (a product has one customer). A product waiting on two owners,
 * stages or suppliers counts for each of them (D-045): the screen says so.
 */
export function facetCounts(rows: readonly InboxRow[], f: Filters, facet: Facet): FacetCount[] {
  const base = applyFilters(rows, f, facet);
  const groups = new Map<string, InboxRow[]>();
  for (const r of base) {
    const k = facetValue(r, facet);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  // Every option that exists in the data is listed, even when the other filters leave it empty.
  for (const r of rows) if (!groups.has(facetValue(r, facet))) groups.set(facetValue(r, facet), []);
  const out = [...groups].map(([key, rs]) => {
    const t = totals(rs);
    return { key, parts: t.parts, products: t.products, valueAtRisk: t.valueAtRisk, unknownProducts: t.unknownProducts, selected: f[facet].includes(key) };
  });
  const order = facet === "stage" ? (STAGES as readonly string[]) : facet === "severity" ? (SEVERITIES as readonly string[]) : null;
  return order
    ? out.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
    : out.sort((a, b) => b.valueAtRisk - a.valueAtRisk || b.parts - a.parts || a.key.localeCompare(b.key));
}

// ---------------------------------------------------------------------------------
// The list: Customer > Order > Product > Part
// ---------------------------------------------------------------------------------

export interface ProductNode {
  key: string;
  soId: string;
  fgCode: string;
  fgName: string;
  buildDate: string;
  plannedQty: number;
  valueAtRisk: number | null;
  severity: Severity;
  link: PlanLink | null;
  parts: InboxRow[];
}
export interface OrderNode {
  key: string;
  soId: string;
  customer: string;
  dueDate: string;
  orderValue: number;
  totals: Totals;
  products: ProductNode[];
}
export interface CustomerNode {
  key: string;
  customer: string;
  totals: Totals;
  orders: OrderNode[];
}

const SEV_RANK: Record<Severity, number> = { Critical: 0, Warning: 1, Watch: 2 };
const STAGE_RANK = new Map<string, number>(STAGES.map((s, i) => [s, i]));

/** Most urgent first (D-046): severity, then build date, then the longest wait in the stage. */
export function byUrgency(a: InboxRow, b: InboxRow): number {
  return SEV_RANK[a.severity] - SEV_RANK[b.severity] || a.buildDate.localeCompare(b.buildDate) || b.daysInStage - a.daysInStage || a.id - b.id;
}

export function buildTree(rows: readonly InboxRow[]): CustomerNode[] {
  const byCustomer = new Map<string, InboxRow[]>();
  for (const r of rows) {
    if (!byCustomer.has(r.customer)) byCustomer.set(r.customer, []);
    byCustomer.get(r.customer)!.push(r);
  }
  const customers = [...byCustomer].map(([customer, crs]) => {
    const byOrder = new Map<string, InboxRow[]>();
    for (const r of crs) {
      if (!byOrder.has(r.soId)) byOrder.set(r.soId, []);
      byOrder.get(r.soId)!.push(r);
    }
    const orders = [...byOrder].map(([soId, ors]) => {
      const byProduct = new Map<string, InboxRow[]>();
      for (const r of ors) {
        const k = productKey(r);
        if (!byProduct.has(k)) byProduct.set(k, []);
        byProduct.get(k)!.push(r);
      }
      const products: ProductNode[] = [...byProduct].map(([key, prs]) => {
        const p = prs[0];
        return {
          key,
          soId,
          fgCode: p.fgCode,
          fgName: p.fgName,
          buildDate: p.buildDate,
          plannedQty: p.plannedQty,
          valueAtRisk: p.valueAtRisk,
          severity: [...prs].sort(byUrgency)[0].severity,
          link: p.link,
          parts: [...prs].sort((a, b) => (STAGE_RANK.get(a.stage) ?? 0) - (STAGE_RANK.get(b.stage) ?? 0) || byUrgency(a, b)),
        };
      });
      products.sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity] || a.buildDate.localeCompare(b.buildDate) || (b.valueAtRisk ?? 0) - (a.valueAtRisk ?? 0));
      return { key: soId, soId, customer, dueDate: ors[0].soDueDate, orderValue: ors[0].soValue, totals: totals(ors), products };
    });
    orders.sort((a, b) => b.totals.valueAtRisk - a.totals.valueAtRisk || a.soId.localeCompare(b.soId));
    return { key: customer, customer, totals: totals(crs), orders };
  });
  return customers.sort((a, b) => b.totals.valueAtRisk - a.totals.valueAtRisk || a.customer.localeCompare(b.customer));
}

// ---------------------------------------------------------------------------------
// My work: one owner's items and who to call first
// ---------------------------------------------------------------------------------

export interface SupplierCall {
  vendor: string;
  /** Value of the products this supplier's late parts hold up, each product once. */
  valueAtRisk: number;
  unknownProducts: number;
  products: number;
  critical: number;
  /** Earliest build date that waits on this supplier. */
  firstBuild: string;
  pos: { poId: string; parts: { rmCode: string; rmName: string; soId: string; stage: Stage; severity: Severity; buildDate: string; daysInStage: number }[] }[];
}

/**
 * "Call first" (D-047): an owner's suppliers, ranked by the value of the products they hold
 * up (each product once per supplier), then by critical parts, then by the earliest build.
 * Rows with no supplier yet (PO not raised / BOM not approved) are not calls: they are
 * listed with the owner's items instead.
 */
export function callFirst(rows: readonly InboxRow[]): SupplierCall[] {
  const byVendor = new Map<string, InboxRow[]>();
  for (const r of rows) {
    if (!r.vendor) continue;
    if (!byVendor.has(r.vendor)) byVendor.set(r.vendor, []);
    byVendor.get(r.vendor)!.push(r);
  }
  return [...byVendor]
    .map(([vendor, vrs]) => {
      const t = totals(vrs);
      const byPo = new Map<string, InboxRow[]>();
      for (const r of [...vrs].sort(byUrgency)) {
        const k = r.poId ?? "No PO";
        if (!byPo.has(k)) byPo.set(k, []);
        byPo.get(k)!.push(r);
      }
      return {
        vendor,
        valueAtRisk: t.valueAtRisk,
        unknownProducts: t.unknownProducts,
        products: t.products,
        critical: t.critical,
        firstBuild: vrs.reduce((m, r) => (r.buildDate < m ? r.buildDate : m), vrs[0].buildDate),
        pos: [...byPo].map(([poId, prs]) => ({
          poId,
          parts: prs.map((r) => ({ rmCode: r.rmCode, rmName: r.rmName, soId: r.soId, stage: r.stage, severity: r.severity, buildDate: r.buildDate, daysInStage: r.daysInStage })),
        })),
      };
    })
    .sort((a, b) => b.valueAtRisk - a.valueAtRisk || b.critical - a.critical || a.firstBuild.localeCompare(b.firstBuild) || a.vendor.localeCompare(b.vendor));
}

// ---------------------------------------------------------------------------------
// From the loader's rows
// ---------------------------------------------------------------------------------

/**
 * Raw inbox rows (database or CSV) to InboxRow: products.csv names (the loader flags any
 * mismatch), and the link to the plan line in our own score with the same order, product
 * and build date (the latest plan version of that month: final, else the draft).
 */
export function toInboxRows(
  raw: readonly {
    id?: number;
    sourceLine?: number;
    customer: string;
    soId: string;
    soDueDate: string;
    soValue: number;
    fgCode: string;
    fgName: string;
    buildDate: string;
    plannedQty: number;
    valueAtRisk: number | null;
    rmCode: string;
    rmName: string;
    qtyNeeded: number;
    qtyUsable: number;
    stage: string;
    owner: string;
    daysInStage: number;
    rootCause: string;
    severity: string;
    vendor: string | null;
    poId: string | null;
  }[],
  productNames: ReadonlyMap<string, string>,
  plan: readonly { planLineId: string; planVersion: string; planStatus: "final" | "draft"; buildDate: string; soId: string; fgCode: string }[],
): InboxRow[] {
  const lines = new Map<string, PlanLink>();
  // Final beats draft for the same month; within a status the later version string wins.
  const rank = (p: (typeof plan)[number]) => `${p.planStatus === "final" ? 1 : 0}|${p.planVersion}`;
  const best = new Map<string, (typeof plan)[number]>();
  for (const p of plan) {
    const k = productKey(p);
    const cur = best.get(k);
    if (!cur || rank(p) > rank(cur)) best.set(k, p);
  }
  for (const [k, p] of best) lines.set(k, { month: p.buildDate.slice(0, 7), planLineId: p.planLineId, planStatus: p.planStatus });
  return raw.map((r, i) => ({
    id: r.id ?? r.sourceLine ?? i + 1,
    customer: r.customer,
    soId: r.soId,
    soDueDate: r.soDueDate,
    soValue: Number(r.soValue),
    fgCode: r.fgCode,
    fgName: productNames.get(r.fgCode) ?? r.fgName,
    buildDate: r.buildDate,
    plannedQty: r.plannedQty,
    valueAtRisk: r.valueAtRisk === null || r.valueAtRisk === undefined ? null : Number(r.valueAtRisk),
    rmCode: r.rmCode,
    rmName: productNames.get(r.rmCode) ?? r.rmName,
    qtyNeeded: r.qtyNeeded,
    qtyUsable: r.qtyUsable,
    stage: r.stage as Stage,
    owner: r.owner,
    daysInStage: r.daysInStage,
    rootCause: r.rootCause,
    severity: r.severity as Severity,
    vendor: r.vendor ?? null,
    poId: r.poId ?? null,
    link: lines.get(productKey(r)) ?? null,
  }));
}
