import { CountUp } from "@/components/app/count-up";
import { PlanBar } from "@/components/app/plan-bar";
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
  const stillPossible = t.expected + t.atRisk;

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

      <dl className="mt-8 grid grid-cols-3 gap-6 border-t border-border pt-6">
        <Figure label="Already built on time" value={t.built} total={t.planned} />
        <Figure
          label="Still possible"
          value={stillPossible}
          total={t.planned}
          note={o.monthOver ? "The month is over." : `${units(t.expected)} of them expected on time`}
        />
        <Figure label="Already lost" value={t.lost} total={t.planned} note={t.lost > 0 ? "Their day passed and they were not built." : undefined} />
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

function Figure({ label, value, total, note }: { label: string; value: number; total: number; note?: string }) {
  return (
    <div>
      <dt className="text-base text-muted-foreground">{label}</dt>
      <dd className="mt-1">
        <CountUp value={value} className="tabular text-[2rem] font-semibold leading-none" />
        <span className="ml-2 text-base text-muted-foreground">units ({pctRound(total ? value / total : 0)})</span>
      </dd>
      {note && <dd className="mt-1 text-base text-muted-foreground">{note}</dd>}
    </div>
  );
}
