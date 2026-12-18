"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { CalendarClock, ShieldAlert, UserRound } from "lucide-react";
import { DrillLinkTo } from "./drill-link";
import { Initials, UrgencyBadge } from "./bits";
import { Staircase } from "./staircase";
import { Card, CardHead } from "@/components/app/card";
import { EmptyState } from "@/components/app/states";
import { Expandable } from "@/components/app/expandable";
import type { ChaseAction, ChasePlan } from "@/lib/engine/types";
import { actionText } from "@/lib/ui/copy";
import { addDays, day, daysBetween, monthName, pct, rupees, signedUnits, units } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

/**
 * The greedy action plan: a staircase of the score climbing step by step, and the steps.
 * Each step's gain is measured with the steps above it done, so the column adds up.
 */
export function ActionPlan({ plan, highlight = 5 }: { plan: ChasePlan; highlight?: number }) {
  const sp = useSearchParams();
  const owner = sp.get("owner");
  const [hover, setHover] = useState<number | null>(null);
  const owners = useMemo(() => {
    const m = new Map<string, { name: string; role: string; n: number }>();
    for (const a of [...plan.steps, ...plan.protect]) {
      const o = m.get(a.ownerName) ?? { name: a.ownerName, role: a.ownerRole, n: 0 };
      o.n++;
      m.set(a.ownerName, o);
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [plan]);
  const setOwner = (name: string | null) => {
    const p = new URLSearchParams(sp.toString());
    if (name) p.set("owner", name);
    else p.delete("owner");
    window.history.pushState(null, "", `?${p.toString()}`);
  };

  const steps = plan.steps.map((s, i) => ({ ...s, n: i + 1 }));
  const mine = owner ? steps.filter((s) => s.ownerName === owner) : steps;
  const protect = owner ? plan.protect.filter((p) => p.ownerName === owner) : plan.protect;
  const k = Math.min(highlight, steps.length);
  const last = steps[steps.length - 1];
  const totalGain = last ? last.cumulativeUnits - plan.start.units : 0;
  const totalValue = last ? last.cumulativeValue - plan.start.value : 0;

  return (
    <div className="grid grid-cols-12 gap-4 xl:gap-5">
      <Card as="section" hero i={0} aria-labelledby="plan-head" className="col-span-12">
        <div className="grid grid-cols-1 items-end gap-x-10 gap-y-4 lg:grid-cols-[auto_1fr]">
          <p className="glow-score tabular font-display text-[7rem] font-semibold leading-[0.85] tracking-tight" data-testid="plan-target">
            {k ? pct(steps[k - 1].cumulativeScore) : pct(plan.start.score)}
          </p>
          <div className="max-w-[50rem] pb-1">
            <h1 id="plan-head" className="text-balance text-[2.5rem] font-semibold leading-[1.12] tracking-tight">
              {k ? `Do these ${k}: ${monthName(plan.month)} goes from ${pct(plan.start.score)} to ${pct(steps[k - 1].cumulativeScore)}.` : `Nothing left to do would add a unit on time in ${monthName(plan.month)}.`}
            </h1>
            {last && (
              <p className="mt-3 text-xl leading-relaxed text-muted-foreground">
                All {steps.length}: <span className="font-semibold text-foreground">{pct(last.cumulativeScore)}</span>, which is{" "}
                <span className="font-semibold text-foreground">{signedUnits(totalGain)}</span> units and {rupees(totalValue)} more built on time. Do them in order: each
                gain counts the steps above it as done.
              </p>
            )}
          </div>
        </div>
        {steps.length > 0 && (
          <section aria-labelledby="stairs" className="mt-6 border-t border-border pt-5">
            <h2 id="stairs" className="text-xl font-semibold tracking-tight">
              The score, step by step
            </h2>
            <Staircase plan={plan} highlight={k} hover={hover} onHover={setHover} height={300} />
          </section>
        )}
      </Card>

      {steps.length > 0 && (
        <Card as="section" i={1} aria-labelledby="act-by" className="col-span-12">
          <ActByTimeline steps={steps} asOf={plan.asOf} k={k} />
        </Card>
      )}

      <Card as="section" i={2} aria-labelledby="steps" className="col-span-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="steps" className="text-xl font-semibold tracking-tight">
            {owner ? `${owner}'s actions` : "The actions, in order"}
          </h2>
          <div role="group" aria-label="What's mine: show one person's actions" className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-base text-muted-foreground">
              <UserRound aria-hidden className="size-5" />
              What&rsquo;s mine
            </span>
            <FilterChip active={!owner} onClick={() => setOwner(null)}>
              Everyone
            </FilterChip>
            {owners.map((o) => (
              <FilterChip key={o.name} active={owner === o.name} onClick={() => setOwner(o.name)}>
                {o.name} <span className="text-muted-foreground">({o.n})</span>
              </FilterChip>
            ))}
          </div>
        </div>

        <p className="mt-3 max-w-[52rem] text-base text-muted-foreground" data-testid="gain-note">
          Each gain is counted with the steps above it already done, so the gains add up to the score at the top. That is why a later step can be worth
          more than it is alone (it needs a part an earlier step brings in) or less (an earlier step already covers part of it).
        </p>

        <p className="sr-only" aria-live="polite">
          {owner ? `Showing ${owner}'s ${mine.length === 1 ? "step" : "steps"}: ${mine.length} of ${steps.length}.` : ""}
        </p>
        {mine.length === 0 ? (
          <div className="mt-6">
            <EmptyState title={`No plan steps for ${owner}`} message="None of the ten steps is theirs. Their items, if any, are under “Already assumed in the score” below." />
          </div>
        ) : (
          <ol className="mt-5 space-y-3" data-testid="plan-steps">
            {mine.map((s) => (
              <li
                key={s.target}
                id={`step-${s.n}`}
                className={cn(
                  "scroll-mt-24 grid grid-cols-[3rem_1fr] gap-x-4 rounded-xl border p-5 transition-colors lg:grid-cols-[3rem_1fr_15rem_13rem]",
                  s.n <= k && !owner ? "border-now/50 bg-raised/60 presentation:border-now presentation:bg-now-soft/15" : "border-border bg-raised/60",
                  hover === s.n && "border-hairline-strong",
                )}
                onMouseEnter={() => setHover(s.n)}
                onMouseLeave={() => setHover(null)}
              >
                <span className={cn("tabular grid size-10 place-items-center rounded-full border text-lg font-semibold", s.n <= k && !owner ? "border-now text-now-ink" : "border-hairline-strong text-muted-foreground")}>{s.n}</span>
                <div className="min-w-0">
                  <p className="text-lg font-semibold leading-snug">
                    {s.poId ? (
                      <DrillLinkTo po={s.poId} className="underline-offset-4 hover:underline">
                        {actionText(s)}
                      </DrillLinkTo>
                    ) : (
                      actionText(s)
                    )}
                  </p>
                  <Expandable lines={2} className="mt-1 text-base text-muted-foreground">
                    {s.reason.replace(/ First needed \d{4}-\d{2}-\d{2}(; already late, act today)?\.$/, "")}
                  </Expandable>
                  <p className="mt-2 flex items-center gap-2 text-base">
                    <Initials name={s.ownerName} size="lg" />
                    <span>
                      <span className="font-semibold">{s.ownerName}</span>
                      <span className="text-muted-foreground">, {s.ownerRole.toLowerCase()}</span>
                    </span>
                  </p>
                </div>
                <div className="col-start-2 mt-3 lg:col-start-3 lg:mt-0" data-testid="step-gain">
                  <p className="text-2xl font-semibold">
                    <span className="tabular font-display text-[2rem] leading-none text-good" data-gain="after">{signedUnits(s.gainUnits)}</span>{" "}
                    <span className="mt-1 block text-base font-normal text-muted-foreground">units on time after the steps above</span>
                  </p>
                  <p className="text-base text-muted-foreground">
                    Alone: <span className="tabular font-semibold text-foreground" data-gain="alone">{signedUnits(s.singleGainUnits)}</span>
                  </p>
                  <p className="mt-1 text-base text-muted-foreground">
                    {rupees(s.gainValue)}. Score after: <span className="font-semibold text-foreground">{pct(s.cumulativeScore)}</span>
                  </p>
                </div>
                <div className="col-start-2 mt-3 space-y-1.5 lg:col-start-4 lg:mt-0">
                  <UrgencyBadge action={s} asOf={plan.asOf} />
                  <p className="text-base">
                    <span className="text-muted-foreground">Act by </span>
                    <span className="font-semibold">{s.actLate ? "today (late)" : s.actBy <= plan.asOf ? "today" : day(s.actBy)}</span>
                  </p>
                  <p className="text-base">
                    <span className="text-muted-foreground">Needed by </span>
                    <span className="font-semibold">{day(s.neededBy)}</span>
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Assumed protect={protect} month={plan.month} owner={owner} />
    </div>
  );
}

/**
 * When each step must be started: a strip from today to the last day a part is needed,
 * each step a numbered dot on its act-by date, today in floor tape. The dates are also in
 * every step's card, so this is a picture of the list, not a second source.
 */
function ActByTimeline({ steps, asOf, k }: { steps: (ChaseAction & { n: number })[]; asOf: string; k: number }) {
  const end = steps.reduce((m, s) => (s.neededBy > m ? s.neededBy : m), addDays(asOf, 7));
  const span = Math.max(1, daysBetween(asOf, end));
  const at = (d: string) => `${(Math.max(0, Math.min(span, daysBetween(asOf, d < asOf ? asOf : d))) / span) * 100}%`;
  // Steps that share a date stack upwards, so no dot hides another.
  const seen = new Map<string, number>();
  const stack = Math.max(...[...steps.reduce((m, s) => m.set(s.actLate || s.actBy < asOf ? asOf : s.actBy, (m.get(s.actLate || s.actBy < asOf ? asOf : s.actBy) ?? 0) + 1), new Map<string, number>()).values()]);
  const ticks = Array.from({ length: 5 }, (_, i) => addDays(asOf, Math.round((span * i) / 4)));
  return (
    <div>
      <CardHead
        id="act-by"
        title={
          <span className="inline-flex items-center gap-2">
            <CalendarClock aria-hidden className="size-5 text-muted-foreground" />
            When to act
          </span>
        }
        help="Each step on the last day it can start and still help. Steps due today or already late sit on today."
      />
      <div aria-hidden className="relative mx-3 mb-10 h-1.5 rounded-full bg-muted" style={{ marginTop: `${28 + stack * 30}px` }}>
        <div className="absolute inset-y-0 left-0 w-[3px] -translate-x-1/2 rounded-full bg-now shadow-[var(--glow-now)]" />
        <span className="absolute -bottom-8 left-0 -translate-x-1/2 whitespace-nowrap rounded-[4px] bg-now px-1.5 text-sm font-semibold text-on-now">Today</span>
        {ticks.slice(1).map((t, i, a) => (
          <span key={t} className={cn("absolute -bottom-8 whitespace-nowrap text-sm text-muted-foreground", i === a.length - 1 ? "-translate-x-full" : "-translate-x-1/2")} style={{ left: at(t) }}>
            {day(t)}
          </span>
        ))}
        {steps.map((s) => {
          const d = s.actLate || s.actBy < asOf ? asOf : s.actBy;
          const level = seen.get(d) ?? 0;
          seen.set(d, level + 1);
          return (
            <span
              key={s.target}
              className={cn(
                "tabular absolute grid size-7 -translate-x-1/2 place-items-center rounded-full border-2 text-sm font-semibold",
                s.n <= k ? "border-now bg-card text-foreground" : "border-hairline-strong bg-card text-muted-foreground",
                s.actLate && "border-bad text-bad",
              )}
              style={{ left: at(d), bottom: `${10 + level * 30}px` }}
            >
              {s.n}
            </span>
          );
        })}
      </div>
      <ul className="sr-only">
        {steps.map((s) => (
          <li key={s.target}>
            Step {s.n}: act by {s.actLate ? "today (late)" : s.actBy <= asOf ? "today" : day(s.actBy)}, needed by {day(s.neededBy)}.
          </li>
        ))}
      </ul>
    </div>
  );
}

function Assumed({ protect, month, owner }: { protect: ChaseAction[]; month: string; owner: string | null }) {
  const lost = protect.reduce((a, p) => a + p.gainUnits, 0);
  return (
    <Card as="section" i={3} aria-labelledby="assumed" id="assumed-section" className="col-span-12 scroll-mt-24">
      <h2 id="assumed" className="flex items-center gap-2 text-xl font-semibold tracking-tight">
        <ShieldAlert aria-hidden className="size-6 text-warn" />
        Already assumed in the score
      </h2>
      {protect.length === 0 ? (
        <p className="mt-2 text-lg text-muted-foreground">{owner ? `${owner} has no POs that the score assumes are raised.` : "The score does not count on any PO that has not been raised."}</p>
      ) : (
        <>
          <p className="mt-2 text-lg">
            The score assumes these POs are raised today. If nobody does, {monthName(month)} loses about <span className="font-semibold">{units(lost)}</span> units.
          </p>
          <ul className="mt-4 divide-y divide-border border-t border-border">
            {protect.map((p) => (
              <li key={p.target} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
                <p className="min-w-0 flex-1 text-base font-semibold">{p.title}</p>
                <p className="text-base">
                  <span className="text-muted-foreground">{p.ownerName}, </span>
                  {p.ownerRole.toLowerCase()}
                </p>
                <p className="w-44 text-right text-base">
                  <span className="tabular font-semibold">{units(p.gainUnits)}</span> <span className="text-muted-foreground">units at stake</span>
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn("rounded-full border px-3 py-1.5 text-base transition-colors", active ? "border-primary bg-primary text-primary-foreground [&_span]:text-primary-foreground/80" : "border-input bg-background hover:bg-muted")}
    >
      {children}
    </button>
  );
}
