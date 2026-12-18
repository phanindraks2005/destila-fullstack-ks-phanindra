import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowRight, History } from "lucide-react";
import { ErrorState, PageSkeleton } from "@/components/app/states";
import { DrillPanel } from "@/components/drill/drill-panel";
import { AttentionStrip } from "@/components/overview/attention-strip";
import { CopyBrief } from "@/components/overview/copy-brief";
import { DayTable } from "@/components/overview/day-table";
import { DoFirst } from "@/components/overview/do-first";
import { StartNow } from "@/components/overview/first-actions";
import { Readiness } from "@/components/overview/readiness";
import { ScoreTrend } from "@/components/overview/score-trend";
import { WhyLow } from "@/components/overview/why-low";
import { Skeleton } from "@/components/ui/skeleton";
import { getBacktests, getChasePlan } from "@/lib/server/engine-cache";
import { attentionFor, load, scoreFor } from "@/lib/server/views";
import { briefText } from "@/lib/ui/brief";
import { lowerFirst } from "@/lib/ui/copy";
import { day, monthName, pct, pctRound, rupees, units } from "@/lib/ui/format";
import { buildOverview, headlineOf, segments, type OverviewData, type SegKey } from "@/lib/ui/overview";
import { href, viewOf, type View } from "@/lib/ui/params";
import { answerFor } from "@/lib/ui/why-answer";

export default function OverviewPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<PageSkeleton label="Working out the score for this month…" />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}


/** The ring centre's one sentence per part of the plan, from the score's own numbers. */
function sentencesOf(o: OverviewData): Record<SegKey, string> {
  const part = o.why.find((w) => w.kind === "part" || w.kind === "design");
  const late = o.total.lostBuiltLate;
  return {
    built: "Already built on or before their planned day.",
    expected: "Not built yet, but every part should be there in time.",
    atRisk: part ? `A part is not expected in time. Biggest: ${lowerFirst(part.title)}.` : "Not built yet, and not expected in time.",
    lost: `Their day passed before they were built.${late > 0 ? ` ${units(late)} ${late === 1 ? "was" : "were"} built late.` : ""}`,
  };
}

