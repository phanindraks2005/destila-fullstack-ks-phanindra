/**
 * The words the screens use, in one place (written with the design:ux-copy skill).
 * One term per idea, everywhere. Engine words on the left never reach the screen.
 *
 *   engine                       screen
 *   P10-P90 / range              likely range ("likely between 23% and 27%")
 *   expected units               expected on time
 *   binding part                 the part holding it back
 *   past due (not built)         already lost
 *   not built, day not passed    still to build (= expected on time + at risk)
 *   chase_supplier               Chase <supplier>
 *   approve_bom / BOM            approve the parts list (design)
 *   clear_qc                     clear quality check
 *   raise_po (protect)           already assumed in the score
 *   on-time rate / build lag     the factory's own pace
 */
import type { ChaseAction, ChaseActionKind } from "@/lib/engine/types";

export const SEGMENTS = {
  built: { label: "Built on time", help: "Already built, on or before its planned day." },
  expected: { label: "Expected on time", help: "Not built yet, but the parts should be there in time." },
  atRisk: { label: "At risk", help: "Not built yet, and parts are not expected in time." },
  lost: { label: "Already lost", help: "Its day passed before it was built. Some are built late, but they no longer count as on time." },
} as const;

export type SegmentKey = keyof typeof SEGMENTS;

/** Verb-first action text a buyer would say out loud. */
export function actionText(a: ChaseAction): string {
  const part = a.partName ? a.partName.toLowerCase() : "";
  switch (a.kind) {
    case "chase_supplier":
      return `Chase ${a.vendorName} to ship ${a.poId} now (${part})`;
    case "approve_po":
      return `Approve ${a.poId} to ${a.vendorName} (${part})`;
    case "clear_qc":
      return `Clear the quality check on ${part} (${a.target})`;
    case "approve_bom":
      return a.title.replace(/^Approve the BOM for /, "Approve the parts list for ");
    case "raise_po":
      return a.title.replace(/^Raise a PO for /, "Raise a PO for ").replace(/^Order the missing /, "Order the missing ");
  }
}

/**
 * The short form for lists that already show the owner and the gain (UI v3 "Do first", the brief):
 * the verb, who and which PO, without the part in brackets.
 */
export function shortActionText(a: Pick<ChaseAction, "kind" | "title" | "vendorName" | "poId" | "partName" | "target">): string {
  const part = a.partName ? a.partName.toLowerCase() : "";
  switch (a.kind) {
    case "chase_supplier":
      return `Chase ${a.vendorName} to ship ${a.poId}`;
    case "approve_po":
      return `Approve ${a.poId} to ${a.vendorName}`;
    case "clear_qc":
      return `Clear the quality check on ${part}`;
    case "approve_bom":
      return a.title.replace(/^Approve the BOM for /, "Approve the parts list for ");
    case "raise_po":
      return a.title;
  }
}

export const KIND_LABEL: Record<ChaseActionKind, string> = {
  chase_supplier: "Chase supplier",
  approve_po: "Approve PO",
  clear_qc: "Clear quality check",
  approve_bom: "Approve parts list",
  raise_po: "Raise PO",
};

export type Urgency = "late" | "today" | "week" | "later";

export const URGENCY_LABEL: Record<Urgency, string> = {
  late: "Late",
  today: "Today",
  week: "This week",
  later: "Later",
};

/** The urgency word in a sentence ("Rohan Mehta · today"). */
export const URGENCY_WORD: Record<Urgency, string> = {
  late: "late",
  today: "today",
  week: "this week",
  later: "later",
};

export function urgencyOf(a: Pick<ChaseAction, "actBy" | "actLate">, asOf: string): Urgency {
  if (a.actLate) return "late";
  if (a.actBy <= asOf) return "today";
  const days = (Date.parse(a.actBy) - Date.parse(asOf)) / 86_400_000;
  return days <= 6 ? "week" : "later";
}

/** Error messages: what happened + what to do. */
export const ERRORS = {
  dbDown: "The planning data could not be reached. Start the database (docker compose up) and reload the page.",
  noPlan: (month: string) => `There is no production plan for ${month} in the data. Pick another month above.`,
  generic: "Something went wrong while working out the score. Reload the page; if it happens again, check the server log.",
} as const;

/**
 * A name in the middle of a sentence: "Toughened glass" -> "toughened glass", but an acronym
 * keeps its case ("BLDC motor 1350", "PCB assembly").
 */
export const lowerFirst = (s: string) => (/^[A-Z][A-Z0-9]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
