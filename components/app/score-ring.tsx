"use client";

import { motion, useReducedMotion } from "framer-motion";
import { CountUp } from "@/components/app/count-up";
import { pct } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

const C = 60;
const R = 50;
const round = (v: number) => Math.round(v * 100) / 100;

/** An arc from 12 o'clock, clockwise, over `share` of the circle (0..1). */
function arc(share: number): string {
  const s = Math.max(0, Math.min(0.9999, share));
  const a = 2 * Math.PI * s;
  const x = round(C + R * Math.sin(a));
  const y = round(C - R * Math.cos(a));
  return `M ${C} ${C - R} A ${R} ${R} 0 ${s > 0.5 ? 1 : 0} 1 ${x} ${y}`;
}

/**
 * A score as a small readiness ring (UI v3 part 2, D-076): the Overview's ring language on
 * the What-if screen, in place of the v2 dials. "Before" is drawn in the caption grey, "after"
 * in the expected-on-time colour; the number and its caption sit in the middle as text, so
 * the ring is never the only way to read the score.
 */
export function ScoreRing({ value, tone = "after", caption, testId }: { value: number; tone?: "before" | "after"; caption: string; testId?: string }) {
  const reduce = useReducedMotion();
  return (
    <figure role="img" aria-label={`${caption}: ${pct(value)}.`} className="relative w-[168px] shrink-0" data-testid={testId}>
      <svg viewBox="0 0 120 120" className="block h-auto w-full" aria-hidden>
        <circle cx={C} cy={C} r={R} fill="none" stroke="var(--nav-active)" strokeWidth={10} />
        {value > 0.0005 && (
          <motion.path
            d={arc(value)}
            fill="none"
            stroke={tone === "before" ? "var(--chart-axis)" : "var(--seg-expected)"}
            strokeWidth={10}
            strokeLinecap="butt"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={reduce ? { duration: 0 } : { duration: 0.8, delay: tone === "before" ? 0.05 : 0.25, ease: [0.16, 1, 0.3, 1] }}
          />
        )}
      </svg>
      <figcaption className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={cn("num-hero tabular text-[40px]", tone === "before" && "text-muted-foreground")} data-testid={testId ? `${testId}-value` : undefined}>
          <CountUp value={value} as="pct" duration={1} />
        </span>
        <span className="mono-label-sm mt-1 text-faint">{caption}</span>
      </figcaption>
    </figure>
  );
}
