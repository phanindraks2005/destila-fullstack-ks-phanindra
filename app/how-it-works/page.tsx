import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowDown, ArrowRight, CheckCircle2, CircleAlert } from "lucide-react";
import { Card } from "@/components/app/card";
import { ErrorState, PageSkeleton } from "@/components/app/states";
import { ReliabilityChart } from "@/components/method/reliability-chart";
import { DEFAULT_PARAMS } from "@/lib/engine";
import { getBacktests, type BacktestCase } from "@/lib/server/engine-cache";
import { loadAny, scoreFor } from "@/lib/server/views";
import { day, dayLong, monthName, pct, units } from "@/lib/ui/format";
import { viewOf } from "@/lib/ui/params";

export const metadata: Metadata = { title: "How the score works" };

export default function HowItWorksPage({ searchParams }: PageProps<"/how-it-works">) {
  return (
    <Suspense fallback={<PageSkeleton label="Checking the score against past months (about ten seconds the first time)…" />}>
      <HowItWorks searchParams={searchParams} />
    </Suspense>
  );
}

const pp = (a: number, b: number) => `${Math.abs((a - b) * 100).toFixed(1)} points ${a >= b ? "high" : "low"}`;

async function HowItWorks({ searchParams }: Pick<PageProps<"/how-it-works">, "searchParams">) {
  await connection();
  const view = viewOf(await searchParams);
  const res = await loadAny(async () => ({
    cases: await getBacktests(),
    score: await scoreFor(view),
  }));
  if (!res.ok) return <ErrorState message={res.message} />;
  const { cases, score } = res.data;
  const nov = cases.find((c) => c.label === "November")!.result;
  const exec = score.execution;

  return (
    <article className="grid grid-cols-12 gap-4 xl:gap-5">
      <Card as="section" hero i={0} aria-labelledby="hw-head" className="col-span-12 grid grid-cols-1 items-end gap-x-12 gap-y-6 lg:grid-cols-[auto_1fr]">
        <p className="glow-score tabular font-display text-[7rem] font-semibold leading-[0.85] tracking-tight">{pct(nov.predicted / nov.planned)}</p>
        <div className="pb-3">
          <h1 id="hw-head" className="text-balance text-[2.25rem] font-semibold leading-[1.15] tracking-tight">
            On {day(nov.asOf)} the score said {pct(nov.predicted / nov.planned)} of November would be built on time. {pct(nov.actual / nov.planned)} was.
          </h1>
          <p className="mt-3 text-xl text-muted-foreground">
            It was worked out with only what was known on {day(nov.asOf)}, then compared with what the factory really built. This page explains how it works and how well it has done.
          </p>
        </div>
      </Card>

      <Card as="section" i={1} aria-labelledby="means" className="col-span-12">
        <h2 id="means" className="text-2xl font-semibold tracking-tight">
          What the score means
        </h2>
        <p className="mt-3 max-w-[70ch] text-xl leading-relaxed">
          Of all the units in the month&rsquo;s <strong>final</strong> production plan, the share we expect to be built <strong>on or before their planned day</strong>. A unit built a day late does not count. If the plan
          is changed during the month, the score is still measured against the final plan, so re-planning never makes the score look better.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-4 text-xl">
          <span className="rounded-[8px] bg-seg-expected px-4 py-2 font-semibold text-on-mark">Units expected on time</span>
          <span className="text-2xl text-muted-foreground" aria-label="divided by">
            ÷
          </span>
          <span className="rounded-[8px] border-2 border-foreground px-4 py-2 font-semibold">Planned units in the final plan</span>
          <span className="text-2xl text-muted-foreground" aria-label="equals">
            =
          </span>
          <span className="tabular font-display text-4xl font-semibold">{pct(score.tree.score)}</span>
          <span className="text-base text-muted-foreground">
            ({monthName(score.month)}, as of {day(score.asOf)})
          </span>
        </div>
      </Card>

      <Card as="section" i={2} aria-labelledby="how" className="col-span-12">
        <h2 id="how" className="text-2xl font-semibold tracking-tight">
          How it is worked out
        </h2>
        <ol className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-5">
          {[
            ["The plan", "Every line of the month's final plan: which product, for which order, how many, on which day."],
            ["What each line needs", "The product's parts list times the quantity: every part, every unit."],
            ["Where each part is", "In stock, waiting for quality check, on a PO with a supplier, or not ordered yet."],
            ["When it will arrive", "Each supplier's own record of how late it delivers, learned from its past deliveries before the date."],
            ["500 possible futures", "Parts arrive on dates drawn from those records; the factory builds when the last part is ready. The score is the average."],
          ].map(([t, d], i) => (
            <li key={t} className="relative flex flex-col rounded-[8px] border border-border bg-raised/60 p-5">
              <span className="tabular flex size-8 items-center justify-center rounded-full bg-muted text-base font-semibold ring-1 ring-hairline-strong">{i + 1}</span>
              <p className="mt-1 text-lg font-semibold">{t}</p>
              <p className="mt-2 text-base text-muted-foreground">{d}</p>
              {i < 4 && (
                <>
                  <ArrowRight aria-hidden className="absolute -right-3 top-1/2 z-10 hidden size-6 -translate-y-1/2 rounded-full bg-card text-muted-foreground lg:block" />
                  <ArrowDown aria-hidden className="mx-auto -mb-6 mt-3 size-6 text-muted-foreground lg:hidden" />
                </>
              )}
            </li>
          ))}
        </ol>
        <p className="mt-6 max-w-[70ch] text-lg leading-relaxed text-muted-foreground">
          The <strong className="text-foreground">likely range</strong> is where the middle 8 of every 10 futures land. A line is either built on its day or not, so one line&rsquo;s range is wide; the month&rsquo;s range
          is narrow because many lines add up.
        </p>
      </Card>

      <Card as="section" i={3} aria-labelledby="params" className="col-span-12">
        <h2 id="params" className="text-2xl font-semibold tracking-tight">
          The main settings
        </h2>
        <p className="mt-2 text-lg text-muted-foreground">Most are learned from the data before the date, not set by hand. Values as of {day(score.asOf)}.</p>
        <table className="mt-5 w-full overflow-hidden rounded-[8px] text-base">
          <thead className="border-b border-hairline-strong bg-raised text-left text-muted-foreground">
            <tr>
              <th className="py-2.5 pl-4 pr-6 font-medium">Setting</th>
              <th className="py-2 pr-6 font-medium">Value</th>
              <th className="py-2 font-medium">Where it comes from</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border align-top">
            <Param name="Only what was known on the date" value="Events before the date" source="Nothing dated on or after the as-of date is read, so the score for a past date is the score we would really have had." />
            <Param name="Possible futures played out" value={`${DEFAULT_PARAMS.runs}, same answer every time`} source="Enough that running it again moves the month by about 0.1 points." />
            <Param
              name="Days between parts ready and the build"
              value={`${exec.buildLagDays} day${exec.buildLagDays === 1 ? "" : "s"} usually`}
              source={`Learned from past builds before the date (${exec.source.replace(/\(.*\)/, "").trim()}).`}
            />
            <Param name="Lines built on their day when parts are in time" value={pct(exec.onTimeRate, 0)} source="Learned from past builds before the date. The rest slip a day or two." />
            <Param
              name="How much one supplier's own record counts"
              value={`A supplier with n deliveries: n ÷ (n + ${DEFAULT_PARAMS.shrinkK})`}
              source="With few deliveries, a supplier is judged mostly like other domestic or import suppliers."
            />
            <Param
              name="Parts nobody has ordered"
              value="Ordered today"
              source="Assumed ordered today from the usual supplier, at its usual lead time. The action plan lists them apart, with what is lost if nobody orders."
            />
            <Param name="“Chase the supplier” means" value="It ships now" source="As fast as that supplier's fastest 10% of past orders: about 4 days for domestic suppliers and 7 for imports on 15 Dec." />
          </tbody>
        </table>
      </Card>

      <Card as="section" i={4} aria-labelledby="check" className="col-span-12">
        <h2 id="check" className="text-2xl font-semibold tracking-tight">
          Checked against what really happened
        </h2>
        <p className="mt-2 max-w-[70ch] text-lg text-muted-foreground">
          The method was chosen on October only. November and the first half of December were then scored once, with no change, as of the first of the month.
        </p>
        <BacktestTable cases={cases} />
        <h3 className="mt-10 border-t border-border pt-8 text-xl font-semibold">Are the chances honest?</h3>
        <p className="mt-1 max-w-[70ch] text-lg text-muted-foreground">
          Plan lines grouped by the chance the score gave them, against how many were really built on time. Bigger dots hold more lines. Dots near the dashed line mean the chances can be trusted.
        </p>
        <ReliabilityChart series={cases.filter((c) => c.role === "test").map((c) => ({ label: c.label, rows: c.reliability }))} />
        <ReliabilitySummary cases={cases.filter((c) => c.role === "test")} />
      </Card>

      <Card as="section" i={5} aria-labelledby="limits" className="col-span-12">
        <h2 id="limits" className="text-2xl font-semibold tracking-tight">
          What the score does not know
        </h2>
        <ul className="mt-4 max-w-[75ch] list-disc space-y-2 pl-6 text-lg">
          <li>Whether a supplier really has the goods when chased. Nothing in the data records what a chase achieved.</li>
          <li>Changes to the plan or cancelled orders have no date in the data, so they are taken as known on every date.</li>
          <li>The factory&rsquo;s pace is learned for the whole factory, not per product family: there is too little history per family.</li>
          <li>Only about one and a half months could be used as a test. Each is within its likely range; that is evidence, not proof.</li>
        </ul>
      </Card>
    </article>
  );
}

