"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SEGMENTS, type SegmentKey } from "@/lib/ui/copy";
import { pctRound, units } from "@/lib/ui/format";
import type { Split } from "@/lib/ui/overview";
import { cn } from "@/lib/utils";

const FILL: Record<SegmentKey, string> = {
  built: "bg-seg-built text-on-mark",
  expected: "bg-seg-expected text-on-mark",
  atRisk: "hatch-risk text-foreground",
  lost: "hatch-lost text-on-mark",
};
const SWATCH: Record<SegmentKey, string> = {
  built: "bg-seg-built",
  expected: "bg-seg-expected",
  atRisk: "hatch-risk",
  lost: "hatch-lost",
};
const ORDER: SegmentKey[] = ["built", "expected", "atRisk", "lost"];

/**
 * The month's plan as one bar whose four parts add up to every planned unit.
 * Parts print their share inside when there is room; the legend gives units.
 */
export function PlanBar({ split, size = "lg", showLegend = true, className }: { split: Split; size?: "lg" | "sm"; showLegend?: boolean; className?: string }) {
  const reduce = useReducedMotion();
  const total = split.planned || 1;
  const parts = ORDER.map((k) => ({ k, v: split[k] })).filter((p) => p.v > 0.5);
  const label = `${units(split.planned)} planned units: ${ORDER.map((k) => `${SEGMENTS[k].label.toLowerCase()} ${units(split[k])}`).join(", ")}.`;

  return (
    <div className={className}>
      <div role="img" aria-label={label} className={cn("flex w-full gap-[2px]", size === "lg" ? "h-7" : "h-3")}>
        {parts.map((p, i) => {
          const share = p.v / total;
          return (
            <Tooltip key={p.k}>
              <TooltipTrigger
                render={
                  <motion.div
                    // Same start on server and client (no hydration gap); reduced motion just makes it instant.
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={reduce ? { duration: 0 } : { duration: 0.7, delay: 0.15 + i * 0.12, ease: [0.16, 1, 0.3, 1] }}
                    style={{ width: `${share * 100}%`, transformOrigin: "left" }}
                    className={cn("flex h-full min-w-[3px] items-center overflow-hidden rounded-[4px] px-2 text-sm font-semibold", FILL[p.k])}
                  />
                }
              >
                {size === "lg" && share >= 0.07 ? (
                  <span className={cn("tabular rounded-[3px] px-1", (p.k === "atRisk" || p.k === "lost") && "bg-card text-foreground")}>{pctRound(share)}</span>
                ) : null}
              </TooltipTrigger>
              <TooltipContent className="text-sm">
                <span className="font-semibold">{SEGMENTS[p.k].label}</span>: {units(p.v)} units ({pctRound(share)}). {SEGMENTS[p.k].help}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
      {showLegend && (
        <ul className="mt-3 flex flex-wrap gap-x-7 gap-y-2 text-base" aria-label="What the bar shows">
          {ORDER.map((k) => (
            <li key={k} className="flex items-center gap-2">
              <span aria-hidden className={cn("inline-block size-3.5 rounded-[3px]", SWATCH[k])} />
              <span className="text-muted-foreground">{SEGMENTS[k].label}</span>
              <span className="tabular font-semibold">{units(split[k])}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SegmentSwatch({ k }: { k: SegmentKey }) {
  return <span aria-hidden className={cn("inline-block size-3.5 rounded-[3px]", SWATCH[k])} />;
}
