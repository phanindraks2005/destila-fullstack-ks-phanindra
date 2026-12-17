"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { viewOf } from "@/lib/ui/params";

/** The drill-down levels, all in the URL: ?day=2026-12-22&order=SO-147&line=PL-00700&po=PO-4827 */
export interface DrillState {
  day?: string;
  order?: string;
  line?: string;
  po?: string;
  /** A part to point at on the product level (links from the problems inbox). */
  part?: string;
}

const KEYS = ["day", "order", "line", "po", "part"] as const;

export function drillHref(pathname: string, sp: URLSearchParams, next: DrillState): string {
  const p = new URLSearchParams(sp);
  // Keep links shareable: always name the month and the date.
  const view = viewOf(sp);
  p.set("month", view.month);
  p.set("asOf", view.asOf);
  for (const k of KEYS) p.delete(k);
  for (const k of KEYS) if (next[k]) p.set(k, next[k]!);
  return `${pathname}?${p.toString()}`;
}

/**
 * Read and change the drill-down. Changes use history.pushState: Next keeps
 * useSearchParams in step without asking the server again, and Back goes up one level.
 */
export function useDrill() {
  const sp = useSearchParams();
  const pathname = usePathname();
  const state = useMemo<DrillState>(() => {
    const s: DrillState = {};
    for (const k of KEYS) {
      const v = sp.get(k);
      if (v) s[k] = v;
    }
    return s;
  }, [sp]);
  const open = useCallback(
    (next: DrillState) => window.history.pushState(null, "", drillHref(pathname, new URLSearchParams(sp.toString()), next)),
    [pathname, sp],
  );
  const hrefOf = useCallback((next: DrillState) => drillHref(pathname, new URLSearchParams(sp.toString()), next), [pathname, sp]);
  const isOpen = KEYS.some((k) => state[k]);
  return { state, open, hrefOf, isOpen };
}

/** A link into the drill-down: a real href (new tab works), opened in place on a plain click. */
export function DrillLink({ to, className, children, ...rest }: { to: DrillState; className?: string; children: React.ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  const { open, hrefOf } = useDrill();
  return (
    <a
      {...rest}
      href={hrefOf(to)}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        open(to);
      }}
    >
      {children}
    </a>
  );
}
