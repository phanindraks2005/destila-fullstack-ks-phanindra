import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { History } from "lucide-react";
import { ErrorState, PageSkeleton } from "@/components/app/states";
import { DrillPanel } from "@/components/drill/drill-panel";
import { DayChart } from "@/components/overview/day-chart";
import { FirstActions, StartNow } from "@/components/overview/first-actions";
import { Headline } from "@/components/overview/headline";
import { WhyLow } from "@/components/overview/why-low";
import { Skeleton } from "@/components/ui/skeleton";
import { getBacktests, getChasePlan } from "@/lib/server/engine-cache";
import { load, scoreFor } from "@/lib/server/views";
import { day, monthName, pct } from "@/lib/ui/format";
import { buildOverview, type OverviewData } from "@/lib/ui/overview";
import { href, viewOf, type View } from "@/lib/ui/params";
import { answerFor } from "@/lib/ui/why-answer";

export default function OverviewPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<PageSkeleton label="Working out the score for this month…" />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

async function Overview({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  await connection();
  const view = viewOf(await searchParams);
  const res = await load(view, () => scoreFor(view));
  if (!res.ok) return <ErrorState message={res.message} />;
  const o = buildOverview(res.data);
  const draft = o.planStatus === "draft";

  return (
    <>
      <Headline
        o={o}
        actual={
          <Suspense fallback={null}>
            <WhatHappened view={view} />
          </Suspense>
        }
      />

      {o.monthOver ? (
        <PastMonthNote o={o} view={view} />
      ) : (
        <div className={draft ? "mt-12 grid grid-cols-1 gap-12 xl:grid-cols-[7fr_5fr]" : "mt-12 grid grid-cols-1 gap-12 xl:grid-cols-[6fr_5fr]"}>
          {draft ? (
            <>
              <Suspense fallback={<ActionsSkeleton />}>
                <Actions view={view} draft />
              </Suspense>
              <Why o={o} view={view} />
            </>
          ) : (
            <>
              <Why o={o} view={view} />
              <Suspense fallback={<ActionsSkeleton />}>
                <Actions view={view} />
              </Suspense>
            </>
          )}
        </div>
      )}

      <div className="mt-14 border-t border-border pt-10">
        <DayChart days={o.days} asOf={o.asOf} total={o.total} />
      </div>

      <DrillPanel lines={o.lines} days={o.days} asOf={o.asOf} month={o.month} />
    </>
  );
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

async function Actions({ view, draft = false }: { view: View; draft?: boolean }) {
  const res = await load(view, () => getChasePlan(view.asOf, view.month));
  if (!res.ok) return <ErrorState title="The action plan could not be worked out" message={res.message} />;
  return draft ? <StartNow plan={res.data} view={view} /> : <FirstActions plan={res.data} view={view} />;
}

/** For the back-test dates, what was really built on time (the reviewer's check). */
async function WhatHappened({ view }: { view: View }) {
  const cases = await getBacktests().catch(() => []);
  const c = cases.find((x) => x.result.asOf === view.asOf && x.result.month === view.month);
  if (!c) return null;
  const r = c.result;
  return (
    <p className="mt-4 flex items-start gap-2 rounded-md bg-good-soft px-4 py-3 text-lg">
      <History aria-hidden className="mt-1 size-5 shrink-0 text-good" />
      <span>
        What really happened: <span className="font-semibold">{pct(r.actual / r.planned)}</span> was built on time
        {r.linesBefore ? ` (days before ${day(r.linesBefore)}, the last day with results)` : ""}. Predicted on {day(r.asOf)}:{" "}
        {pct(r.predicted / r.planned)}.{" "}
        <Link href={href("/how-it-works", view)} className="text-info underline-offset-4 hover:underline">
          How the score is checked
        </Link>
      </span>
    </p>
  );
}

function PastMonthNote({ o, view }: { o: OverviewData; view: View }) {
  const start = `${o.month}-01`;
  return (
    <section className="mt-10 max-w-3xl">
      <h2 className="text-2xl font-semibold tracking-tight">This month is over</h2>
      <p className="mt-2 text-lg text-muted-foreground">
        Every build day of {monthName(o.month)} is before {day(o.asOf)}, so there is nothing left to chase. To see what the score said at the start of the month,
        and how close it came, look at it as of {day(start)}.
      </p>
      <Link
        href={href("/", { ...view, asOf: start })}
        className="mt-4 inline-flex rounded-md bg-primary px-4 py-2.5 text-base font-semibold text-primary-foreground hover:bg-primary/90"
      >
        See {monthName(o.month)} as of {day(start)}
      </Link>
    </section>
  );
}

function ActionsSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <p className="sr-only">Working out the action plan</p>
      <Skeleton className="h-8 w-52" />
      <Skeleton className="h-7 w-80" />
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-14 w-full" />
      ))}
      <p className="text-base text-muted-foreground">Working out the action plan…</p>
    </div>
  );
}
