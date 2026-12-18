/**
 * URL state shared by every screen: ?month=2026-12&asOf=2026-12-15 plus the drill-down
 * (?day=, &order=, &line=, &po=). Links are shareable and Back closes one level.
 */
import { DATA_TODAY } from "@/lib/data/constants";

/** The four months in the data, and whether each month's latest plan is final or a draft (the data's plan_status). */
export const MONTHS = [
  { id: "2026-10", label: "Oct", plan: "final" },
  { id: "2026-11", label: "Nov", plan: "final" },
  { id: "2026-12", label: "Dec", plan: "final" },
  { id: "2027-01", label: "Jan draft", plan: "draft" },
] as const;

/** First and last date the data can be read "as of": the first plan day to the data's today. */
export const AS_OF_MIN = "2026-10-01";
export const AS_OF_MAX = DATA_TODAY;
export const DEFAULT_MONTH = DATA_TODAY.slice(0, 7);

export interface View {
  month: string;
  asOf: string;
}

type Search = Record<string, string | string[] | undefined> | URLSearchParams;

function get(sp: Search, k: string): string | undefined {
  if (sp instanceof URLSearchParams) return sp.get(k) ?? undefined;
  const v = sp[k];
  return Array.isArray(v) ? v[0] : v;
}

/** Read month / asOf from the URL; anything invalid falls back to the defaults. */
export function viewOf(sp: Search): View {
  const m = get(sp, "month");
  const a = get(sp, "asOf");
  const month = MONTHS.some((x) => x.id === m) ? m! : DEFAULT_MONTH;
  const asOf = a && /^\d{4}-\d{2}-\d{2}$/.test(a) && !Number.isNaN(Date.parse(a)) ? (a < AS_OF_MIN ? AS_OF_MIN : a > AS_OF_MAX ? AS_OF_MAX : a) : AS_OF_MAX;
  return { month, asOf };
}

export function get1(sp: Search, k: string): string | undefined {
  return get(sp, k);
}

/** A link to `path` keeping month / asOf, plus extra params. */
export function href(path: string, view: View, extra: Record<string, string | undefined> = {}): string {
  const p = new URLSearchParams({ month: view.month, asOf: view.asOf });
  for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
  return `${path}?${p.toString()}`;
}
