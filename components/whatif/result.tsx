import { ArrowRight, TrendingDown, TrendingUp } from "lucide-react";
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
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Score label="Today" value={r.before.score} big={big} muted />
        <ArrowRight aria-hidden className={cn("text-muted-foreground", big ? "size-8" : "size-5")} />
        <Score label="With this change" value={r.after.score} big={big} />
        <p className={cn("flex items-center gap-2 font-semibold", big ? "text-2xl" : "text-lg", up ? "text-good" : down ? "text-bad" : "text-muted-foreground")}>
          {up ? <TrendingUp aria-hidden className="size-6" /> : down ? <TrendingDown aria-hidden className="size-6" /> : null}
          {up || down ? `${signedUnits(r.deltaUnits)} units` : "No change"}
          {(up || down) && r.deltaValue !== 0 && <span className="text-base font-normal text-muted-foreground">({rupees(r.deltaValue)})</span>}
        </p>
      </div>
      <p className="mt-2 text-base text-muted-foreground">
        {up
          ? `${monthName(month)} would build about ${units(r.deltaUnits)} more units on time.`
          : down
            ? `${monthName(month)} would build about ${units(-r.deltaUnits)} fewer units on time.`
            : "This would not change how many units are built on time this month: something else holds these lines back, or the date was already expected."}
      </p>
      {movers.length > 0 && (
        <table className="mt-3 w-full max-w-lg text-base">
          <caption className="mb-1 text-left text-sm text-muted-foreground">Orders that change</caption>
          <tbody className="tabular">
            {movers.slice(0, 6).map((o) => (
              <tr key={o.soId} className="border-t border-border/60">
                <td className="py-1.5 pr-4">{orderLabel ? orderLabel(o.soId) : o.soId}</td>
                <td className="py-1.5 pr-4 text-right text-muted-foreground">
                  {units(o.before)} → {units(o.after)}
                </td>
                <td className={cn("py-1.5 text-right font-semibold", o.delta > 0 ? "text-good" : "text-bad")}>{signedUnits(o.delta)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Score({ label, value, big, muted }: { label: string; value: number; big: boolean; muted?: boolean }) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("font-display font-semibold leading-none", big ? "text-6xl" : "text-4xl", muted && "text-muted-foreground")}>{pct(value)}</p>
    </div>
  );
}
