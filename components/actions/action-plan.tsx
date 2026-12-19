"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { DrillLinkTo } from "./drill-link";
import { Initials } from "./bits";
import { Staircase } from "./staircase";
import { Expandable } from "@/components/app/expandable";
import type { ChaseAction, ChasePlan } from "@/lib/engine/types";
import { URGENCY_LABEL, actionText, shortActionText, urgencyOf, type Urgency } from "@/lib/ui/copy";
import { day, monthName, pct, rupees, signedUnits, units } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

const panel = "rounded-[14px] border border-border px-[22px] py-4";
/** Today = "do this" (lime), late = the late colour, this week = text-2, later = text-3. */
const URGENCY_TEXT: Record<Urgency, string> = { today: "text-good", late: "text-urgent", week: "text-muted-foreground", later: "text-faint" };

type Step = ChasePlan["steps"][number] & { n: number };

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

/**
 * The action plan (UI v3): the headline, the score climbing step by step, when to act, and the
 * steps drawn like the Overview's Do first. Each step's gain is measured with the steps above it
 * done, so the gains add up to the score at the top.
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

  const steps: Step[] = plan.steps.map((s, i) => ({ ...s, n: i + 1 }));
  const mine = owner ? steps.filter((s) => s.ownerName === owner) : steps;
  const protect = owner ? plan.protect.filter((p) => p.ownerName === owner) : plan.protect;
  const k = Math.min(highlight, steps.length);
  const last = steps[steps.length - 1];
  const totalGain = last ? last.cumulativeUnits - plan.start.units : 0;
  const totalValue = last ? last.cumulativeValue - plan.start.value : 0;

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="plan-head" className="grid grid-cols-1 items-end gap-x-10 gap-y-3 lg:grid-cols-[auto_minmax(0,1fr)]">
        <p className="num-hero text-[76px] xl:text-[84px]" data-testid="plan-target">
          {k ? pct(steps[k - 1].cumulativeScore) : pct(plan.start.score)}
        </p>
        <div className="max-w-[52rem] pb-1.5">
          <h1 id="plan-head" className="headline-v3 text-balance text-[34px] leading-[1.06] xl:text-[42px]">
            {k ? `Do these ${k}: ${monthName(plan.month)} goes from ${pct(plan.start.score)} to ${pct(steps[k - 1].cumulativeScore)}.` : `Nothing left to do would add a unit on time in ${monthName(plan.month)}.`}
          </h1>
          {last && (
            <p className="mt-2.5 text-[17px] leading-normal text-muted-foreground">
              All {steps.length}: <span className="font-semibold text-foreground">{pct(last.cumulativeScore)}</span>, which is <span className="font-semibold text-foreground">{signedUnits(totalGain)}</span> units
              and {rupees(totalValue)} more built on time. Do them in order: each gain counts the steps above it as done.
            </p>
          )}
        </div>
      </section>

      {steps.length > 0 && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <section aria-labelledby="stairs" className={panel}>
            <h2 id="stairs" className="text-[17px] font-bold">
              The score, step by step
            </h2>
            <Staircase plan={plan} highlight={k} hover={hover} onHover={setHover} height={260} />
          </section>
          <section aria-labelledby="act-by" className={panel}>
            <WhenToAct steps={steps} asOf={plan.asOf} k={k} />
          </section>
        </div>
      )}

      <section aria-labelledby="steps" className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <h2 id="steps" className="text-[17px] font-bold">
            {owner ? `${owner}'s actions` : "The actions, in order"}
          </h2>
          <div role="group" aria-label="What's mine: show one person's actions" className="flex flex-wrap items-center gap-1.5 text-sm">
            <span className="mono-label-sm mr-1 text-faint">What&rsquo;s mine</span>
            <FilterChip active={!owner} onClick={() => setOwner(null)}>
              Everyone
            </FilterChip>
            {owners.map((o) => (
              <FilterChip key={o.name} active={owner === o.name} onClick={() => setOwner(o.name)}>
                {o.name} <span className="tabular">({o.n})</span>
              </FilterChip>
            ))}
          </div>
        </div>
        <p className="mt-2 max-w-[56rem] text-sm text-faint" data-testid="gain-note">
          Each gain is counted with the steps above it already done, so the gains add up to the score at the top. That is why a later step can be worth more than it
          is alone (it needs a part an earlier step brings in) or less (an earlier step already covers part of it).
        </p>
        <p className="sr-only" aria-live="polite">
          {owner ? `Showing ${owner}'s ${mine.length === 1 ? "step" : "steps"}: ${mine.length} of ${steps.length}.` : ""}
        </p>
        {mine.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">None of the {steps.length} steps is {owner}&rsquo;s. Their items, if any, are under &ldquo;Already assumed in the score&rdquo; below.</p>
        ) : (
          <ol className="mt-3" data-testid="plan-steps">
            {mine.map((s) => {
              const u = urgencyOf(s, plan.asOf);
              const top = s.n <= k && !owner;
              return (
                <li
                  key={s.target}
                  id={`step-${s.n}`}
                  className={cn("grid scroll-mt-24 grid-cols-[30px_minmax(0,1fr)] gap-x-3 border-t border-border py-3.5 lg:grid-cols-[30px_minmax(0,1fr)_200px_150px]", hover === s.n && "bg-strip")}
                  onMouseEnter={() => setHover(s.n)}
                  onMouseLeave={() => setHover(null)}
                >
                  <span className={cn("mono-label pt-0.5", top ? "text-good" : "text-faint")}>
                    <span className="sr-only">Step </span>
                    {String(s.n).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <p className="text-base font-semibold leading-snug">
                      {s.poId ? (
                        <DrillLinkTo po={s.poId} className="underline-offset-4 hover:underline">
                          {keepIdsWhole(actionText(s))}
                        </DrillLinkTo>
                      ) : (
                        keepIdsWhole(actionText(s))
                      )}
                    </p>
                    <Expandable lines={2} className="mt-1 text-sm text-muted-foreground">
                      {s.reason.replace(/ First needed \d{1,2} [A-Za-z]{3,4}(; already late, act today)?\.$/, "")}
                    </Expandable>
                    <p className="mt-1.5 flex items-center gap-2 text-sm text-faint">
                      <Initials name={s.ownerName} size="sm" />
                      <span>
                        <span className="text-foreground">{s.ownerName}</span>, {s.ownerRole.toLowerCase()} · <span className={URGENCY_TEXT[u]}>{URGENCY_LABEL[u].toLowerCase()}</span>
                      </span>
                    </p>
                  </div>
                  <div className="col-start-2 mt-2 lg:col-start-3 lg:mt-0 lg:text-right" data-testid="step-gain">
                    <p>
                      <span className="font-mono text-xl text-good" data-gain="after">
                        {signedUnits(s.gainUnits)}
                      </span>
                      <span className="block text-sm text-faint">units on time after the steps above</span>
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Alone: <span className="font-semibold text-foreground" data-gain="alone">{signedUnits(s.singleGainUnits)}</span> · {rupees(s.gainValue)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Score after: <span className="font-semibold text-foreground">{pct(s.cumulativeScore)}</span>
                    </p>
                  </div>
                  <div className="col-start-2 mt-2 text-sm lg:col-start-4 lg:mt-0 lg:text-right">
                    <p>
                      <span className="text-faint">Act by </span>
                      <span className={cn("font-semibold", URGENCY_TEXT[u])}>{s.actLate ? "today (late)" : s.actBy <= plan.asOf ? "today" : day(s.actBy)}</span>
                    </p>
                    <p>
                      <span className="text-faint">Needed by </span>
                      <span className="font-semibold">{day(s.neededBy)}</span>
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <Assumed protect={protect} month={plan.month} owner={owner} />
    </div>
  );
}

/**
 * When to act, readable at a glance: the steps in four buckets by their act-by date (late,
 * today, this week, later). Each bucket says how many and lists its steps with their date.
 */
