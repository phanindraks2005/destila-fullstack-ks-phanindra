"use client";

import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PoDetail } from "@/lib/engine";
import { pctRound, units } from "@/lib/ui/format";

const BUCKETS = [
  { label: "Early", test: (d: number) => d < 0 },
  { label: "On the day", test: (d: number) => d === 0 },
  { label: "1-7 days", test: (d: number) => d >= 1 && d <= 7 },
  { label: "8-14", test: (d: number) => d >= 8 && d <= 14 },
  { label: "15-21", test: (d: number) => d >= 15 && d <= 21 },
  { label: "22-28", test: (d: number) => d >= 22 && d <= 28 },
  { label: "29+ days", test: (d: number) => d >= 29 },
];

/**
 * How late this supplier's past deliveries were against their promised date. The bucket
 * holding the supplier's usual lateness (the number the score uses) is drawn darker.
 */
export function SupplierChart({ s, vendorName }: { s: PoDetail["supplier"]; vendorName: string }) {
  const n = s.history.reduce((a, h) => a + h.lines, 0);
  if (!n)
    return <p className="text-base text-muted-foreground">{vendorName} has no deliveries before this date, so the score uses the record of all suppliers of the same kind (domestic or import).</p>;
  const data = BUCKETS.map((b) => ({ label: b.label, lines: s.history.filter((h) => b.test(h.daysLate)).reduce((a, h) => a + h.lines, 0), usual: b.test(Math.max(-1, s.medianDelay)) }));
  return (
    <figure>
      <div className="h-[180px] w-full" role="img" aria-label={`${vendorName}: ${data.map((d) => `${d.label} ${d.lines}`).join(", ")} past deliveries.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={data} margin={{ top: 22, right: 4, bottom: 0, left: 4 }}>
            <XAxis dataKey="label" tick={{ fill: "var(--chart-axis)", fontSize: 14 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} interval={0} />
            <YAxis hide />
            <Tooltip cursor={{ fill: "var(--muted)" }} formatter={(v) => [`${v} deliveries`, ""]} separator="" contentStyle={{ fontSize: 14, borderRadius: 8, background: "var(--popover)", border: "1px solid var(--border)", color: "var(--popover-foreground)" }} labelStyle={{ color: "var(--popover-foreground)" }} itemStyle={{ color: "var(--popover-foreground)" }} />
            <Bar dataKey="lines" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive="auto" animationDuration={500}>
              {data.map((d) => (
                <Cell key={d.label} fill={d.usual ? "var(--seg-risk)" : "color-mix(in oklab, var(--seg-risk) 30%, var(--hatch-mix))"} stroke="var(--seg-risk)" strokeWidth={1.5} />
              ))}
              <LabelList dataKey="lines" position="top" style={{ fill: "var(--foreground)", fontSize: 14 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-2 text-base text-muted-foreground">
        {units(n)} past {n === 1 ? "delivery" : "deliveries"} from {vendorName}, by how late the first delivery was against its promise.{" "}
        {s.onTimeShare !== null && `${pctRound(s.onTimeShare)} arrived by the promised day.`} The darker bar is where it usually lands.
      </figcaption>
    </figure>
  );
}
