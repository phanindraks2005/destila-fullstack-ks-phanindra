/**
 * Ctrl K search (UI v3 part 2, D-073). Pure: the index entries are built on the server
 * (lib/server/search.ts) from what is known on the as-of date; this file ranks them for a query
 * and groups them the way the approved design shows: a supplier, its purchase orders, and the
 * orders waiting on it. Every entry carries one useful fact ("69 days overdue", "+682 if
 * shipped", "approve") and the link that opens the right drill-down or page.
 */

export type SearchKind = "supplier" | "po" | "order" | "part" | "customer";

/** The colour of an entry's fact: lime only for "do this" (a gain), late colour for urgent. */
export type FactTone = "good" | "urgent" | "muted";

export interface SearchEntry {
  kind: SearchKind;
  /** What is shown first, in mono for IDs: "PO-4827", "SO-168", "Sunrise Glass Works". */
  key: string;
  /** One line about it: "Toughened glass 75cm silver · 69 days overdue". */
  text: string;
  /** The fact on the right: "+682 if shipped", "approve", "scorecard", "drill in". */
  fact: string;
  tone: FactTone;
  /** Where Enter goes (month and asOf are added by the client). */
  path: string;
  params: Record<string, string>;
  /** Lower-case words it is found by. */
  terms: string;
  /** Bigger = more important within its kind (gain, overdue days, units at risk). */
  weight: number;
  /** For POs and orders: the suppliers they wait on (so a supplier match can list them). */
  vendorIds?: string[];
  /** For suppliers: their id. */
  vendorId?: string;
}

export interface SearchGroup {
  id: string;
  heading: string;
  items: SearchEntry[];
}

const GROUP_LIMIT = 4;
const HEADINGS: Record<SearchKind, string> = { supplier: "Supplier", po: "Purchase orders", order: "Orders", part: "Parts", customer: "Customers" };

const norm = (s: string) => s.toLowerCase().replace(/[\s_]+/g, " ").trim();

/** How well an entry matches: 3 = its key starts with the query, 2 = a word starts with it, 1 = contains every word, 0 = no. */
export function matchScore(e: Pick<SearchEntry, "key" | "terms">, query: string): number {
  const q = norm(query);
  if (!q) return 0;
  const key = norm(e.key);
  const hay = `${key} ${e.terms}`;
  const words = q.split(" ");
  if (!words.every((w) => hay.includes(w))) {
    // "4827" finds PO-4827, "so168" finds SO-168.
    const bare = q.replace(/[^a-z0-9]/g, "");
    return bare.length >= 3 && key.replace(/[^a-z0-9]/g, "").includes(bare) ? 1 : 0;
  }
  if (key.startsWith(q)) return 3;
  if (hay.split(/[\s·,()/-]+/).some((w) => w.startsWith(words[0]))) return 2;
  return 1;
}

const byScore = (q: string) => (a: SearchEntry, b: SearchEntry) => matchScore(b, q) - matchScore(a, q) || b.weight - a.weight || a.key.localeCompare(b.key);

/**
 * The groups for a query. When the query names one supplier best, the design's layout:
 * that supplier, its purchase orders (biggest gain first) and the orders waiting on it.
 * Otherwise every kind that matches, best first, a few each.
 */
export function searchGroups(entries: readonly SearchEntry[], query: string): SearchGroup[] {
  const q = norm(query);
  if (!q) return [];
  const hits = entries.filter((e) => matchScore(e, q) > 0);
  const suppliers = hits.filter((e) => e.kind === "supplier").sort(byScore(q));
  const groups: SearchGroup[] = [];
  const top = suppliers[0];
  const oneSupplier = top && (suppliers.length === 1 || matchScore(top, q) > matchScore(suppliers[1], q));
  if (top && oneSupplier) {
    const v = top.vendorId!;
    const own = (k: SearchKind) =>
      [...entries.filter((e) => e.kind === k && e.vendorIds?.includes(v))].sort((a, b) => b.weight - a.weight || a.key.localeCompare(b.key)).slice(0, k === "po" ? 3 : 2);
    groups.push({ id: "supplier", heading: HEADINGS.supplier, items: [top] });
    const pos = own("po");
    if (pos.length) groups.push({ id: "po", heading: HEADINGS.po, items: pos });
    const orders = own("order");
    if (orders.length) groups.push({ id: "order", heading: `Orders waiting on ${top.key.split(" ")[0]}`, items: orders });
    const seen = new Set([top, ...pos, ...orders].map((e) => `${e.kind}|${e.key}`));
    // Anything else the words find (a part or customer of the same name), after the supplier.
    for (const k of ["part", "customer"] as const) {
      const rest = hits.filter((e) => e.kind === k && !seen.has(`${e.kind}|${e.key}`)).sort(byScore(q)).slice(0, 2);
      if (rest.length) groups.push({ id: k, heading: HEADINGS[k], items: rest });
    }
    return groups;
  }
  const order: SearchKind[] = ["supplier", "po", "order", "part", "customer"];
  // The kind whose best match is strongest goes first ("PO-48" lists POs before anything else).
  const best = (k: SearchKind) => Math.max(0, ...hits.filter((e) => e.kind === k).map((e) => matchScore(e, q)));
  for (const k of [...order].sort((a, b) => best(b) - best(a) || order.indexOf(a) - order.indexOf(b))) {
    const items = hits.filter((e) => e.kind === k).sort(byScore(q)).slice(0, GROUP_LIMIT);
    if (items.length) groups.push({ id: k, heading: suppliers.length > 1 && k === "supplier" ? "Suppliers" : HEADINGS[k], items });
  }
  return groups;
}

/** The link for an entry, keeping the screen's month and as-of date. */
export function entryHref(e: Pick<SearchEntry, "path" | "params">, view: { month: string; asOf: string }): string {
  const p = new URLSearchParams({ month: view.month, asOf: view.asOf, ...e.params });
  return `${e.path}?${p.toString()}`;
}