async function Overview({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  await connection();
  const view = viewOf(await searchParams);
  const res = await load(view, () => scoreFor(view));
  if (!res.ok) return <ErrorState message={res.message} heading="h1" title="The score could not be worked out" />;
  const o = buildOverview(res.data);
  const t = o.total;
  const name = monthName(o.month);
  const draft = o.planStatus === "draft";

  const aside = (
    <>
      <h1 id="headline" className="headline-v3 text-balance text-[34px] leading-[1.06] xl:text-[42px]">
        {headlineOf(o, name)}
      </h1>
      <p className="text-[17px] leading-normal text-muted-foreground" data-testid="headline-units">
        {o.monthOver ? (
          <>
            {units(t.built)} of {units(t.planned)} planned units were built on their day.
          </>
        ) : (
          <>
            {units(t.onTime)} of {units(t.planned)} planned units.
            {t.valueAtRisk > 0 && (
              <>
                {" "}
                {rupees(t.valueAtRisk)} of the plan&rsquo;s {rupees(t.plannedValue)} is not expected on time.
              </>
            )}
          </>
        )}
      </p>
      <ScoreTrend month={o.month} asOf={o.asOf} />
      {!o.monthOver && (
        <Suspense fallback={<Skeleton className="h-9 w-80" />}>
          <Calls o={o} view={view} />
        </Suspense>
      )}
    </>
  );

  return (
    <div>
      <Suspense fallback={<div className="mb-3.5 h-14 rounded-[12px] border border-border" aria-hidden />}>
        <Attention view={view} />
      </Suspense>

      <Readiness
        segments={segments(o)}
        sentences={sentencesOf(o)}
        score={pct(t.score)}
        likely={o.monthOver ? null : `likely ${pctRound(t.scoreLow).replace("%", "")} to ${pctRound(t.scoreHigh)}`}
        planned={t.planned}
        days={o.days}
        asOf={o.asOf}
        month={o.month}
        aside={aside}
        doFirst={
          o.monthOver ? (
            <PastMonthNote o={o} view={view} />
          ) : (
            <Suspense fallback={<DoFirstSkeleton />}>
              <DoFirstLoaded view={view} />
            </Suspense>
          )
        }
      />

      {/* Below the fold: the details v2 had, kept (the causes and their answers, every day's numbers). */}
      <div className="mt-10 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Suspense fallback={null}>
            <WhatHappened view={view} />
          </Suspense>
          {draft && (
            <section className="rounded-[14px] border border-border px-[22px] py-5">
              <Suspense fallback={<DoFirstSkeleton />}>
                <StartNowLoaded view={view} />
              </Suspense>
            </section>
          )}
          <section aria-label="Every build day" className="rounded-[14px] border border-border px-[22px] py-4">
            <DayTable days={o.days} total={t} />
          </section>
          {(t.unknownValueUnits > 0 || o.excludedUnits > 0) && (
            <p className="text-sm text-faint">
              {t.unknownValueUnits > 0 && `${units(t.unknownValueUnits)} planned units have no order price: they count in units, not in rupees. `}
              {o.excludedUnits > 0 && `${units(o.excludedUnits)} units on cancelled orders are left out.`}
            </p>
          )}
        </div>
        {!o.monthOver && (
          <section className="self-start rounded-[14px] border border-border px-[22px] py-5">
            <Why o={o} view={view} />
          </section>
        )}
      </div>

      <DrillPanel lines={o.lines} days={o.days} asOf={o.asOf} month={o.month} />
    </div>
  );
}

async function Attention({ view }: { view: View }) {
  const plan = await load(view, () => getChasePlan(view.asOf, view.month));
  const items = await attentionFor(view, plan.ok ? plan.data : null).catch(() => []);
  return <AttentionStrip items={items} view={view} />;
}

const WORDS = ["", "One", "Two", "Three", "Four", "Five"];

/** "Five calls today lift it to 30.9%" and the brief: both need the action plan. */
async function Calls({ o, view }: { o: OverviewData; view: View }) {
  const res = await load(view, () => getChasePlan(view.asOf, view.month));
  if (!res.ok) return null;
  const plan = res.data;
  const n = Math.min(5, plan.steps.length);
  const allCalls = plan.steps.slice(0, n).every((s) => s.kind === "chase_supplier");
  const noun = allCalls ? (n === 1 ? "call" : "calls") : n === 1 ? "step" : "steps";
  const brief = briefText({
    asOf: o.asOf,
    month: o.month,
    planStatus: o.planStatus,
    score: o.total.score,
    scoreLow: o.total.scoreLow,
    scoreHigh: o.total.scoreHigh,
    onTimeUnits: o.total.onTime,
    plannedUnits: o.total.planned,
    steps: plan.steps,
  });
  return (
    <div className="flex flex-wrap items-center gap-x-[18px] gap-y-3">
      {n > 0 && (
        <Link href={href("/actions", view)} className="flex items-center gap-2 text-[17px] font-semibold text-good underline-offset-4 hover:underline" data-testid="calls-link">
          {WORDS[n]} {noun} today {n === 1 ? "lifts" : "lift"} it to {pct(plan.steps[n - 1].cumulativeScore)}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      )}
      <CopyBrief text={brief} />
    </div>
  );
}

async function DoFirstLoaded({ view }: { view: View }) {
  const res = await load(view, () => getChasePlan(view.asOf, view.month));
  if (!res.ok) return <ErrorState title="The action plan could not be worked out" message={res.message} />;
  return <DoFirst plan={res.data} view={view} />;
}

async function StartNowLoaded({ view }: { view: View }) {
  const res = await load(view, () => getChasePlan(view.asOf, view.month));
  if (!res.ok) return <ErrorState title="The action plan could not be worked out" message={res.message} />;
  return <StartNow plan={res.data} view={view} />;
}

/** "Why it's low", then (once the action plan is ready) each cause's answer. */
function Why({ o, view }: { o: OverviewData; view: View }) {
  const shortfall = o.total.atRisk + o.total.lost;
  return (
    <Suspense fallback={<WhyLow why={o.why} shortfall={shortfall} view={view} />}>
      <WhyAnswered o={o} view={view} />
    </Suspense>
  );
}

async function WhyAnswered({ o, view }: { o: OverviewData; view: View }) {
  const shortfall = o.total.atRisk + o.total.lost;
  const res = await load(view, () => getChasePlan(view.asOf, view.month));
  const answers = res.ok ? Object.fromEntries(o.why.slice(0, 3).map((w) => [w.key, answerFor(w, res.data)])) : undefined;
  return <WhyLow why={o.why} shortfall={shortfall} view={view} answers={answers} />;
}

/** For the back-test dates, what was really built on time (the reviewer's check). */
async function WhatHappened({ view }: { view: View }) {
  const cases = await getBacktests().catch(() => []);
  const c = cases.find((x) => x.result.asOf === view.asOf && x.result.month === view.month);
  if (!c) return null;
  const r = c.result;
  return (
    <p className="flex items-start gap-2.5 rounded-[12px] border border-border px-4 py-3 text-base">
      <History aria-hidden className="mt-0.5 size-5 shrink-0 text-faint" />
      <span>
        What really happened: <span className="font-semibold">{pct(r.actual / r.planned)}</span> was built on time
        {r.linesBefore ? ` (days before ${day(r.linesBefore)}, the last day with results)` : ""}. Predicted on {day(r.asOf)}: {pct(r.predicted / r.planned)}.{" "}
        <Link href={href("/how-it-works", view)} className="underline underline-offset-4">
          How the score is checked
        </Link>
      </span>
    </p>
  );
}

function PastMonthNote({ o, view }: { o: OverviewData; view: View }) {
  const start = `${o.month}-01`;
  return (
    <section aria-labelledby="month-over" className="flex flex-1 flex-col">
      <h2 id="month-over" className="text-[17px] font-bold">
        This month is over
      </h2>
      <p className="mt-2 text-base text-muted-foreground">
        Every build day of {monthName(o.month)} is before {day(o.asOf)}, so there is nothing left to chase. To see what the score said at the start of the month, and
        how close it came, look at it as of {day(start)}.
      </p>
      <Link href={href("/", { ...view, asOf: start })} className="mt-4 inline-flex items-center gap-2 self-start text-[17px] font-semibold text-good underline-offset-4 hover:underline">
        See {monthName(o.month)} as of {day(start)}
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </section>
  );
}

function DoFirstSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <p className="sr-only">Working out the action plan</p>
      <Skeleton className="h-6 w-32" />
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );
}
