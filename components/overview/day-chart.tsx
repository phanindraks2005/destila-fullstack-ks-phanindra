"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, CalendarDays, Check, ChevronRight } from "lucide-react";
import { CardHead } from "@/components/app/card";
import { SegmentSwatch } from "@/components/app/plan-bar";
import { useDrill } from "@/components/drill/use-drill";
import { Tooltip as Tip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SEGMENTS, type SegmentKey } from "@/lib/ui/copy";
import { day, dayWithWeekday, monthEnd, pctRound, units } from "@/lib/ui/format";
import type { DayRow, Split } from "@/lib/ui/overview";
import { cn } from "@/lib/utils";

const KEYS: SegmentKey[] = ["built", "expected", "atRisk", "lost"];
const FILL: Record<SegmentKey, string> = {
  built: "var(--seg-built)",
  expected: "var(--seg-expected)",
  atRisk: "url(#hatch-risk)",
  lost: "url(#hatch-lost)",
};

/** The on-time share's step on the one-hue ramp, and the text colour that reads on it. */
const STEPS = [0.1, 0.25, 0.4, 0.6, 0.8];
const stepOf = (share: number) => STEPS.filter((s) => share >= s).length;
const HEAT = ["bg-heat-0", "bg-heat-1", "bg-heat-2", "bg-heat-3", "bg-heat-4", "bg-heat-5"];
const HEAT_INK = (n: number) => (n >= 4 ? "text-[var(--heat-ink-hi)]" : "text-[var(--heat-ink-lo)]");
const RAMP_LABELS = ["under 10%", "10–25%", "25–40%", "40–60%", "60–80%", "80% or more"];

/**
 * "Month at a glance": every build day as a calendar tile (UI v2) or as stacked bars (v1's
 * chart), and the same numbers as a table. Clicking a day opens it in the drill-down.
 */
export function DayChart({ days, asOf, total, month }: { days: DayRow[]; asOf: string; total: Split & { onTime: number }; month: string }) {
  const [view, setView] = useState<"calendar" | "bars">("calendar");
  return (
    <section aria-labelledby="spread" className="flex h-full flex-col">
      <CardHead id="spread" title="Month at a glance" help={view === "calendar" ? "Each build day's share expected on time. Click a day to see its orders." : "Planned units per build day. Click a day to see its orders."}>
        <div role="group" aria-label="Show the month as" className="flex rounded-[8px] border border-input bg-background p-0.5">
          {(
            [
              ["calendar", "Calendar", CalendarDays],
              ["bars", "Bars", BarChart3],
            ] as const
          ).map(([v, label, Icon]) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-base text-muted-foreground transition-colors hover:text-foreground",
                view === v && "bg-primary font-semibold text-primary-foreground hover:text-primary-foreground",
              )}
            >
              <Icon aria-hidden className="size-4" />
              {label}
            </button>
          ))}
        </div>
      </CardHead>

      <div className="mt-5 flex-1">{view === "calendar" ? <Calendar days={days} asOf={asOf} month={month} /> : <Bars days={days} asOf={asOf} />}</div>

      <DayTable days={days} total={total} />
    </section>
  );
}

// ---------------------------------------------------------------------------------
// Calendar heatmap
// ---------------------------------------------------------------------------------

