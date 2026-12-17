"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ShieldAlert, UserRound } from "lucide-react";
import { DrillLinkTo } from "./drill-link";
import { Initials, UrgencyBadge } from "./bits";
import { EmptyState } from "@/components/app/states";
import { Expandable } from "@/components/app/expandable";
import type { ChaseAction, ChasePlan } from "@/lib/engine/types";
import { actionText } from "@/lib/ui/copy";
import { day, monthName, pct, rupees, signedUnits, units } from "@/lib/ui/format";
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
  const data = [{ n: 0, label: "Today", score: plan.start.score }, ...steps.map((s) => ({ n: s.n, label: String(s.n), score: s.cumulativeScore }))];
  const lo = Math.floor(plan.start.score * 100 - 1);
  const hi = Math.ceil((last?.cumulativeScore ?? plan.start.score) * 100 + 1);

  return (
    <>
      <section aria-labelledby="plan-head" className="grid grid-cols-1 items-end gap-x-12 gap-y-6 border-b border-border pb-10 lg:grid-cols-[auto_1fr]">
        <p className="font-display text-[9.5rem] font-semibold leading-[0.85] tracking-tight" data-testid="plan-target">
          {k ? pct(steps[k - 1].cumulativeScore) : pct(plan.start.score)}
        </p>
        <div className="max-w-[46rem] pb-3">
          <h1 id="plan-head" className="text-balance text-[2.5rem] font-semibold leading-[1.15] tracking-tight">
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
      </section>

      {steps.length > 0 && (
        <section aria-labelledby="stairs" className="mt-10">
          <h2 id="stairs" className="text-2xl font-semibold tracking-tight">
            The score, step by step
          </h2>
          <div className="mt-4 h-[300px] w-full" role="img" aria-label={`Score after each step: ${data.map((d) => `${d.label} ${pct(d.score)}`).join(", ")}.`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart accessibilityLayer={false} data={data} margin={{ top: 28, right: 32, bottom: 8, left: 8 }} onMouseLeave={() => setHover(null)}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis dataKey="label" tick={{ fill: "var(--chart-axis)", fontSize: 14 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
                <YAxis domain={[lo, hi].map((v) => v / 100)} ticks={Array.from({ length: hi - lo + 1 }, (_, i) => (lo + i) / 100).filter((_, i, a) => a.length <= 8 || i % 2 === 0)} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} tick={{ fill: "var(--chart-axis)", fontSize: 14 }} tickLine={false} axisLine={false} width={48} />
                <Tooltip
                  cursor={{ stroke: "var(--border)" }}
                  content={({ active, payload }) => {
                    const d = active && payload?.[0]?.payload;
                    if (!d) return null;
                    const s = steps[d.n - 1];
                    return (
                      <div className="max-w-xs rounded-md border border-border bg-card px-4 py-3 text-base shadow-md">
                        <p className="font-semibold">{d.n ? `After step ${d.n}: ${pct(d.score)}` : `Today: ${pct(d.score)}`}</p>
                        {s && <p className="mt-1 text-sm text-muted-foreground">{actionText(s)}</p>}
                      </div>
                    );
                  }}
                />
                <Line type="stepAfter" dataKey="score" stroke="var(--seg-expected)" strokeWidth={3} dot={{ r: 5, fill: "var(--seg-expected)", stroke: "var(--card)", strokeWidth: 2 }} activeDot={{ r: 7 }} isAnimationActive="auto" animationDuration={900} />
                {k > 0 && (
                  <ReferenceDot
                    x={String(k)}
                    y={steps[k - 1].cumulativeScore}
                    r={9}
                    fill="var(--now)"
                    stroke="var(--foreground)"
                    strokeWidth={2}
                    label={{ value: `After ${k}: ${pct(steps[k - 1].cumulativeScore)}`, position: "top", fill: "var(--foreground)", fontSize: 15, fontWeight: 600, offset: 14 }}
                  />
                )}
                {hover !== null && <ReferenceDot x={String(hover)} y={steps[hover - 1].cumulativeScore} r={9} fill="none" stroke="var(--foreground)" strokeWidth={2} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <section aria-labelledby="steps" className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="steps" className="text-2xl font-semibold tracking-tight">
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
          <ol className="mt-5 divide-y divide-border border-y border-border" data-testid="plan-steps">
            {mine.map((s) => (
              <li
                key={s.target}
                id={`step-${s.n}`}
                className={cn("scroll-mt-6 grid grid-cols-[3rem_1fr] gap-x-4 py-5 transition-colors lg:grid-cols-[3rem_1fr_15rem_13rem]", s.n <= k && !owner && "bg-now-soft/40")}
                onMouseEnter={() => setHover(s.n)}
                onMouseLeave={() => setHover(null)}
              >
                <span className="tabular pt-0.5 text-2xl font-semibold text-muted-foreground">{s.n}</span>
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
                    <Initials name={s.ownerName} />
                    <span>
                      <span className="font-semibold">{s.ownerName}</span>
                      <span className="text-muted-foreground">, {s.ownerRole.toLowerCase()}</span>
                    </span>
                  </p>
                </div>
                <div className="col-start-2 mt-3 lg:col-start-3 lg:mt-0" data-testid="step-gain">
                  <p className="text-2xl font-semibold">
                    <span className="tabular" data-gain="after">{signedUnits(s.gainUnits)}</span>{" "}
                    <span className="text-base font-normal text-muted-foreground">units on time after the steps above</span>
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
      </section>

      <Assumed protect={protect} month={plan.month} owner={owner} />
    </>
  );
}

function Assumed({ protect, month, owner }: { protect: ChaseAction[]; month: string; owner: string | null }) {
  const lost = protect.reduce((a, p) => a + p.gainUnits, 0);
  return (
    <section aria-labelledby="assumed" id="assumed-section" className="scroll-mt-6 mt-14 rounded-[10px] border border-border bg-card p-6">
      <h2 id="assumed" className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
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
    </section>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn("rounded-full border px-3 py-1.5 text-base transition-colors", active ? "border-primary bg-primary text-primary-foreground [&_span]:text-primary-foreground/80" : "border-input bg-card hover:bg-muted")}
    >
      {children}
    </button>
  );
}
