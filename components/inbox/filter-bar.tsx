"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { activeCount, facetCounts, type Facet, type Filters, type InboxRow } from "@/lib/inbox/model";
import { units } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

export const FACET_LABEL: Record<Facet, string> = {
  customer: "Customer",
  owner: "Owner",
  stage: "Stage",
  severity: "Severity",
  vendor: "Supplier",
  cause: "Root cause",
};

/**
 * Six multi-select filters, a search box, and the active filters as removable chips.
 * Each option shows how many problems it has with the other filters applied.
 */
export function FilterBar({
  rows,
  filters,
  facets,
  onSetFacet,
  onToggle,
  onQuery,
  onClearAll,
  shown,
}: {
  rows: InboxRow[];
  filters: Filters;
  facets: Facet[];
  onSetFacet: (f: Facet, v: string[]) => void;
  onToggle: (f: Facet, v: string) => void;
  onQuery: (q: string) => void;
  onClearAll: () => void;
  shown: number;
}) {
  const [q, setQ] = useState(filters.q);
  const searchRef = useRef<HTMLInputElement>(null);
  const chipsRef = useRef<HTMLUListElement>(null);
  // Keep the box in step when the URL changes from elsewhere (Back, "Clear all").
  const [lastQ, setLastQ] = useState(filters.q);
  if (filters.q !== lastQ) {
    setLastQ(filters.q);
    setQ(filters.q);
  }
  useEffect(() => {
    if (q === filters.q) return;
    const t = setTimeout(() => onQuery(q), 250);
    return () => clearTimeout(t);
  }, [q, filters.q, onQuery]);

  const chips = facets.flatMap((f) => filters[f].map((v) => ({ f, v })));
  const active = activeCount({ ...filters, owner: facets.includes("owner") ? filters.owner : [] });

  // A removed chip disappears: once the list has re-rendered, move focus to the chip now in
  // its place, else to the search box, so focus never falls back to the page (D-042).
  const refocus = useRef<number | null>(null);
  const chipKey = chips.map((c) => `${c.f}|${c.v}`).join("~");
  useEffect(() => {
    const i = refocus.current;
    if (i === null) return;
    refocus.current = null;
    const next = chipsRef.current?.querySelectorAll<HTMLButtonElement>("[data-chip]");
    (next?.length ? next[Math.min(i, next.length - 1)] : searchRef.current)?.focus();
  }, [chipKey]);
  const removeChip = (i: number, f: Facet, v: string) => {
    refocus.current = i;
    onToggle(f, v);
  };

  return (
    <div className="space-y-3" data-testid="filter-bar">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex min-w-[18rem] flex-1 items-center">
          <span className="sr-only">Search orders, products, parts, POs and suppliers</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 size-5 text-muted-foreground" />
          <input
            ref={searchRef}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onQuery(q)}
            placeholder="Search order, product, part, PO or supplier"
            className="h-11 w-full rounded-md border border-input bg-card pl-10 pr-3 text-base placeholder:text-muted-foreground"
            data-testid="inbox-search"
          />
        </label>
        {facets.map((f) => (
          <FacetMenu key={f} facet={f} rows={rows} filters={filters} onChange={(v) => onSetFacet(f, v)} />
        ))}
      </div>

      <div className="flex min-h-9 flex-wrap items-center gap-2">
        <p className="mr-2 text-base" aria-live="polite" data-testid="inbox-count">
          Showing <span className="tabular font-semibold">{units(shown)}</span> of <span className="tabular">{units(rows.length)}</span> problems
        </p>
        {chips.length > 0 && (
          <ul ref={chipsRef} className="flex flex-wrap items-center gap-2" aria-label="Active filters">
            {chips.map((c, i) => (
              <li key={`${c.f}|${c.v}`}>
                <button
                  type="button"
                  data-chip
                  onClick={() => removeChip(i, c.f, c.v)}
                  aria-label={`Remove filter ${FACET_LABEL[c.f]}: ${c.v}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-input bg-card py-1 pl-3 pr-2 text-base hover:bg-muted"
                >
                  <span className="text-muted-foreground">{FACET_LABEL[c.f]}:</span> {c.v}
                  <X aria-hidden className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {filters.q.trim() && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              onQuery("");
              searchRef.current?.focus();
            }}
            aria-label={`Remove search: ${filters.q}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-input bg-card py-1 pl-3 pr-2 text-base hover:bg-muted"
          >
            <span className="text-muted-foreground">Search:</span> {filters.q}
            <X aria-hidden className="size-4" />
          </button>
        )}
        {active > 0 && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              onClearAll();
              searchRef.current?.focus();
            }}
            className="rounded-md px-2 py-1 text-base font-semibold text-info underline-offset-4 hover:underline"
          >
            Clear all
          </button>
        )}
      </div>
    </div>
  );
}

function FacetMenu({ facet, rows, filters, onChange }: { facet: Facet; rows: InboxRow[]; filters: Filters; onChange: (v: string[]) => void }) {
  const counts = facetCounts(rows, filters, facet);
  const sel = filters[facet];
  const id = useId();
  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          "inline-flex h-11 items-center gap-1.5 rounded-md border border-input bg-card px-3 text-base hover:bg-muted",
          sel.length > 0 && "border-info bg-info-soft font-semibold",
        )}
        aria-label={`${FACET_LABEL[facet]} filter${sel.length ? `, ${sel.length} chosen` : ""}`}
        data-facet={facet}
      >
        {FACET_LABEL[facet]}
        {sel.length > 0 && <span className="tabular rounded-full bg-info px-1.5 text-sm text-white">{sel.length}</span>}
        <ChevronDown aria-hidden className="size-4" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 gap-1 p-2">
        <fieldset>
          <legend id={id} className="px-2 pb-1 pt-1 text-sm font-semibold text-muted-foreground">
            {FACET_LABEL[facet]}: problems with the other filters
          </legend>
          <ul className="max-h-80 overflow-y-auto">
            {counts.map((c) => (
              <li key={c.key}>
                <label className={cn("flex cursor-pointer items-center gap-3 rounded-[6px] px-2 py-2 text-base hover:bg-muted", c.parts === 0 && !c.selected && "text-muted-foreground")}>
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--info)]"
                    checked={c.selected}
                    onChange={() => onChange(c.selected ? sel.filter((v) => v !== c.key) : [...sel, c.key])}
                  />
                  <span className="min-w-0 flex-1">{c.key}</span>
                  <span className="tabular text-sm text-muted-foreground">{units(c.parts)}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        {sel.length > 0 && (
          <button type="button" onClick={() => onChange([])} className="mx-2 mb-1 self-start rounded-sm text-sm font-semibold text-info underline-offset-4 hover:underline">
            Clear {FACET_LABEL[facet].toLowerCase()}
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
