"use client";

import { ChevronRight, Clock, FileQuestion, Package, XCircle } from "lucide-react";
import { DrillLink } from "@/components/drill/use-drill";
import { plural, units } from "@/lib/ui/format";
import type { WhyRow } from "@/lib/ui/overview";

const ICON = { part: Package, design: FileQuestion, lost: XCircle, slips: Clock } as const;

/**
 * The three biggest reasons units are not expected on time, in units, ranked.
 * Each opens the drill-down at the plan line (or day) where it costs most.
 */
export function WhyLow({ why, shortfall }: { why: WhyRow[]; shortfall: number }) {
  const top = why.slice(0, 3);
  const max = Math.max(...top.map((w) => w.units), 1);
  return (
    <section aria-labelledby="why">
      <h2 id="why" className="text-2xl font-semibold tracking-tight">
        Why it&rsquo;s low
      </h2>
      <p className="mt-1 text-base text-muted-foreground">
        {units(shortfall)} planned units are not expected on time. The biggest causes:
      </p>
      <ol className="mt-5 space-y-3">
        {top.map((w) => {
          const Icon = ICON[w.kind];
          const clickable = w.target.line || w.target.day;
          const body = (
            <>
              <Icon aria-hidden className="mt-1 size-6 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-lg font-semibold leading-snug">{w.title}</p>
                  <p className="shrink-0 text-lg">
                    <span className="tabular font-semibold">{units(w.units)}</span> <span className="text-muted-foreground">units</span>
                  </p>
                </div>
                <div aria-hidden className="mt-2 h-1.5 w-full rounded-full bg-muted">
                  <div className="h-full rounded-full bg-foreground/70" style={{ width: `${(w.units / max) * 100}%` }} />
                </div>
                <p className="mt-2 line-clamp-3 text-base text-muted-foreground">{w.detail.startsWith(`${w.title}: `) ? w.detail.slice(w.title.length + 2).replace(/^./, (c) => c.toUpperCase()) : w.detail}</p>
                {w.kind !== "slips" && w.orders > 1 && <p className="mt-1 text-sm text-muted-foreground">Across {plural(w.orders, "order")}.</p>}
              </div>
              {clickable && <ChevronRight aria-hidden className="mt-1 size-5 shrink-0 text-muted-foreground" />}
            </>
          );
          return (
            <li key={w.key}>
              {clickable ? (
                <DrillLink
                  to={w.target}
                  className="-mx-3 flex gap-4 rounded-[8px] px-3 py-3 transition-colors hover:bg-card focus-visible:bg-card"
                  aria-label={`${w.title}: ${units(w.units)} units. Open details.`}
                >
                  {body}
                </DrillLink>
              ) : (
                <div className="-mx-3 flex gap-4 px-3 py-3">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
