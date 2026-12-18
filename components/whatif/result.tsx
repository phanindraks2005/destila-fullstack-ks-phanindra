"use client";

import { ArrowRight, TrendingDown, TrendingUp } from "lucide-react";
import { CountUp } from "@/components/app/count-up";
import { ScoreRing } from "@/components/app/score-ring";
import type { WhatIfResult } from "@/lib/engine/types";
import { monthName, pct, rupees, signedUnits, units } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

/** One sentence for screen readers, read out by a live region that is always on the page. */
export function announceWhatIf(r: WhatIfResult): string {
  const change = Math.abs(r.deltaUnits) < 0.5 ? "no change" : `${signedUnits(r.deltaUnits)} units on time`;
  return `New score ${pct(r.after.score)}, was ${pct(r.before.score)}: ${change}.`;
}

/** Old score, new score, the change, and which orders gain. */
export function WhatIfResultView({ r, month, size = "lg", orderLabel }: { r: WhatIfResult; month: string; size?: "lg" | "sm"; orderLabel?: (so: string) => string }) {
  const up = r.deltaUnits > 0.5;
  const down = r.deltaUnits < -0.5;
  const movers = r.byOrder.filter((o) => Math.abs(o.delta) >= 0.5).sort((a, b) => b.delta - a.delta);
  const big = size === "lg";
  return (
    <div data-testid="whatif-result">
      {big ? (
        // Before and after as two small readiness rings, the change between them (v3, D-076).
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <ScoreRing value={r.before.score} tone="before" caption="Today" />
          <div className={cn("flex min-w-32 flex-col items-center gap-1 text-center", up ? "text-good" : down ? "text-urgent" : "text-muted-foreground")}>
            {up ? <TrendingUp aria-hidden className="size-5" /> : down ? <TrendingDown aria-hidden className="size-5" /> : <ArrowRight aria-hidden className="size-5" />}
            {up || down ? <CountUp value={r.deltaUnits} as="signed" className="num-hero tabular text-[40px]" /> : <span className="text-xl font-semibold">No change</span>}
            {(up || down) && <span className="text-sm text-muted-foreground">units on time</span>}
            {(up || down) && r.deltaValue !== 0 && <span className="text-sm text-muted-foreground">{rupees(r.deltaValue)}</span>}
          </div>
          <ScoreRing value={r.after.score} caption="With this change" />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Score label="Today" value={r.before.score} muted />
          <ArrowRight aria-hidden className="size-4 text-faint" />
          <Score label="With this change" value={r.after.score} />
          <p className={cn("flex items-center gap-2 text-base font-semibold", up ? "text-good" : down ? "text-urgent" : "text-muted-foreground")}>
            {up ? <TrendingUp aria-hidden className="size-4" /> : down ? <TrendingDown aria-hidden className="size-4" /> : null}
            <span className={cn((up || down) && "font-mono")}>{up || down ? `${signedUnits(r.deltaUnits)} units` : "No change"}</span>
            {(up || down) && r.deltaValue !== 0 && <span className="text-sm font-normal text-muted-foreground">({rupees(r.deltaValue)})</span>}
          </p>
        </div>
      )}
      <p className="mt-3 text-sm text-muted-foreground">
        {up
          ? `${monthName(month)} would build about ${units(r.deltaUnits)} more units on time.`
          : down
            ? `${monthName(month)} would build about ${units(-r.deltaUnits)} fewer units on time.`
            : "This would not change how many units are built on time this month: something else holds these lines back, or the date was already expected."}
      </p>
      {movers.length > 0 && (
        <table className="mt-4 w-full max-w-xl text-sm">
          <caption className="mono-label-sm mb-1 text-left text-faint">Orders that change</caption>
          <tbody className="tabular">
            {movers.slice(0, 6).map((o) => (
              <tr key={o.soId} className="border-t border-border">
                <td className="py-1.5 pr-4">{orderLabel ? orderLabel(o.soId) : o.soId}</td>
                <td className="py-1.5 pr-4 text-right text-muted-foreground">
                  {units(o.before)}
                  <ArrowRight aria-hidden className="mx-1 inline size-3.5 -translate-y-px" />
                  <span className="sr-only"> to </span>
                  {units(o.after)}
                </td>
                <td className={cn("py-1.5 pr-3 text-right font-mono font-semibold", o.delta > 0 ? "text-good" : "text-urgent")}>{signedUnits(o.delta)}</td>
                <td aria-hidden className="w-32 py-1.5">
                  <span className="block h-1 rounded-[2px] bg-border">
                    <span
                      className={cn("block h-full rounded-[2px]", o.delta > 0 ? "bg-seg-built" : "bg-seg-lost")}
                      style={{
                        width: `${(Math.abs(o.delta) / Math.max(...movers.map((m) => Math.abs(m.delta)), 1)) * 100}%`,
                      }}
                    />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Score({ label, value, muted }: { label: string; value: number; muted?: boolean }) {
  return (
    <div>
      <p className="mono-label-sm text-faint">{label}</p>
      <p className={cn("num-hero tabular mt-1 text-[36px]", muted && "text-muted-foreground")}>{pct(value)}</p>
    </div>
  );
}
