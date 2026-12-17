"use client";

import { Bar, BarChart, CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronRight } from "lucide-react";
import { SegmentSwatch } from "@/components/app/plan-bar";
import { useDrill } from "@/components/drill/use-drill";
import { SEGMENTS, type SegmentKey } from "@/lib/ui/copy";
import { day, dayWithWeekday, units } from "@/lib/ui/format";
import type { DayRow, Split } from "@/lib/ui/overview";

const KEYS: SegmentKey[] = ["built", "expected", "atRisk", "lost"];
const FILL: Record<SegmentKey, string> = {
  built: "var(--seg-built)",
  expected: "var(--seg-expected)",
  atRisk: "url(#hatch-risk)",
  lost: "url(#hatch-lost)",
};

/**
 * Planned units per build day, split the same way as the month bar. Past days are on a
 * grey band, today is a floor-tape line, and clicking a day opens it.
 */
export function DayChart({ days, asOf, total }: { days: DayRow[]; asOf: string; total: Split & { onTime: number } }) {
  const { open } = useDrill();
  const firstFuture = days.find((d) => !d.past)?.date;
  const lastPast = [...days].reverse().find((d) => d.past)?.date;
  const yMax = Math.ceil(Math.max(...days.map((d) => d.planned), 1) / 500) * 500;

  return (
    <section aria-labelledby="spread">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="spread" className="text-2xl font-semibold tracking-tight">
            Spread over the month
          </h2>
          <p className="mt-1 text-base text-muted-foreground">Planned units per build day. Click a day to see its orders.</p>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-base" aria-label="Legend">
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
      </div>

      <div className="mt-6 h-[380px] w-full" role="img" aria-label={`Bar chart of ${days.length} build days. The same numbers, with a button to open each day, are under “Show the numbers by day” below the chart.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={days} margin={{ top: 28, right: 8, bottom: 4, left: 8 }} barCategoryGap="22%">
            <defs>
              <pattern id="hatch-risk" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(135)">
                <rect width="7" height="7" fill="color-mix(in oklab, var(--seg-risk) 45%, white)" />
                <rect width="3" height="7" fill="var(--seg-risk)" />
              </pattern>
              <pattern id="hatch-lost" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)">
                <rect width="7" height="7" fill="color-mix(in oklab, var(--seg-lost) 45%, white)" />
                <rect width="3" height="7" fill="var(--seg-lost)" />
              </pattern>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            {lastPast && (
              <ReferenceArea x1={days[0].date} x2={lastPast} fill="var(--muted)" fillOpacity={0.7} ifOverflow="extendDomain" label={{ value: "Done", position: "insideTopLeft", fill: "var(--chart-axis)", fontSize: 14 }} />
            )}
            <XAxis dataKey="date" tickFormatter={(d: string) => String(Number(d.slice(8)))} tick={{ fill: "var(--chart-axis)", fontSize: 14 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} interval={0} />
            <YAxis
              domain={[0, yMax]}
              ticks={Array.from({ length: yMax / 500 + 1 }, (_, i) => i * 500)}
              tickFormatter={(v: number) => units(v)}
              tick={{ fill: "var(--chart-axis)", fontSize: 14 }}
              tickLine={false}
              axisLine={false}
              width={52}
            />
            <Tooltip cursor={{ fill: "var(--muted)", fillOpacity: 0.6 }} content={<DayTip />} />
            {KEYS.map((k) => (
              <Bar
                key={k}
                dataKey={k}
                stackId="d"
                fill={FILL[k]}
                stroke="var(--card)"
                strokeWidth={1}
                maxBarSize={24}
                isAnimationActive="auto"
                animationDuration={600}
                cursor="pointer"
                onClick={(d: { payload?: DayRow }) => d.payload && open({ day: d.payload.date })}
              />
            ))}
            {firstFuture && (
              <ReferenceLine
                x={firstFuture}
                position="start"
                stroke="var(--now)"
                strokeWidth={4}
                label={{ value: `Today, ${day(asOf)}`, position: "top", fill: "var(--foreground)", fontSize: 14, fontWeight: 600 }}
              />
            )}
            {/* Floor tape alone is 1.6:1 on white; a graphite core keeps the line visible (WCAG 1.4.11). */}
            {firstFuture && <ReferenceLine x={firstFuture} position="start" stroke="var(--foreground)" strokeWidth={1.5} />}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <DayTable days={days} total={total} />
    </section>
  );
}

function DayTip({ active, payload }: { active?: boolean; payload?: { payload: DayRow }[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="min-w-56 rounded-md border border-border bg-card px-4 py-3 text-base shadow-md">
      <p className="font-semibold">{dayWithWeekday(d.date)}</p>
      <p className="text-sm text-muted-foreground">
        {units(d.planned)} planned on {d.orders} {d.orders === 1 ? "order" : "orders"}
      </p>
      <dl className="mt-2 space-y-1">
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
      <p className="mt-2 text-sm text-muted-foreground">Click to see the orders</p>
    </div>
  );
}

/** The chart's numbers as a table (also what the "totals add up" test reads). */
function DayTable({ days, total }: { days: DayRow[]; total: Split & { onTime: number } }) {
  const { open } = useDrill();
  return (
    <details className="group mt-4">
      <summary className="cursor-pointer select-none text-base text-info underline-offset-4 hover:underline">Show the numbers by day</summary>
      <div className="mt-3 overflow-x-auto rounded-[8px] border border-border bg-card">
        <table className="w-full text-base" data-testid="day-table">
          <thead className="border-b border-border text-left text-muted-foreground">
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
              <tr key={d.date} data-testid="day-row" className="border-b border-border/60 last:border-0 hover:bg-muted/50">
                <td className="px-4 py-2">
                  <button type="button" onClick={() => open({ day: d.date })} className="text-left font-medium underline-offset-4 hover:underline">
                    {dayWithWeekday(d.date)}
                  </button>
                </td>
                <td className="px-4 py-2 text-right" data-col="planned">{units(d.planned)}</td>
                {KEYS.map((k) => (
                  <td key={k} className="px-4 py-2 text-right" data-col={k}>
                    {units(d[k])}
                  </td>
                ))}
                <td className="px-4 py-2 text-right font-semibold" data-col="onTime">{units(d.onTime)}</td>
                <td className="px-2 text-muted-foreground">
                  <ChevronRight aria-hidden className="size-4" />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="tabular border-t-2 border-border font-semibold">
            <tr data-testid="day-total">
              <td className="px-4 py-2">Month</td>
              <td className="px-4 py-2 text-right" data-col="planned">{units(total.planned)}</td>
              {KEYS.map((k) => (
                <td key={k} className="px-4 py-2 text-right" data-col={k}>
                  {units(total[k])}
                </td>
              ))}
              <td className="px-4 py-2 text-right" data-col="onTime">{units(total.onTime)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </details>
  );
}
