/**
 * "Copy today's brief" (UI v3, D-070): three plain-text lines a plant head pastes into a chat or
 * an email before the morning call. No markdown, no emoji, numbers as on screen.
 *
 *   December plan as of Tue 15 Dec 2026: 24.6% on time, likely 23 to 27% (6,150 of 24,950 units).
 *   Do first: 1. Chase Sunrise Glass Works to ship PO-4827 (Rohan Mehta, +682 units); 2. …; 3. ….
 *   The top 5 lift it to 30.9%.
 */
import type { ChasePlanStep } from "@/lib/engine/types";
import { shortActionText } from "./copy";
import { dayWithWeekday, monthName, pct, pctRound, signedUnits, units } from "./format";

export interface BriefInput {
  asOf: string;
  month: string;
  planStatus: "final" | "draft";
  score: number;
  scoreLow: number;
  scoreHigh: number;
  onTimeUnits: number;
  plannedUnits: number;
  steps: Pick<ChasePlanStep, "kind" | "title" | "vendorName" | "poId" | "partName" | "target" | "ownerName" | "gainUnits" | "cumulativeScore">[];
}

const RANGE_PREFIX = /%$/;

export function briefText(b: BriefInput): string {
  const plan = `${monthName(b.month)} ${b.planStatus === "draft" ? "draft plan" : "plan"}`;
  const low = pctRound(b.scoreLow).replace(RANGE_PREFIX, "");
  const line1 = `${plan} as of ${dayWithWeekday(b.asOf)} ${b.asOf.slice(0, 4)}: ${pct(b.score)} on time, likely ${low} to ${pctRound(b.scoreHigh)} (${units(b.onTimeUnits)} of ${units(b.plannedUnits)} units).`;
  const top3 = b.steps.slice(0, 3);
  const line2 = top3.length
    ? `Do first: ${top3.map((s, i) => `${i + 1}. ${shortActionText(s)} (${s.ownerName}, ${signedUnits(s.gainUnits)} units)`).join("; ")}.`
    : "Do first: nothing left this month would add a unit on time.";
  const n = Math.min(5, b.steps.length);
  const line3 = n ? `${n === 1 ? "The top step lifts" : `The top ${n} lift`} it to ${pct(b.steps[n - 1].cumulativeScore)}.` : `It stays at ${pct(b.score)}.`;
  return [line1, line2, line3].join("\n");
}
