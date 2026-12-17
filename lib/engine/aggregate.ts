/**
 * Roll plan lines up: plan line -> product -> order -> day -> month, plus flat
 * month-level views by order, product and customer.
 *
 * "Totals add up": every parent's expected units / value is the SUM of its children's
 * (not re-derived), so the same number appears on every screen. Ranges (P10-P90) come
 * from summing the per-run results of the lines below, because percentiles do not add.
 */
import type { PlanLineState } from "./asOf";
import type { Range, ScoreNode } from "./types";

export interface LineRuns {
  line: PlanLineState;
  /** Units on time per run: already built on time + simulated. */
  onTime: Float64Array;
  /** Units by month end per run. */
  byMonthEnd: Float64Array;
  expected: number;
  expectedByMonthEnd: number;
}

export interface Labels {
  product: (code: string) => string;
  customer: (id: string) => string;
}

export function percentile(values: Float64Array, p: number): number {
  if (values.length === 0) return 0;
  const sorted = Float64Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))))];
}

const sumBy = <T>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);

/** Build a node from lines (leaf) or from child nodes (parent: totals = sum of children). */
function makeNode(
  id: string,
  level: ScoreNode["level"],
  label: string,
  members: LineRuns[],
  children?: ScoreNode[],
): ScoreNode {
  const R = members[0]?.onTime.length ?? 0;
  const units = new Float64Array(R);
  const value = new Float64Array(R);
  for (const m of members) {
    const price = m.line.unitPrice;
    for (let r = 0; r < R; r++) {
      units[r] += m.onTime[r];
      if (price !== null) value[r] += m.onTime[r] * price;
    }
  }
  const known = members.filter((m) => m.line.unitPrice !== null);
  const plannedUnits = sumBy(members, (m) => m.line.plannedQty);
  const plannedValue = sumBy(known, (m) => m.line.plannedQty * m.line.unitPrice!);
  const src = children ?? null;
  const expectedUnits = src ? sumBy(src, (c) => c.expectedUnits) : sumBy(members, (m) => m.expected);
  const expectedValue = src ? sumBy(src, (c) => c.expectedValue) : sumBy(known, (m) => m.expected * m.line.unitPrice!);
  const expectedByMonthEnd = src ? sumBy(src, (c) => c.expectedByMonthEnd) : sumBy(members, (m) => m.expectedByMonthEnd);
  const builtOnTime = src ? sumBy(src, (c) => c.builtOnTime) : sumBy(members, (m) => m.line.builtOnTime);
  const unitsRange: Range = { p10: percentile(units, 0.1), p90: percentile(units, 0.9) };
  const valueRange: Range = { p10: percentile(value, 0.1), p90: percentile(value, 0.9) };
  return {
    id,
    level,
    label,
    plannedUnits,
    plannedValue,
    unknownValueUnits: plannedUnits - sumBy(known, (m) => m.line.plannedQty),
    builtOnTime,
    expectedUnits,
    expectedValue,
    unitsRange,
    valueRange,
    score: plannedUnits ? expectedUnits / plannedUnits : 0,
    valueScore: plannedValue ? expectedValue / plannedValue : null,
    scoreRange: plannedUnits
      ? { p10: unitsRange.p10 / plannedUnits, p90: unitsRange.p90 / plannedUnits }
      : { p10: 0, p90: 0 },
    expectedByMonthEnd,
    children,
  };
}

function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(x);
  }
  return new Map([...m.entries()].sort((a, b) => a[0].localeCompare(b[0])));
}

export function buildTree(month: string, lines: LineRuns[], labels: Labels) {
  // month -> day -> order -> product
  const days = [...groupBy(lines, (l) => l.line.buildDate)].map(([day, dayLines]) => {
    const orders = [...groupBy(dayLines, (l) => l.line.soId)].map(([so, soLines]) => {
      const products = [...groupBy(soLines, (l) => l.line.fgCode)].map(([fg, fgLines]) =>
        makeNode(`${day}|${so}|${fg}`, "product", `${fg} · ${labels.product(fg)}`, fgLines),
      );
      return makeNode(`${day}|${so}`, "order", `${so} · ${labels.customer(soLines[0].line.customerId)}`, soLines, products);
    });
    return makeNode(day, "day", day, dayLines, orders);
  });
  const tree = makeNode(month, "month", month, lines, days);

  // flat month-level views
  const byOrder = [...groupBy(lines, (l) => l.line.soId)].map(([so, soLines]) => {
    const products = [...groupBy(soLines, (l) => l.line.fgCode)].map(([fg, fgLines]) =>
      makeNode(`${so}|${fg}`, "product", `${fg} · ${labels.product(fg)}`, fgLines),
    );
    return makeNode(so, "order", `${so} · ${labels.customer(soLines[0].line.customerId)}`, soLines, products);
  });
  const byProduct = [...groupBy(lines, (l) => l.line.fgCode)].map(([fg, fgLines]) =>
    makeNode(fg, "product", `${fg} · ${labels.product(fg)}`, fgLines),
  );
  const byCustomer = [...groupBy(lines, (l) => l.line.customerId)].map(([c, cLines]) =>
    makeNode(c, "customer", labels.customer(c), cLines),
  );
  return { tree, byOrder, byProduct, byCustomer };
}
