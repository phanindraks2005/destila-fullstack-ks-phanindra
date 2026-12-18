"use client";

import { Area, AreaChart, CartesianGrid, LabelList, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ChasePlan } from "@/lib/engine/types";
import { actionText } from "@/lib/ui/copy";
import { pct } from "@/lib/ui/format";

/**
 * The score climbing step by step (UI v2, dataviz): a step area with a soft gradient under
 * the line, the score printed at each step, and the step the headline talks about marked
 * in floor-tape yellow. `compact` is the overview's mini version (fewer labels, no axes).
 */
export function Staircase({ plan, highlight, hover = null, onHover, height = 300, compact = false, upTo }: { plan: ChasePlan; highlight: number; hover?: number | null; onHover?: (n: number | null) => void; height?: number; compact?: boolean; upTo?: number }) {
  const steps = plan.steps.slice(0, upTo ?? plan.steps.length);
  const data = [{ n: 0, label: "Today", score: plan.start.score }, ...steps.map((s, i) => ({ n: i + 1, label: String(i + 1), score: s.cumulativeScore }))];
  const last = data[data.length - 1];
  const lo = Math.floor(plan.start.score * 100 - 1);
  const hi = Math.ceil(last.score * 100 + (compact ? 1.5 : 1.2));
  const k = Math.min(highlight, steps.length);
  const showLabel = (n: number) => !compact || n === 0 || n === k || n === data.length - 1;
  const id = compact ? "stair-mini" : "stair";

  return (
    <div style={{ height }} className="w-full" role="img" aria-label={`Score after each step: ${data.map((d) => `${d.label} ${pct(d.score)}`).join(", ")}.`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart accessibilityLayer={false} data={data} margin={{ top: compact ? 30 : 34, right: compact ? 84 : 72, bottom: compact ? 4 : 8, left: compact ? 40 : 16 }} onMouseLeave={() => onHover?.(null)}>
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--seg-expected)" stopOpacity={0.32} />
              <stop offset="100%" stopColor="var(--seg-expected)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          {!compact && <CartesianGrid vertical={false} stroke="var(--chart-grid)" />}
          <XAxis dataKey="label" hide={compact} tick={{ fill: "var(--chart-axis)", fontSize: 14 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
          <YAxis
            hide={compact}
            domain={[lo / 100, hi / 100]}
            ticks={Array.from({ length: hi - lo + 1 }, (_, i) => (lo + i) / 100).filter((_, i, a) => a.length <= 8 || i % 2 === 0)}
            tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
            tick={{ fill: "var(--chart-axis)", fontSize: 14 }}
            tickLine={false}
            axisLine={false}
            width={48}
          />
          <Tooltip
            cursor={{ stroke: "var(--hairline-strong)" }}
            content={({ active, payload }) => {
              const d = active && (payload?.[0]?.payload as (typeof data)[number] | undefined);
              if (!d) return null;
              const s = steps[d.n - 1];
              return (
                <div className="float max-w-xs rounded-[8px] border border-border bg-popover px-4 py-3 text-base text-popover-foreground">
                  <p className="font-semibold">{d.n ? `After step ${d.n}: ${pct(d.score)}` : `Today: ${pct(d.score)}`}</p>
                  {s && <p className="mt-1 text-sm text-muted-foreground">{actionText(s)}</p>}
                </div>
              );
            }}
          />
          <Area
            type="stepAfter"
            dataKey="score"
            stroke="var(--seg-expected)"
            strokeWidth={2.5}
            fill={`url(#${id}-fill)`}
            dot={{ r: compact ? 3.5 : 5, fill: "var(--seg-expected)", stroke: "var(--card)", strokeWidth: 2 }}
            activeDot={{ r: 7 }}
            isAnimationActive="auto"
            animationDuration={900}
          >
            <LabelList
              dataKey="score"
              position="top"
              offset={12}
              content={(p) => {
                const { x, y, value, index } = p as { x?: number; y?: number; value?: number; index?: number };
                if (x === undefined || y === undefined || value === undefined || index === undefined || !showLabel(index) || index === k) return null;
                return (
                  <text x={index === 0 ? x + 4 : x} y={y - 12} textAnchor={index === 0 ? "start" : "middle"} fill="var(--muted-foreground)" fontSize={14} className="tabular">
                    {pct(value)}
                  </text>
                );
              }}
            />
          </Area>
          {k > 0 && (
            <ReferenceDot
              x={String(k)}
              y={steps[k - 1].cumulativeScore}
              r={compact ? 7 : 9}
              fill="var(--now)"
              stroke="var(--background)"
              strokeWidth={2}
              label={{ value: `After ${k}: ${pct(steps[k - 1].cumulativeScore)}`, position: "top", fill: "var(--foreground)", fontSize: 15, fontWeight: 600, offset: 14 }}
            />
          )}
          {hover !== null && hover > 0 && hover <= steps.length && <ReferenceDot x={String(hover)} y={steps[hover - 1].cumulativeScore} r={10} fill="none" stroke="var(--foreground)" strokeWidth={2} />}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
