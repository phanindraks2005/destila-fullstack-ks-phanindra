"use client";

import { motion, useReducedMotion } from "framer-motion";
import { CountUp } from "@/components/app/count-up";
import { pct, pctRound } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

const START = -120; // degrees clockwise from 12 o'clock
const SWEEP = 240;
const C = 100;
const R = 80;

// Rounded, so the server and the browser print the same coordinates (no hydration mismatch).
const round = (v: number) => Math.round(v * 100) / 100;
const point = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return [round(C + r * Math.sin(a)), round(C - r * Math.cos(a))] as const;
};
/** An arc from share a to share b of the dial (0..1). */
function arc(r: number, a: number, b: number): string {
  const d0 = START + SWEEP * Math.max(0, Math.min(1, a));
  const d1 = START + SWEEP * Math.max(0, Math.min(1, b));
  const [x0, y0] = point(r, d0);
  const [x1, y1] = point(r, d1);
  return `M ${x0} ${y0} A ${r} ${r} 0 ${d1 - d0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * The score as a dial (UI v2, dataviz): the arc fills to the score, split into built on time
 * (green) and expected on time (blue), which add up to it; the likely range is a thin band just
 * inside the arc, under the part of the dial it spans. The numeral sits in the middle. Screen readers get one
 * sentence; the same numbers are on the page as text.
 */
export function ScoreGauge({
  value,
  built,
  low,
  high,
  size = "lg",
  muted = false,
  caption,
  testId,
}: {
  value: number;
  /** Share already built on time (part of `value`). Without it the arc is one colour. */
  built?: number;
  low?: number;
  high?: number;
  size?: "lg" | "md" | "sm";
  /** A "before" dial: grey arc, no glow. */
  muted?: boolean;
  caption?: string;
  testId?: string;
}) {
  const reduce = useReducedMotion();
  const b = built !== undefined ? Math.min(built, value) : 0;
  const gap = b > 0.004 && value - b > 0.004 ? 0.006 : 0;
  const band = low !== undefined && high !== undefined && high > low;
  const t = (delay: number, duration = 0.9) => (reduce ? { duration: 0 } : { duration, delay, ease: EASE });
  const width = size === "lg" ? "w-[300px]" : size === "md" ? "w-[240px]" : "w-[180px]";
  const label =
    `Score ${pct(value)}` +
    (built !== undefined ? `: built on time ${pct(b)}, expected on time ${pct(value - b)}` : "") +
    (band ? `; likely between ${pctRound(low!)} and ${pctRound(high!)}` : "") +
    ".";

  return (
    <div role="img" aria-label={label} className={cn("relative shrink-0", width)} data-testid={testId}>
      <svg viewBox="0 0 200 172" className="block h-auto w-full overflow-visible" aria-hidden>
        {/* track */}
        <path d={arc(R, 0, 1)} fill="none" stroke="var(--muted)" strokeWidth={14} strokeLinecap="round" />
        {/* ticks at 0, 25, 50, 75, 100% */}
        {[0, 0.25, 0.5, 0.75, 1].map((s) => {
          const d = START + SWEEP * s;
          const [x0, y0] = point(R + 11, d);
          const [x1, y1] = point(R + 15, d);
          return <line key={s} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--chart-axis)" strokeWidth={1.5} strokeLinecap="round" />;
        })}
        {muted ? (
          <motion.path d={arc(R, 0, value)} fill="none" stroke="var(--chart-axis)" strokeWidth={14} strokeLinecap="butt" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={t(0.1)} />
        ) : (
          <>
            {b > 0 && (
              <motion.path d={arc(R, 0, b - gap / 2)} fill="none" stroke="var(--seg-built)" strokeWidth={14} strokeLinecap="butt" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={t(0.1, 0.5)} />
            )}
            {value - b > 0 && (
              <motion.path
                d={arc(R, b + gap / 2, value)}
                fill="none"
                stroke="var(--seg-expected)"
                strokeWidth={14}
                strokeLinecap="butt"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={t(b > 0 ? 0.55 : 0.1, 0.6)}
              />
            )}
          </>
        )}
        {band && (
          <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(1, 0.4)}>
            {/* The likely range: a short band just inside the arc, under the part of the dial it spans. */}
            <path d={arc(R - 15, low!, high!)} fill="none" stroke="var(--foreground)" strokeOpacity={0.8} strokeWidth={5} strokeLinecap="round" />
          </motion.g>
        )}
      </svg>
      <div className="absolute inset-x-0 top-[33%] flex flex-col items-center text-center">
        <span
          className={cn(
            "tabular font-display font-semibold leading-none tracking-tight",
            size === "lg" ? "text-[4rem]" : size === "md" ? "text-[3rem]" : "text-[2.25rem]",
            muted ? "text-muted-foreground" : "glow-score",
          )}
          data-testid={testId ? `${testId}-value` : undefined}
        >
          <CountUp value={value} as="pct" duration={1.1} />
        </span>
        {(caption || band) && (
          <span className={cn("mt-1 text-muted-foreground", size === "sm" ? "text-sm" : "text-base")}>
            {caption ?? `likely ${pctRound(low!)}–${pctRound(high!)}`}
          </span>
        )}
      </div>
    </div>
  );
}
