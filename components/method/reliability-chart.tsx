"use client";

import { CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import type { ReliabilityRow } from "@/lib/engine/backtest";
import { pctRound } from "@/lib/ui/format";

const SERIES = [
  { color: "var(--seg-expected)", shape: "circle" as const },
  { color: "var(--foreground)", shape: "square" as const },
];

/**
 * Predicted chance of being on time (per group of plan lines) against what really happened.
 * On the diagonal = the chances the score gives are honest.
 */
export function ReliabilityChart({ series }: { series: { label: string; rows: ReliabilityRow[] }[] }) {
  return (
    <div className="h-[380px] w-full" role="img" aria-label={`Predicted against actual on-time share. ${series.map((s) => `${s.label}: ${s.rows.filter((r) => r.lines).map((r) => `predicted ${pctRound(r.predicted)}, actual ${pctRound(r.actual)}`).join("; ")}`).join(". ")}.`}>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart accessibilityLayer={false} margin={{ top: 12, right: 24, bottom: 28, left: 8 }}>
          <CartesianGrid stroke="var(--border)" />
          <XAxis
            type="number"
            dataKey="predicted"
            domain={[0, 1]}
            ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]}
            tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
            tick={{ fill: "var(--chart-axis)", fontSize: 12, fontFamily: "var(--font-mono)" }}
            label={{ value: "What the score said (chance of being on time)", position: "bottom", offset: 8, fill: "var(--chart-axis)", fontSize: 14 }}
          />
          <YAxis
            type="number"
            dataKey="actual"
            domain={[0, 1]}
            ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]}
            tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
            tick={{ fill: "var(--chart-axis)", fontSize: 12, fontFamily: "var(--font-mono)" }}
            width={48}
          />
          <ZAxis type="number" dataKey="lines" range={[60, 420]} />
          <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="var(--chart-axis)" strokeDasharray="6 4" strokeWidth={1.5} label={{ value: "Perfect", position: "insideTopLeft", fill: "var(--chart-axis)", fontSize: 14 }} />
          <Tooltip
            cursor={false}
            content={({ active, payload }) => {
              const d = active && (payload?.[0]?.payload as (ReliabilityRow & { series: string }) | undefined);
              if (!d) return null;
              return (
                <div className="rounded-[8px] border border-input bg-popover px-3 py-2 text-sm text-popover-foreground">
                  <p className="font-semibold">
                    {d.series}: plan lines the score gave {d.bucket}
                  </p>
                  <p className="text-muted-foreground">
                    Said {pctRound(d.predicted)}, really {pctRound(d.actual)} ({d.lines} lines)
                  </p>
                </div>
              );
            }}
          />
          <Legend verticalAlign="top" align="right" iconSize={12} wrapperStyle={{ fontSize: 14, paddingBottom: 8, color: "var(--foreground)" }} />
          {series.map((s, i) => (
            <Scatter
              key={s.label}
              name={s.label}
              data={s.rows.filter((r) => r.lines > 0).map((r) => ({ ...r, series: s.label }))}
              fill={SERIES[i % 2].color}
              shape={SERIES[i % 2].shape}
              stroke="var(--background)"
              strokeWidth={2}
            />
          ))}
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
