import { Card } from "@/components/app/card";
import { CountUp } from "@/components/app/count-up";
import { PlanBar, SegmentSwatch } from "@/components/app/plan-bar";
import { ScoreGauge } from "@/components/app/score-gauge";
import { SEGMENTS, type SegmentKey } from "@/lib/ui/copy";
import { monthName, pct, pctRound, rupees, units } from "@/lib/ui/format";
import type { OverviewData } from "@/lib/ui/overview";
import { cn } from "@/lib/utils";

/**
 * The one bold moment of the page: the month's score as a dial, the sentence beside it, and
 * the plan bar. Then four tiles whose mini bars add up to the plan (UI v2).
 */
export function Headline({ o, actual }: { o: OverviewData; actual?: React.ReactNode }) {
  const t = o.total;
  const name = monthName(o.month);
  const draft = o.planStatus === "draft";
  const sentence = o.monthOver
    ? `${name}: ${pct(t.score)} of the plan was built on time.`
    : draft
      ? `${name} (draft plan): about ${pctRound(t.score)} of it could be built on time.`
      : `${name}: about ${pctRound(t.score)} of the plan will be built on time.`;
  const stillToBuild = t.expected + t.atRisk;
  const share = (v: number) => (t.planned ? v / t.planned : 0);

  return (
    <>
      <Card as="section" hero i={0} aria-labelledby="headline" className="col-span-12">
        <div className="grid grid-cols-1 items-center gap-x-10 gap-y-6 lg:grid-cols-[auto_1fr]">
          <ScoreGauge
            value={t.score}
            built={share(t.built)}
            low={o.monthOver ? undefined : t.scoreLow}
            high={o.monthOver ? undefined : t.scoreHigh}
            caption={o.monthOver ? "built on time" : undefined}
            testId="headline-score"
          />
          <div className="min-w-0 max-w-[50rem]">
            <h1 id="headline" className="text-balance text-[2.5rem] font-semibold leading-[1.12] tracking-tight">
              {sentence}
            </h1>
            <p className="mt-3 text-xl leading-relaxed text-muted-foreground">
              {o.monthOver ? (
                <>
                  <span className="tabular font-semibold text-foreground">{units(t.built)}</span> of <span className="tabular">{units(t.planned)}</span> planned
                  units were built on their day.
                </>
              ) : (
                <>
                  Likely between <span className="font-semibold text-foreground">{pctRound(t.scoreLow)}</span> and{" "}
                  <span className="font-semibold text-foreground">{pctRound(t.scoreHigh)}</span>: about{" "}
                  <span className="tabular font-semibold text-foreground">{units(t.onTime)}</span> of <span className="tabular">{units(t.planned)}</span> planned
                  units.{" "}
                  {t.valueAtRisk > 0 && (
                    <>
                      <span className="font-semibold text-foreground">{rupees(t.valueAtRisk)}</span> of the plan&rsquo;s {rupees(t.plannedValue)} is not expected on
                      time.
                    </>
                  )}
                </>
              )}
            </p>
            <PlanBar split={t} className="mt-6" showLegend={false} />
            {actual}
            {(t.unknownValueUnits > 0 || o.excludedUnits > 0) && (
              <p className="mt-3 text-sm text-muted-foreground">
                {t.unknownValueUnits > 0 && `${units(t.unknownValueUnits)} planned units have no order price: they count in units, not in rupees. `}
                {o.excludedUnits > 0 && `${units(o.excludedUnits)} units on cancelled orders are left out.`}
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Four tiles in the plan bar's own words and swatches; their shares add up to the plan (Phase 5 review). */}
      <div className="col-span-12 grid grid-cols-2 gap-4 xl:grid-cols-4" data-testid="headline-cards">
        <Tile k="built" i={1} value={t.built} share={share(t.built)}>
          {SEGMENTS.built.help}
        </Tile>
        {/* "Still to build" brackets the two middle tiles. */}
        <div className="col-span-2 grid grid-cols-2 gap-4 rounded-xl border border-dashed border-hairline-strong p-2 pt-0">
          <p className="col-span-2 flex flex-wrap items-baseline gap-x-2 px-2 pt-2 text-base text-muted-foreground">
            <span className="font-semibold text-foreground">Still to build</span>
            <span className="tabular">
              {units(stillToBuild)} units ({pctRound(share(stillToBuild))})
            </span>
            {o.monthOver ? (
              <span>The month is over.</span>
            ) : (
              <span className="sr-only" data-testid="still-to-build-split">
                {units(t.expected)} expected on time, {units(t.atRisk)} at risk
              </span>
            )}
          </p>
          <Tile k="expected" i={2} value={t.expected} share={share(t.expected)} flat>
            {SEGMENTS.expected.help}
          </Tile>
          <Tile k="atRisk" i={3} value={t.atRisk} share={share(t.atRisk)} flat>
            {SEGMENTS.atRisk.help}
          </Tile>
        </div>
        <Tile k="lost" i={4} value={t.lost} share={share(t.lost)}>
          {t.lost > 0
            ? `Their day passed before they were built.${t.lostBuiltLate > 0 ? ` ${units(t.lostBuiltLate)} ${t.lostBuiltLate === 1 ? "was" : "were"} built late.` : ""}`
            : "No day has passed with units still to build."}
        </Tile>
      </div>
    </>
  );
}

const BAR: Record<SegmentKey, string> = {
  built: "bg-seg-built",
  expected: "bg-seg-expected",
  atRisk: "hatch-risk",
  lost: "hatch-lost",
};

/** One part of the plan: its units, its share, and a mini bar on a 100% track. */
function Tile({ k, value, share, i, flat, children }: { k: SegmentKey; value: number; share: number; i: number; flat?: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn("rise flex min-w-0 flex-col rounded-xl p-5", flat ? "bg-raised" : "panel")}
      style={{ ["--i" as string]: i }}
      data-testid="kpi"
      data-seg={k}
      data-units={units(value)}
    >
      <p className="flex items-center gap-2 text-base text-muted-foreground">
        <SegmentSwatch k={k} />
        {SEGMENTS[k].label}
      </p>
      <p className="mt-2 flex items-baseline gap-2">
        <CountUp value={value} className="tabular font-display text-[2.75rem] font-semibold leading-none" />
        <span className="text-base text-muted-foreground">units</span>
        <span className="tabular ml-auto text-lg font-semibold">{pctRound(share)}</span>
      </p>
      <div aria-hidden className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted presentation:bg-background">
        <div className={cn("h-full rounded-full", BAR[k])} style={{ width: `${Math.max(share * 100, share > 0 ? 1 : 0)}%` }} />
      </div>
      <p className="mt-3 text-base text-muted-foreground">{children}</p>
    </div>
  );
}
