import { CountUp } from "@/components/app/count-up";
import { PlanBar, SegmentSwatch } from "@/components/app/plan-bar";
import type { SegmentKey } from "@/lib/ui/copy";
import { monthName, pct, pctRound, rupees, units } from "@/lib/ui/format";
import type { OverviewData } from "@/lib/ui/overview";
import { BigPct } from "./big-pct";

/** The one bold moment of the page: the month's score in words and as one number. */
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

  return (
    <section aria-labelledby="headline" className="border-b border-border pb-10">
      <div className="grid grid-cols-1 items-end gap-x-12 gap-y-4 lg:grid-cols-[auto_1fr]">
        <BigPct value={t.score} />
        <div className="max-w-[46rem] pb-3">
          <h1 id="headline" className="text-balance text-[2.5rem] font-semibold leading-[1.15] tracking-tight">
            {sentence}
          </h1>
          <p className="mt-3 text-xl leading-relaxed text-muted-foreground">
            {o.monthOver ? (
              <>
                <span className="tabular font-semibold text-foreground">{units(t.built)}</span> of{" "}
                <span className="tabular">{units(t.planned)}</span> planned units were built on their day.
              </>
            ) : (
              <>
                Likely between <span className="font-semibold text-foreground">{pctRound(t.scoreLow)}</span> and{" "}
                <span className="font-semibold text-foreground">{pctRound(t.scoreHigh)}</span>: about{" "}
                <span className="tabular font-semibold text-foreground">{units(t.onTime)}</span> of{" "}
                <span className="tabular">{units(t.planned)}</span> planned units.{" "}
                {t.valueAtRisk > 0 && (
                  <>
                    <span className="font-semibold text-foreground">{rupees(t.valueAtRisk)}</span> of the plan&rsquo;s {rupees(t.plannedValue)} is not expected on time.
                  </>
                )}
              </>
            )}
          </p>
          {actual}
        </div>
      </div>

      {/* The cards use the plan bar's own words and swatches, so the two read as one (Phase 5 review). */}
      <dl className="mt-8 grid grid-cols-3 gap-6 border-t border-border pt-6" data-testid="headline-cards">
        <Figure label="Built on time" swatch="built" value={t.built} total={t.planned} />
        <Figure label="Still to build" value={stillToBuild} total={t.planned}>
          {o.monthOver ? (
            "The month is over."
          ) : (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1" data-testid="still-to-build-split">
              <span className="flex items-center gap-1.5">
                <SegmentSwatch k="expected" />
                <span>
                  <span className="tabular font-semibold text-foreground">{units(t.expected)}</span> expected on time,{" "}
                </span>
              </span>
              <span className="flex items-center gap-1.5">
                <SegmentSwatch k="atRisk" />
                <span>
                  <span className="tabular font-semibold text-foreground">{units(t.atRisk)}</span> at risk
                </span>
              </span>
            </span>
          )}
        </Figure>
        <Figure label="Already lost" swatch="lost" value={t.lost} total={t.planned}>
          {t.lost > 0 &&
            `Their day passed before they were built.${t.lostBuiltLate > 0 ? ` ${units(t.lostBuiltLate)} ${t.lostBuiltLate === 1 ? "was" : "were"} built late.` : ""}`}
        </Figure>
      </dl>

      <PlanBar split={t} className="mt-6" />
      {(t.unknownValueUnits > 0 || o.excludedUnits > 0) && (
        <p className="mt-4 text-sm text-muted-foreground">
          {t.unknownValueUnits > 0 && `${units(t.unknownValueUnits)} planned units have no order price: they count in units, not in rupees. `}
          {o.excludedUnits > 0 && `${units(o.excludedUnits)} units on cancelled orders are left out.`}
        </p>
      )}
    </section>
  );
}

function Figure({ label, swatch, value, total, children }: { label: string; swatch?: SegmentKey; value: number; total: number; children?: React.ReactNode }) {
  return (
    <div>
      <dt className="flex items-center gap-2 text-base text-muted-foreground">
        {swatch && <SegmentSwatch k={swatch} />}
        {label}
      </dt>
      <dd className="mt-1">
        <CountUp value={value} className="tabular text-[2rem] font-semibold leading-none" />
        <span className="ml-2 text-base text-muted-foreground">units ({pctRound(total ? value / total : 0)})</span>
      </dd>
      {children && <dd className="mt-1 text-base text-muted-foreground">{children}</dd>}
    </div>
  );
}
