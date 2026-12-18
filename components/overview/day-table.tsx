"use client";

import { ChevronRight } from "lucide-react";
import { useDrill } from "@/components/drill/use-drill";
import { SEGMENTS, type SegmentKey } from "@/lib/ui/copy";
import { dayWithWeekday, units } from "@/lib/ui/format";
import type { DayRow, Split } from "@/lib/ui/overview";

const KEYS: SegmentKey[] = ["built", "expected", "atRisk", "lost"];

/** Every build day's numbers as a table, under the fold (also what the "totals add up" test reads). */
export function DayTable({ days, total }: { days: DayRow[]; total: Split & { onTime: number } }) {
  const { open } = useDrill();
  return (
    <details className="group">
      <summary className="flex cursor-pointer select-none items-center gap-1.5 text-base font-semibold text-foreground underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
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
