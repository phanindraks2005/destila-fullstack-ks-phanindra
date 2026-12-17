"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EMPTY_FILTERS, type Facet, type Filters } from "@/lib/inbox/model";
import { inboxQuery, readInboxState, type Mode } from "@/lib/inbox/url";

/**
 * The inbox's mode and filters, read from the URL and changed with history.pushState
 * (same pattern as the drill-down, D-037): shareable links, Back undoes a filter.
 * Typing in search uses replaceState, so Back does not step through every letter.
 */
export function useInboxState() {
  const sp = useSearchParams();
  const pathname = usePathname();
  const fromUrl = useMemo(() => readInboxState(new URLSearchParams(sp.toString())), [sp]);
  // The screen follows a local copy, set at once on every change (a checkbox shows its new
  // state on the same frame); the URL is written with it. When the URL changes from outside
  // (Back, Forward, a shared link) the local copy is reset from it.
  const [local, setLocal] = useState(fromUrl);
  const [lastUrl, setLastUrl] = useState(sp.toString());
  if (sp.toString() !== lastUrl) {
    setLastUrl(sp.toString());
    const urlNow = inboxQuery(new URLSearchParams(sp.toString()), fromUrl.mode, fromUrl.filters);
    if (urlNow !== inboxQuery(new URLSearchParams(sp.toString()), local.mode, local.filters)) setLocal(fromUrl);
  }
  // Back / Forward: read the URL itself. Next may not have synced a pushState made a moment
  // before (a quick Back after "Clear all"), and then useSearchParams would not change.
  useEffect(() => {
    const onPop = () => setLocal(readInboxState(new URLSearchParams(window.location.search)));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const { mode, filters } = local;

  const go = useCallback(
    (nextMode: Mode, next: Filters, replace = false) => {
      setLocal({ mode: nextMode, filters: next });
      const url = `${pathname}?${inboxQuery(new URLSearchParams(sp.toString()), nextMode, next)}`;
      if (replace) window.history.replaceState(null, "", url);
      else window.history.pushState(null, "", url);
    },
    [pathname, sp],
  );

  const toggle = useCallback(
    (facet: Facet, value: string) => {
      const cur = filters[facet];
      go(mode, { ...filters, [facet]: cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value] });
    },
    [filters, go, mode],
  );
  const setFacet = useCallback((facet: Facet, values: string[]) => go(mode, { ...filters, [facet]: values }), [filters, go, mode]);
  const setQuery = useCallback((q: string) => go(mode, { ...filters, q }, true), [filters, go, mode]);
  const clearAll = useCallback(() => go(mode, mode === "work" ? { ...EMPTY_FILTERS, owner: filters.owner } : EMPTY_FILTERS), [filters.owner, go, mode]);
  const setMode = useCallback((m: Mode) => go(m, m === "work" ? { ...filters, owner: filters.owner.slice(0, 1) } : filters), [filters, go]);
  const setOwner = useCallback((owner: string | null) => go("work", { ...filters, owner: owner ? [owner] : [] }), [filters, go]);

  return { mode, filters, toggle, setFacet, setQuery, clearAll, setMode, setOwner };
}