function Param({ name, value, source }: { name: string; value: string; source: string }) {
  return (
    <tr>
      <td className="py-3 pl-4 pr-6 font-semibold">{name}</td>
      <td className="tabular py-3 pr-6">{value}</td>
      <td className="py-3 text-muted-foreground">{source}</td>
    </tr>
  );
}

function BacktestTable({ cases }: { cases: BacktestCase[] }) {
  return (
    <table className="mt-5 w-full overflow-hidden rounded-[8px] text-base" data-testid="backtest-table">
      <thead className="border-b border-hairline-strong bg-raised text-left text-muted-foreground">
        <tr>
          <th className="py-2.5 pl-4 pr-4 font-medium">Month</th>
          <th className="py-2 pr-4 font-medium">Scored as of</th>
          <th className="py-2 pr-4 text-right font-medium">The score said</th>
          <th className="py-2 pr-4 text-right font-medium">Likely range</th>
          <th className="py-2 pr-4 text-right font-medium">Really built on time</th>
          <th className="py-2 font-medium">Result</th>
        </tr>
      </thead>
      <tbody className="tabular divide-y divide-border">
        {cases.map((c) => {
          const r = c.result;
          const said = r.predicted / r.planned;
          const real = r.actual / r.planned;
          const inside = r.actual >= r.range.p10 && r.actual <= r.range.p90;
          return (
            <tr key={c.label}>
              <td className="py-3 pl-4 pr-4">
                <span className="font-semibold">{c.label}</span>
                <span className="block text-sm text-muted-foreground">{c.role === "training" ? "Used to choose the method" : "Test: not used to choose anything"}</span>
              </td>
              <td className="py-3 pr-4">{dayLong(r.asOf)}</td>
              <td className="py-3 pr-4 text-right text-lg font-semibold">{pct(said)}</td>
              <td className="py-3 pr-4 text-right text-muted-foreground">
                {pct(r.range.p10 / r.planned, 0)} to {pct(r.range.p90 / r.planned, 0)}
              </td>
              <td className="py-3 pr-4 text-right text-lg font-semibold">
                {pct(real)}
                <span className="block text-sm font-normal text-muted-foreground">
                  {units(r.actual)} of {units(r.planned)} units
                </span>
              </td>
              <td className="py-3">
                <span className="flex items-center gap-2">
                  {inside ? <CheckCircle2 aria-hidden className="size-5 text-good" /> : <CircleAlert aria-hidden className="size-5 text-warn" />}
                  {pp(said, real)}, {inside ? "inside the range" : "outside the range"}
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function ReliabilitySummary({ cases }: { cases: BacktestCase[] }) {
  const pool = (i: number) => {
    const rows = cases.map((c) => c.reliability[i]);
    const units_ = rows.reduce((a, r) => a + r.plannedUnits, 0);
    return {
      lines: rows.reduce((a, r) => a + r.lines, 0),
      said: units_ ? rows.reduce((a, r) => a + r.predicted * r.plannedUnits, 0) / units_ : 0,
      real: units_ ? rows.reduce((a, r) => a + r.actual * r.plannedUnits, 0) / units_ : 0,
    };
  };
  const low = pool(0);
  const high = pool(4);
  return (
    <p className="mt-4 max-w-[75ch] text-lg">
      Lines the score gave less than a 20% chance ({low.lines} of them) were built on time {pct(low.real, 0)} of the time; it said {pct(low.said, 0)}. Lines it gave 80% or more ({high.lines}) were built on time{" "}
      {pct(high.real, 0)} of the time; it said {pct(high.said, 0)}. The middle groups hold few lines and move around.
    </p>
  );
}
