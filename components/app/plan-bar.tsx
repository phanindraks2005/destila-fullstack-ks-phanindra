"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SEGMENTS, type SegmentKey } from "@/lib/ui/copy";
import { pctRound, units } from "@/lib/ui/format";
import type { Split } from "@/lib/ui/overview";
import { cn } from "@/lib/utils";

// Solid fills (v3, D-071): the legend's words and numbers carry the meaning, so colour is
// never the only signal and the bar needs no hatching.
const FILL: Record<SegmentKey, string> = {
  built: "bg-seg-built",
  expected: "bg-seg-expected",
  atRisk: "bg-seg-risk",
  lost: "bg-seg-lost",
};
const ORDER: SegmentKey[] = ["built", "expected", "atRisk", "lost"];

/**
 * The plan as one thin bar whose four parts add up to every planned unit, with a legend
 * that names each part and gives its units.
 */
export function PlanBar({ split, size = "lg", showLegend = true, className }: { split: Split; size?: "lg" | "sm"; showLegend?: boolean; className?: string }) {
  const reduce = useReducedMotion();
  const total = split.planned || 1;
  const parts = ORDER.map((k) => ({ k, v: split[k] })).filter((p) => p.v > 0.5);
  const label = `${units(split.planned)} planned units: ${ORDER.map((k) => `${SEGMENTS[k].label.toLowerCase()} ${units(split[k])}`).join(", ")}.`;

  return (
    <div className={className}>
      <div role="img" aria-label={label} className={cn("flex w-full gap-[3px]", size === "lg" ? "h-3" : "h-2")}>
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
                    transition={reduce ? { duration: 0 } : { duration: 0.6, delay: 0.1 + i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                    style={{ width: `${share * 100}%`, transformOrigin: "left" }}
                    className={cn("h-full min-w-[3px] rounded-[2px]", FILL[p.k])}
                  />
                }
              />
              <TooltipContent className="text-sm">
                <span className="font-semibold">{SEGMENTS[p.k].label}</span>: {units(p.v)} units ({pctRound(share)}). {SEGMENTS[p.k].help}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
      {showLegend && (
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="What the bar shows">
          {ORDER.map((k) => (
            <li key={k} className="flex items-center gap-2">
              <SegmentSwatch k={k} />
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
  return <span aria-hidden className={cn("inline-block size-2.5 rounded-[2px]", FILL[k])} />;
}
