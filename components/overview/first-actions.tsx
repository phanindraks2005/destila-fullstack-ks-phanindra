import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Initials, UrgencyBadge } from "@/components/actions/bits";
import { Staircase } from "@/components/actions/staircase";
import { CardHead } from "@/components/app/card";
import { actionText, urgencyOf } from "@/lib/ui/copy";
import { addDays, day, monthName, pct, plural, rupees, signedUnits, units } from "@/lib/ui/format";
import { href, type View } from "@/lib/ui/params";
import type { ChaseAction, ChasePlan } from "@/lib/engine/types";

/** Final plans: the first steps of the action plan and where five of them take the month. */
export function FirstActions({ plan, view }: { plan: ChasePlan; view: View }) {
  if (!plan.steps.length)
    return (
      <section aria-labelledby="first">
          <CardHead id="first" title="What to do first" />
        <p className="mt-2 text-base text-muted-foreground">No action left this month would add a unit on time.</p>
      </section>
    );
  const n = Math.min(5, plan.steps.length);
  const fifth = plan.steps[n - 1];
  return (
    <section aria-labelledby="first">
      <CardHead id="first" title="What to do first" help="Each gain counts the steps above it as done, so the gains add up.">
        <Link href={href("/actions", view)} className="inline-flex items-center gap-1.5 text-base font-semibold text-info underline-offset-4 hover:underline">
          See the full action plan
          <ArrowUpRight aria-hidden className="size-4" />
        </Link>
      </CardHead>
      <div className="mt-4">
        <div>
          <p className="text-xl">
            Do these {n}: {monthName(plan.month)} goes from <span className="font-semibold">{pct(plan.start.score)}</span> to{" "}
            <span className="font-semibold">{pct(fifth.cumulativeScore)}</span>.
          </p>
          <Staircase plan={plan} highlight={n} upTo={n} height={170} compact />
        </div>
        <ol className="mt-2 divide-y divide-border border-t border-border">
          {plan.steps.slice(0, n).map((s, i) => (
            <li key={s.target} className="flex items-start gap-3 py-3">
              <span className="tabular grid size-7 shrink-0 place-items-center rounded-full border border-hairline-strong text-sm font-semibold text-muted-foreground">{i + 1}</span>
              <Initials name={s.ownerName} />
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold leading-snug">
                  <Link href={`${href("/actions", view)}#step-${i + 1}`} className="underline-offset-4 hover:underline">
                    {actionText(s)}
                  </Link>
                </p>
                <p className="mt-0.5 text-base text-muted-foreground">
                  {s.ownerName}, {s.ownerRole.toLowerCase()}. <span className="tabular font-semibold text-good">{signedUnits(s.gainUnits)}</span> units on time after the steps above
                  {Math.round(s.singleGainUnits) !== Math.round(s.gainUnits) && <> (alone: {signedUnits(s.singleGainUnits)})</>}.
                </p>
              </div>
              <UrgencyBadge action={s} asOf={plan.asOf} />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/**
 * Draft plans (January): what must start this week, because its lead time is long.
 * Plan steps and the POs the score assumes are raised, by act-by date.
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
      <CardHead id="start-now" title="What should we start now?" />
      <p className="mt-1 text-xl">
        {now.length ? (
          <>
            {plural(now.length, "action")} must start by {day(weekEnd)}: about <span className="font-semibold">{units(units_)}</span> units of the{" "}
            {monthName(plan.month)} plan depend on them.
          </>
        ) : (
          <>Nothing has to start this week. The next actions are in the action plan.</>
        )}
      </p>
      <p className="mt-1 text-base text-muted-foreground">Parts with a long lead time: if these wait, they arrive after the day they are needed.</p>
      <ActionList items={now.slice(0, 8)} asOf={plan.asOf} />
      {next.length > 0 && (
        <>
          <h3 className="mt-6 text-lg font-semibold">Next, by the date they must start</h3>
          <ActionList items={next.slice(0, 4)} asOf={plan.asOf} />
        </>
      )}
      <Link href={href("/actions", view)} className="mt-4 inline-flex items-center gap-1.5 text-base font-semibold text-info underline-offset-4 hover:underline">
        See the full action plan
        <ArrowUpRight aria-hidden className="size-4" />
      </Link>
    </section>
  );
}

function ActionList({ items, asOf }: { items: (ChaseAction & { assumed: boolean })[]; asOf: string }) {
  return (
      <ol className="mt-4 divide-y divide-border border-y border-border">
        {items.map((a) => (
          <li key={`${a.kind}|${a.target}`} className="flex items-start gap-4 py-3">
            <Initials name={a.ownerName} />
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold leading-snug">{a.assumed ? a.title : actionText(a)}</p>
              <p className="mt-0.5 text-base text-muted-foreground">
                {a.ownerName}, {a.ownerRole.toLowerCase()}. Needed by {day(a.neededBy)}
                {urgencyOf(a, asOf) === "late" ? ", already late" : `, act by ${day(a.actBy)}`}.{" "}
                {a.assumed ? `${units(a.gainUnits)} units lost if nobody raises it.` : `${signedUnits(a.gainUnits)} units, ${rupees(a.gainValue)}.`}
              </p>
            </div>
            <UrgencyBadge action={a} asOf={asOf} />
          </li>
        ))}
      </ol>
  );
}
