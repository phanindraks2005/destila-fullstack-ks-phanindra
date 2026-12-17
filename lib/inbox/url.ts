/**
 * The inbox's state in the URL, so a filtered view can be shared:
 *   /inbox?mode=work&owner=Rohan+Mehta&stage=Received%2C+short&q=PO-4827
 * Facets repeat (?owner=A&owner=B). month / asOf are kept for the other screens' links.
 */
import { EMPTY_FILTERS, FACETS, type Filters } from "./model";

export type Mode = "overview" | "work";

type Search = Record<string, string | string[] | undefined> | URLSearchParams;

function all(sp: Search, k: string): string[] {
  if (sp instanceof URLSearchParams) return sp.getAll(k).filter(Boolean);
  const v = sp[k];
  return (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean);
}

export function readInboxState(sp: Search): { mode: Mode; filters: Filters } {
  const filters: Filters = { ...EMPTY_FILTERS, q: all(sp, "q")[0] ?? "" };
  for (const f of FACETS) filters[f] = [...new Set(all(sp, f))];
  return { mode: all(sp, "mode")[0] === "work" ? "work" : "overview", filters };
}

/** Query string for a state, keeping the other params (month, asOf) of `base`. */
export function inboxQuery(base: URLSearchParams, mode: Mode, f: Filters): string {
  const p = new URLSearchParams();
  for (const k of ["month", "asOf"]) {
    const v = base.get(k);
    if (v) p.set(k, v);
  }
  if (mode === "work") p.set("mode", "work");
  for (const k of FACETS) for (const v of f[k]) p.append(k, v);
  if (f.q.trim()) p.set("q", f.q.trim());
  return p.toString();
}