function WhenToAct({ steps, asOf, k }: { steps: Step[]; asOf: string; k: number }) {
  const order: Urgency[] = ["late", "today", "week", "later"];
  const by = new Map<Urgency, Step[]>(order.map((u) => [u, []]));
  for (const s of steps) by.get(urgencyOf(s, asOf))!.push(s);
  return (
    <div data-testid="when-to-act">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="act-by" className="text-[17px] font-bold">
          When to act
        </h2>
        <span className="text-sm text-faint">by the last day each step can start and still help</span>
      </div>
      <div className="mt-2 flex flex-col gap-2.5">
        {order.map((u) => {
          const list = by.get(u)!;
          if (!list.length && (u === "late" || u === "later")) return null;
          return (
            <div key={u} data-bucket={u}>
              <div className="flex items-baseline justify-between border-b border-border pb-1">
                <span className={cn("mono-label", URGENCY_TEXT[u])}>{URGENCY_LABEL[u]}</span>
                <span className="text-sm text-faint">{list.length === 0 ? "none" : list.length === 1 ? "1 step" : `${list.length} steps`}</span>
              </div>
              <ul className="mt-1 space-y-0.5">
                {list.map((s) => (
                  <li key={s.target} className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-baseline gap-2 text-sm">
                    <a href={`#step-${s.n}`} className={cn("mono-label-sm underline-offset-4 hover:underline", s.n <= k ? "text-good" : "text-faint")}>
                      <span className="sr-only">Step </span>
                      {String(s.n).padStart(2, "0")}
                    </a>
                    {/* Wraps instead of cutting off: the PO id at the end is the part a buyer needs (D-082). */}
                    <span className="min-w-0 break-words">{shortActionText(s)}</span>
                    <span className="whitespace-nowrap text-sm text-faint">{u === "late" || u === "today" ? `needed ${day(s.neededBy)}` : `by ${day(s.actBy)}`}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Assumed({ protect, month, owner }: { protect: ChaseAction[]; month: string; owner: string | null }) {
  const lost = protect.reduce((a, p) => a + p.gainUnits, 0);
  return (
    <section aria-labelledby="assumed" id="assumed-section" className={cn(panel, "scroll-mt-24")}>
      <h2 id="assumed" className="flex items-center gap-2 text-[17px] font-bold">
        <ShieldAlert aria-hidden className="size-4 text-warn" />
        Already assumed in the score
      </h2>
      {protect.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{owner ? `${owner} has no POs that the score assumes are raised.` : "The score does not count on any PO that has not been raised."}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            The score assumes these POs are raised today. If nobody does, {monthName(month)} loses about <span className="font-semibold text-foreground">{units(lost)}</span> units.
          </p>
          <ul className="mt-3">
            {protect.map((p) => (
              <li key={p.target} className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-border py-2.5 text-sm">
                <p className="min-w-0 flex-1 font-semibold">{p.title}</p>
                <p className="text-muted-foreground">
                  {p.ownerName}, {p.ownerRole.toLowerCase()}
                </p>
                <p className="w-40 text-right">
                  <span className="font-semibold">{units(p.gainUnits)}</span> <span className="text-faint">units at stake</span>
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
      className={cn("rounded-[8px] border px-2.5 py-1 transition-colors", active ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-input text-muted-foreground hover:border-hairline-strong hover:text-foreground")}
    >
      {children}
    </button>
  );
}
