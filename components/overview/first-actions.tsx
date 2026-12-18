import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { URGENCY_WORD, actionText, urgencyOf, type Urgency } from "@/lib/ui/copy";
import { addDays, day, monthName, plural, rupees, signedUnits, units } from "@/lib/ui/format";
import { href, type View } from "@/lib/ui/params";
import { cn } from "@/lib/utils";
import type { ChaseAction, ChasePlan } from "@/lib/engine/types";

/** Today = "do this" (lime), late = the late colour, this week = text-2, later = text-3 (as in Do first). */
const URGENCY_TEXT: Record<Urgency, string> = { today: "text-good", late: "text-urgent", week: "text-muted-foreground", later: "text-faint" };

/**
 * Draft plans (January): what must start this week, because its lead time is long.
 * Plan steps and the POs the score assumes are raised, by act-by date. Rows as in Do first (v3).
 */
export function StartNow({ plan, view }: { plan: ChasePlan; view: View }) {
  const weekEnd = addDays(plan.asOf, 6);
  const all: (ChaseAction & { assumed: boolean })[] = [
    ...plan.steps.map((s) => ({ ...s, assumed: false })),
    ...plan.protect.map((p) => ({ ...p, assumed: true })),
  ];
  const now = all.filter((a) => a.actBy <= weekEnd).sort((a, b) => b.gainUnits - a.gainUnits);
  const next = all.filter((a) => a.actBy > weekEnd).sort((a, b) => a.actBy.localeCompare(b.actBy) || b.gainUnits - a.gainUnits);
  const units_ = now.reduce((a, x) => a + x.gainUnits, 0);
  return (
    <section aria-labelledby="start-now">
      <h2 id="start-now" className="text-[17px] font-bold">
        What should we start now?
      </h2>
      <p className="mt-1 text-base">
        {now.length ? (
          <>
            {plural(now.length, "action")} must start by {day(weekEnd)}: about <span className="font-semibold">{units(units_)}</span> units of the{" "}
            {monthName(plan.month)} plan depend on them.
          </>
        ) : (
          <>Nothing has to start this week. The next actions are in the action plan.</>
        )}
      </p>
      <p className="mt-0.5 text-sm text-muted-foreground">Parts with a long lead time: if these wait, they arrive after the day they are needed.</p>
      <ActionList items={now.slice(0, 8)} asOf={plan.asOf} />
      {next.length > 0 && (
        <>
          <h3 className="mono-label-sm mt-5 text-faint">Next, by the date they must start</h3>
          <ActionList items={next.slice(0, 4)} asOf={plan.asOf} start={Math.min(8, now.length)} />
        </>
      )}
      <Link href={href("/actions", view)} className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground underline decoration-input underline-offset-4 hover:text-foreground hover:decoration-foreground">
        See the full action plan
        <ArrowRight aria-hidden className="size-3.5" />
      </Link>
    </section>
  );
}

function ActionList({ items, asOf, start = 0 }: { items: (ChaseAction & { assumed: boolean })[]; asOf: string; start?: number }) {
  return (
    <ol className="mt-2">
      {items.map((a, i) => {
        const u = urgencyOf(a, asOf);
        return (
          <li key={`${a.kind}|${a.target}`} className="grid grid-cols-[26px_minmax(0,1fr)_auto] items-start gap-2.5 border-t border-border py-2.5">
            <span aria-hidden className="mono-label pt-0.5 text-faint">
              {String(start + i + 1).padStart(2, "0")}
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold leading-snug">{a.assumed ? a.title : actionText(a)}</span>
              <span className="mt-0.5 block text-sm text-faint">
                {a.ownerName} · <span className={URGENCY_TEXT[u]}>{u === "late" ? `${URGENCY_WORD[u]}, needed by ${day(a.neededBy)}` : `act by ${day(a.actBy)}, needed by ${day(a.neededBy)}`}</span>
              </span>
            </span>
            <span className={cn("text-right font-mono text-[15px]", a.assumed ? "text-muted-foreground" : "text-good")}>
              {a.assumed ? `${units(a.gainUnits)} at stake` : signedUnits(a.gainUnits)}
              <span className="sr-only">{a.assumed ? " units lost if nobody raises it" : ` units, ${rupees(a.gainValue)}`}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
