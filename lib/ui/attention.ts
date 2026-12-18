/**
 * "Needs attention" (UI v3, D-068): up to four things under the top bar that someone must act
 * on, each a link to the page that fixes it. Pure: the server gathers the inputs, this decides.
 *
 * Rules, in this order (only items that exist are shown; no items = no strip):
 *   1. urgent  "Do first" steps (the plan's first five) due today or late -> Action plan
 *   2. urgent  POs for this month's orders not approved for 50+ days    -> that PO (oldest first)
 *   3. watch   Critical problems in the company's problems inbox        -> Problems inbox, critical only
 *              (only when the as-of date is the data's today: the inbox is today's export)
 *   4. watch   Cancelled orders still in this month's plan               -> Data quality
 * Urgent = it costs units on time if nobody acts today; watch = it needs a look this week.
 */
import type { ChasePlan } from "@/lib/engine/types";
import { urgencyOf } from "./copy";
import { units as fmtUnits } from "./format";

/**
 * A PO waiting this long for approval is flagged: 99 in 100 POs approved before 15 Dec waited
 * 50 days or less (median under a day, 90% within 12 days; D-068). In December four POs are
 * past it (68-76 days); the next oldest has waited 41.
 */
export const UNAPPROVED_PO_DAYS = 50;

export type AttentionLevel = "urgent" | "watch";
export type AttentionKind = "actions" | "unapproved-po" | "critical" | "cancelled";

export interface AttentionItem {
  kind: AttentionKind;
  level: AttentionLevel;
  /** First line, bold part ("3 actions") and the rest ("due today or late"). */
  bold: string;
  text: string;
  /** Second line: where it goes or what it is. */
  detail: string;
  /** Where the link goes, as a route and its own parameters (month and asOf are added by the page). */
  to: { path: string; params?: Record<string, string | string[]> };
}

export interface AttentionInput {
  asOf: string;
  /** The as-of date is the data's latest day (the inbox export is from that day). */
  isToday: boolean;
  plan: Pick<ChasePlan, "steps"> | null;
  /** Unapproved POs for this month's scored orders, with their age in days on the as-of date. */
  unapprovedPos: { poId: string; soId: string; ageDays: number }[];
  /** Critical problems in the inbox (each problem row counted once). */
  criticalProblems: number;
  /** Orders cancelled but still in this month's plan, with their planned units. */
  cancelled: { soId: string; units: number }[];
}

const s = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

export function needsAttention(i: AttentionInput, max = 4): AttentionItem[] {
  const out: AttentionItem[] = [];

  // The first five steps: the ones the Overview lists under "Do first", so the strip and the list agree.
  const due = (i.plan?.steps ?? []).slice(0, 5).filter((x) => {
    const u = urgencyOf(x, i.asOf);
    return u === "late" || u === "today";
  });
  if (due.length)
    out.push({
      kind: "actions",
      level: "urgent",
      bold: `${due.length} ${s(due.length, "action")}`,
      text: "due today or late",
      detail: "Action plan",
      to: { path: "/actions" },
    });

  const old = i.unapprovedPos.filter((p) => p.ageDays >= UNAPPROVED_PO_DAYS).sort((a, b) => b.ageDays - a.ageDays || a.poId.localeCompare(b.poId));
  if (old.length) {
    out.push({
      kind: "unapproved-po",
      level: "urgent",
      bold: old.length === 1 ? old[0].poId : `${old.length} POs`,
      text: "not approved",
      detail:
        old.length === 1
          ? `${old[0].ageDays} days waiting`
          : old.length === 2
            ? `${old.map((p) => p.poId).join(", ")} · ${UNAPPROVED_PO_DAYS}+ days`
            : `oldest ${old[0].poId} · ${old[0].ageDays} days`,
      to: { path: "/", params: { po: old[0].poId, order: old[0].soId } },
    });
  }

  if (i.isToday && i.criticalProblems > 0)
    out.push({
      kind: "critical",
      level: "watch",
      bold: `${fmtUnits(i.criticalProblems)} critical`,
      text: s(i.criticalProblems, "problem"),
      detail: "Problems inbox",
      to: { path: "/inbox", params: { severity: "Critical" } },
    });

  if (i.cancelled.length) {
    const u = i.cancelled.reduce((a, c) => a + c.units, 0);
    out.push({
      kind: "cancelled",
      level: "watch",
      bold: i.cancelled.length === 1 ? i.cancelled[0].soId : `${i.cancelled.length} cancelled orders`,
      text: "still in the plan",
      detail: i.cancelled.length === 1 ? `cancelled · ${fmtUnits(u)} units` : `${fmtUnits(u)} units, not scored`,
      to: { path: "/data-quality", params: { type: "plan_on_cancelled_so" } },
    });
  }

  return out.slice(0, max);
}