function Calendar({ days, asOf, month }: { days: DayRow[]; asOf: string; month: string }) {
  const { open } = useDrill();
  const byDate = new Map(days.map((d) => [d.date, d]));
  const first = `${month}-01`;
  const last = monthEnd(month);
  const n = Number(last.slice(8));
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday first
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);

  return (
    <div>
      <div role="group" aria-label={`Calendar of ${days.length} build days, each with the share of its plan expected on time`} className="grid grid-cols-7 gap-1.5" data-testid="month-calendar">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => (
          <p key={w} aria-hidden className="pb-1 text-center text-sm text-muted-foreground">
            {w}
          </p>
        ))}
        {cells.map((date, i) => {
          if (!date) return <div key={`x${i}`} aria-hidden />;
          const d = byDate.get(date);
          const today = date === asOf;
          const num = Number(date.slice(8));
          if (!d)
            return (
              <div
                key={date}
                aria-hidden
                className={cn("flex h-[4.5rem] flex-col rounded-[8px] border border-dashed border-border px-2 py-1.5 text-sm text-muted-foreground", today && "border-solid border-now ring-2 ring-now")}
              >
                <span className="tabular">{num}</span>
                {today && <span className="mt-auto font-semibold text-foreground">Today</span>}
              </div>
            );
          const share = d.planned ? d.onTime / d.planned : 0;
          const step = stepOf(share);
          return (
            <Tip key={date}>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    onClick={() => open({ day: date })}
                    aria-label={`${num}${today && !d.past ? " Today" : ""} ${pctRound(share)} on time. ${dayWithWeekday(date)}${today && d.past ? ", today" : ""}${d.past ? ", done" : ""}: ${units(d.onTime)} of ${units(d.planned)} units. Open the day.`}
                    data-day={date}
                    data-past={d.past || undefined}
                    className={cn(
                      "relative flex h-[4.5rem] flex-col overflow-hidden rounded-[8px] px-2 py-1.5 text-left transition-[transform,box-shadow] hover:-translate-y-px hover:shadow-[0_0_0_2px_var(--foreground)] motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                      // Days already gone are flat, with their share as a strip; days to come are filled.
                      d.past ? "border border-border bg-raised text-foreground" : cn(HEAT[step], HEAT_INK(step)),
                      today && "ring-2 ring-now ring-offset-2 ring-offset-card shadow-[var(--glow-now)]",
                    )}
                  />
                }
              >
                {d.past && <span aria-hidden className={cn("absolute inset-x-0 bottom-0 h-1.5", HEAT[step])} />}
                <span className="relative flex items-center justify-between text-sm">
                  <span className="tabular font-semibold">{num}</span>{" "}
                  {d.past && <Check aria-hidden className="size-4" strokeWidth={2.5} />}
                  {today && !d.past && <span className="rounded-[4px] bg-now px-1 text-sm font-semibold leading-5 text-on-now">Today</span>}
                </span>{" "}
                <span className={cn("tabular relative mt-auto font-display font-semibold leading-none", d.past ? "mb-1 text-[1.25rem] text-muted-foreground" : "text-[1.5rem]")}>{pctRound(share)}</span>
              </TooltipTrigger>
              <TooltipContent className="text-sm">
                <DaySummary d={d} />
              </TooltipContent>
            </Tip>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          Expected on time
          <span aria-hidden className="flex overflow-hidden rounded-[4px]">
            {HEAT.map((h, i) => (
              <span key={h} className={cn("h-3.5 w-6", h)} title={RAMP_LABELS[i]} />
            ))}
          </span>
          <span className="sr-only">: darker tiles under 10%, brightest 80% or more</span>
          <span aria-hidden>0% → 100%</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="relative inline-block size-3.5 overflow-hidden rounded-[3px] border border-border bg-raised">
            <span className="absolute inset-x-0 bottom-0 h-1 bg-heat-3" />
          </span>
          <Check aria-hidden className="size-4" /> Done: the day has gone; the share built on time
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-3.5 rounded-[3px] ring-2 ring-now" />
          Today, {day(asOf)}
        </span>
      </div>
    </div>
  );
}

function DaySummary({ d }: { d: DayRow }) {
  return (
    <div className="min-w-52">
      <p className="font-semibold">{dayWithWeekday(d.date)}</p>
      <p className="opacity-80">
        {units(d.planned)} planned on {d.orders} {d.orders === 1 ? "order" : "orders"}
      </p>
      <dl className="mt-1.5 space-y-0.5">
        {KEYS.filter((k) => d[k] > 0.5).map((k) => (
          <div key={k} className="flex items-center justify-between gap-6">
            <dt className="flex items-center gap-2">
              <SegmentSwatch k={k} />
              {SEGMENTS[k].label}
            </dt>
            <dd className="tabular font-semibold">{units(d[k])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// ---------------------------------------------------------------------------------
// Stacked bars (v1's chart, restyled)
// ---------------------------------------------------------------------------------

function Bars({ days, asOf }: { days: DayRow[]; asOf: string }) {
  const { open } = useDrill();
  const firstFuture = days.find((d) => !d.past)?.date;
  const lastPast = [...days].reverse().find((d) => d.past)?.date;
  const yMax = Math.ceil(Math.max(...days.map((d) => d.planned), 1) / 500) * 500;
  return (
    <div>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-label="Legend">
        {KEYS.map((k) => (
          <li key={k} className="flex items-center gap-2">
            <SegmentSwatch k={k} />
            {SEGMENTS[k].label}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span aria-hidden className="inline-block h-4 w-1 rounded-sm bg-now" />
          Today
        </li>
      </ul>
      <div className="mt-4 h-[340px] w-full" role="img" aria-label={`Bar chart of ${days.length} build days. The same numbers, with a button to open each day, are under “Show the numbers by day” below the chart.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={days} margin={{ top: 28, right: 8, bottom: 4, left: 0 }} barCategoryGap="22%">
            <defs>
              <pattern id="hatch-risk" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(135)">
                <rect width="7" height="7" fill="color-mix(in oklab, var(--seg-risk) 45%, var(--hatch-mix))" />
                <rect width="3" height="7" fill="var(--seg-risk)" />
              </pattern>
              <pattern id="hatch-lost" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)">
                <rect width="7" height="7" fill="color-mix(in oklab, var(--seg-lost) 45%, var(--hatch-mix))" />
                <rect width="3" height="7" fill="var(--seg-lost)" />
              </pattern>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            {lastPast && (
              <ReferenceArea x1={days[0].date} x2={lastPast} fill="var(--muted)" fillOpacity={0.6} ifOverflow="extendDomain" label={{ value: "Done", position: "insideTopLeft", fill: "var(--chart-axis)", fontSize: 14 }} />
            )}
            <XAxis dataKey="date" tickFormatter={(d: string) => String(Number(d.slice(8)))} tick={{ fill: "var(--chart-axis)", fontSize: 14 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} interval={0} />
            <YAxis domain={[0, yMax]} ticks={Array.from({ length: yMax / 500 + 1 }, (_, i) => i * 500)} tickFormatter={(v: number) => units(v)} tick={{ fill: "var(--chart-axis)", fontSize: 14 }} tickLine={false} axisLine={false} width={52} />
            <Tooltip cursor={{ fill: "var(--muted)", fillOpacity: 0.6 }} content={<DayTip />} />
            {KEYS.map((k) => (
              <Bar
                key={k}
                dataKey={k}
                stackId="d"
                fill={FILL[k]}
                stroke="var(--card)"
                strokeWidth={1.5}
                maxBarSize={22}
                isAnimationActive="auto"
                animationDuration={600}
                cursor="pointer"
                onClick={(d: { payload?: DayRow }) => d.payload && open({ day: d.payload.date })}
              />
            ))}
            {firstFuture && (
              <ReferenceLine x={firstFuture} position="start" stroke="var(--now)" strokeWidth={4} label={{ value: `Today, ${day(asOf)}`, position: "top", fill: "var(--foreground)", fontSize: 14, fontWeight: 600 }} />
            )}
            {/* Floor tape alone is 1.6:1 on white; a core line keeps it visible in both themes (WCAG 1.4.11). */}
            {firstFuture && <ReferenceLine x={firstFuture} position="start" stroke="var(--foreground)" strokeWidth={1.5} />}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function DayTip({ active, payload }: { active?: boolean; payload?: { payload: DayRow }[] }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="float rounded-[8px] border border-border bg-popover px-4 py-3 text-base text-popover-foreground">
      <DaySummary d={payload[0].payload} />
      <p className="mt-2 text-sm text-muted-foreground">Click to see the orders</p>
    </div>
  );
}

/** The chart's numbers as a table (also what the "totals add up" test reads). */
function DayTable({ days, total }: { days: DayRow[]; total: Split & { onTime: number } }) {
  const { open } = useDrill();
  return (
    <details className="group mt-5 border-t border-border pt-4">
      <summary className="flex cursor-pointer select-none items-center gap-1.5 text-base font-semibold text-info underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        Show the numbers by day
      </summary>
      <div className="mt-3 overflow-x-auto rounded-[8px] border border-border">
        <table className="w-full text-base" data-testid="day-table">
          <thead className="border-b border-border bg-raised text-left text-sm text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Build day</th>
              <th className="px-4 py-2 text-right font-medium">Planned</th>
              {KEYS.map((k) => (
                <th key={k} className="px-4 py-2 text-right font-medium">
                  {SEGMENTS[k].label}
                </th>
              ))}
              <th className="px-4 py-2 text-right font-medium">On time in total</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody className="tabular">
            {days.map((d) => (
              <tr key={d.date} data-testid="day-row" className="border-b border-border/60 last:border-0 hover:bg-raised">
                <td className="px-4 py-2">
                  <button type="button" onClick={() => open({ day: d.date })} className="text-left font-medium underline-offset-4 hover:underline">
                    {dayWithWeekday(d.date)}
                  </button>
                </td>
                <td className="px-4 py-2 text-right" data-col="planned">
                  {units(d.planned)}
                </td>
                {KEYS.map((k) => (
                  <td key={k} className="px-4 py-2 text-right" data-col={k}>
                    {units(d[k])}
                  </td>
                ))}
                <td className="px-4 py-2 text-right font-semibold" data-col="onTime">
                  {units(d.onTime)}
                </td>
                <td className="px-2 text-muted-foreground">
                  <ChevronRight aria-hidden className="size-4" />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="tabular border-t-2 border-border font-semibold">
            <tr data-testid="day-total">
              <td className="px-4 py-2">Month</td>
              <td className="px-4 py-2 text-right" data-col="planned">
                {units(total.planned)}
              </td>
              {KEYS.map((k) => (
                <td key={k} className="px-4 py-2 text-right" data-col={k}>
                  {units(total[k])}
                </td>
              ))}
              <td className="px-4 py-2 text-right" data-col="onTime">
                {units(total.onTime)}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </details>
  );
}
