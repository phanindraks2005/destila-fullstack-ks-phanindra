/**
 * The bridge between the inbox's "Call first" and our own action plan (Phase 6, D-052).
 *
 * The two rank different things. Call first ranks suppliers by the value of the products
 * waiting on them (the company's export, each product once). Our plan ranks actions by the
 * units they actually get built on time this month: a product short of three parts gains
 * nothing from chasing one of them. So My work shows both, side by side, and says why.
 * Pure: plain plan steps in, plain words out.
 */

/** The few fields of a plan step the inbox needs (serialisable, sent to the client). */
export interface PlanStepLite {
  n: number;
  ownerName: string;
  text: string;
  /** Units on time this step adds with the steps above it done (adds up to the plan). */
  gainUnits: number;
  /** Units on time if done alone, from today's state. */
  singleGainUnits: number;
  vendorName: string | null;
}

export interface ScoreTopAction {
  step: PlanStepLite;
  /** The supplier Call first puts at the top is the one our plan acts on too. */
  sameSupplier: boolean;
}

/** The first step of our plan owned by this person, or null if none of the steps is theirs. */
export function scoreTopAction(steps: readonly PlanStepLite[], owner: string, callFirstVendor: string | null): ScoreTopAction | null {
  const step = [...steps].sort((a, b) => a.n - b.n).find((s) => s.ownerName === owner);
  if (!step) return null;
  return { step, sameSupplier: !!callFirstVendor && step.vendorName === callFirstVendor };
}

/** One plain sentence on why the two lists can name different suppliers. */
export const WHY_THEY_DIFFER =
  "The two lists can differ. Call first ranks suppliers by the value of the products waiting on them; our score ranks actions by the units each one really gets built on time, and a product short of several parts gains nothing until the last one arrives.";
