/**
 * "Why it's low" never shows a cause without an answer (Phase 5 review, D-044).
 * For each cause: the best step of the action plan that acts on it, or the PO the score
 * already assumes is raised, or a plain reason why no action can help (with dates).
 * Pure: takes the overview's causes and the action plan, returns words and links.
 */
import type { ChaseAction, ChasePlan } from "@/lib/engine/types";
import { actionText } from "./copy";
import { day, plural, signedUnits, units } from "./format";
import type { WhyRow } from "./overview";

export type CauseAnswer = (
  | { kind: "step"; step: number; text: string; gainUnits: number; singleGainUnits: number; owner: string }
  | { kind: "assumed"; text: string; lossIfNot: number; owner: string; readyBy: string; late: boolean }
  | { kind: "none"; text: string }
) & {
  /**
   * When the answer acts on other orders than the one the cause's detail describes (e.g. the
   * detail names PO-4800, the step chases PO-4827 for the same part): what about that one.
   */
  note?: string;
};

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** What fixing this cause means: the part (rmCode) or the product's design (fgCode). */
function causeTarget(w: WhyRow): { rmCode?: string; fgCode?: string } {
  if (w.key.startsWith("part:")) return { rmCode: w.key.slice(5) };
  if (w.key.startsWith("design:")) return { fgCode: w.key.slice(7) };
  return {};
}

const acts = (a: ChaseAction, t: { rmCode?: string; fgCode?: string }) =>
  t.rmCode ? a.rmCode === t.rmCode : t.fgCode ? a.kind === "approve_bom" && a.target === t.fgCode : false;

/** "Approve PO-1 to X" -> "approving PO-1 to X" (the action plan's verbs). */
function gerund(text: string): string {
  const VERBS: Record<string, string> = { Approve: "approving", Chase: "chasing", Clear: "clearing", Raise: "raising", Order: "ordering" };
  const [first, ...rest] = text.split(" ");
  return [VERBS[first] ?? lower(first), ...rest].join(" ");
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Why an action that was tried did not make the plan (one sentence, with dates). */
function whyNotInPlan(a: ChaseAction, plan: ChasePlan): string {
  const doing = gerund(actionText(a));
  const small = a.gainUnits >= 0.5 ? `, so it adds only about ${plural(a.gainUnits, "unit")} on time` : "";
  if (a.readyBy > a.neededBy)
    return `${cap(doing)} today cannot land it in time: it would be ready about ${day(a.readyBy)}, and it is first needed on ${day(a.neededBy)}${small}.`;
  if (a.gainUnits < 0.5) return `${cap(doing)} on its own adds no units on time: another part holds the same products back.`;
  const last = plan.steps[plan.steps.length - 1];
  return `${cap(doing)} adds about ${plural(a.gainUnits, "unit")} on its own, less than each of the ${plan.steps.length} steps in the plan${
    last ? ` (the smallest adds ${plural(last.gainUnits, "unit")})` : ""
  }. It is next in line after them.`;
}

/** For the order the detail describes, when the main answer is about other orders. */
function worstNote(w: WhyRow, t: { rmCode?: string; fgCode?: string }, plan: ChasePlan): string | undefined {
  if (!w.worstSo) return undefined;
  const mine = (a: ChaseAction) => acts(a, t) && a.ordersAffected.includes(w.worstSo!);
  const assumed = plan.protect.find(mine);
  if (assumed) return `For ${w.worstSo}: the score already assumes "${lower(assumed.title)}" is done today.`;
  const tried = plan.alternatives.filter(mine).sort((a, b) => b.gainUnits - a.gainUnits)[0];
  if (tried) return `For ${w.worstSo}: ${whyNotInPlan(tried, plan)}`;
  return undefined;
}

export function answerFor(w: WhyRow, plan: ChasePlan): CauseAnswer {
  if (w.kind === "lost")
    return {
      kind: "none",
      text: "Nothing can make these on time again: their day has passed. Build them as soon as the parts allow; the customer still needs them.",
    };
  if (w.kind === "slips")
    return {
      kind: "none",
      text: "No single action fixes this: it is the factory's own pace. It shrinks only if builds keep to their day more often.",
    };

  const t = causeTarget(w);
  const forWorst = (a: ChaseAction) => !w.worstSo || a.ordersAffected.includes(w.worstSo);
  // The best step for this cause: one that also helps the order the detail is about, else the first.
  const stepIdx = plan.steps.map((s, i) => (acts(s, t) ? i : -1)).filter((i) => i >= 0);
  const i = stepIdx.find((k) => forWorst(plan.steps[k])) ?? stepIdx[0] ?? -1;
  if (i >= 0) {
    const s = plan.steps[i];
    return {
      kind: "step",
      step: i + 1,
      text: actionText(s),
      gainUnits: s.gainUnits,
      singleGainUnits: s.singleGainUnits,
      owner: s.ownerName,
      note: forWorst(s) ? undefined : worstNote(w, t, plan),
    };
  }
  const assumed = plan.protect.filter((p) => acts(p, t)).sort((a, b) => b.gainUnits - a.gainUnits)[0];
  if (assumed)
    return {
      kind: "assumed",
      text: assumed.title,
      lossIfNot: assumed.gainUnits,
      owner: assumed.ownerName,
      readyBy: assumed.readyBy,
      late: assumed.readyBy > assumed.neededBy,
    };
  const tried = plan.alternatives.filter((a) => acts(a, t)).sort((a, b) => b.gainUnits - a.gainUnits)[0];
  if (tried) return { kind: "none", text: whyNotInPlan(tried, plan) };
  return {
    kind: "none",
    text: `Nothing that can be done now was found to help: no open PO, quality check or design approval for ${t.rmCode ? "this part" : "this product"} would change a build day this month.`,
  };
}

/** One line for screen readers and the e2e test: the answer in words. */
export function answerWords(a: CauseAnswer): string {
  switch (a.kind) {
    case "step":
      return `Step ${a.step} of the action plan: ${a.text}. ${signedUnits(a.gainUnits)} units on time.`;
    case "assumed":
      return `Already assumed in the score: ${a.text}. If nobody does it, about ${units(a.lossIfNot)} units are lost.`;
    case "none":
      return a.text;
  }
}
