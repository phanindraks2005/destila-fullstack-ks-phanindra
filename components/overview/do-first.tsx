import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ChasePlan } from "@/lib/engine/types";
import { URGENCY_WORD, shortActionText, urgencyOf, type Urgency } from "@/lib/ui/copy";
import { pct, signedUnits } from "@/lib/ui/format";
import { href, type View } from "@/lib/ui/params";
import { cn } from "@/lib/utils";

/** Today = "do this" (lime), late = the late colour, this week = text-2, later = text-3. */
const URGENCY_TEXT: Record<Urgency, string> = { today: "text-good", late: "text-urgent", week: "text-muted-foreground", later: "text-faint" };

/**
 * "Do first" (UI v3): the action plan's first five steps. Each gain counts the steps above it
 * as done, so the header's "24.6% → 30.9%" is the fifth step's score.
 */
/** Keep "PO-4919" on one line: browsers break after a hyphen. */
function keepIdsWhole(text: string) {
  return text.split(/([A-Z]{2,}-\d+)/).map((part, i) =>
    i % 2 ? (
      <span key={i} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

export function DoFirst({ plan, view }: { plan: ChasePlan; view: View }) {
  const steps = plan.steps.slice(0, 5);
  return (
    <section aria-labelledby="do-first" className="flex flex-1 flex-col" data-testid="do-first">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="do-first" className="text-[17px] font-bold">
          Do first
        </h2>
        {steps.length > 0 && (
          <span className="mono-label-sm text-faint">
            {pct(plan.start.score)}
            <ArrowRight aria-hidden className="mx-1 inline size-3 -translate-y-px" />
            <span className="sr-only"> to </span>
            {pct(steps[steps.length - 1].cumulativeScore)}
          </span>
        )}
      </div>
      {steps.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No action left this month would add a unit on time.</p>
      ) : (
        <ol className="mt-2">
          {steps.map((s, i) => {
            const u = urgencyOf(s, plan.asOf);
            const n = String(i + 1).padStart(2, "0");
            return (
              <li key={s.target} className="grid grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-2.5 border-t border-border py-2.5" data-testid="do-first-step">
                <span className="mono-label text-faint" aria-hidden>
                  {n}
                </span>
                <span className="min-w-0">
                  <Link href={`${href("/actions", view)}#step-${i + 1}`} className="block text-[15px] font-semibold leading-snug text-foreground underline-offset-4 hover:underline">
                    <span className="sr-only">Step {i + 1}: </span>
                    {keepIdsWhole(shortActionText(s))}
                  </Link>
                  <span className="mt-0.5 block text-sm text-faint">
                    {s.ownerName} · <span className={cn(URGENCY_TEXT[u])}>{URGENCY_WORD[u]}</span>
                  </span>
                </span>
                <span className="font-mono text-[15px] text-good" data-gain={Math.round(s.gainUnits)}>
                  {signedUnits(s.gainUnits)}
                  <span className="sr-only"> units on time</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
