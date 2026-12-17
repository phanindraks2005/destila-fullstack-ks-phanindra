import type { EngineParams } from "./types";

/**
 * Defaults. Every value is explained in docs/01_PARAMETERS.md.
 * The execution priors (lag 1 day, on-time rate 0.94) are October's learned values: the
 * training month (docs/03_BACKTEST.md). Later dates learn their own from past builds.
 */
export const DEFAULT_PARAMS: EngineParams = {
  runs: 500,
  seed: 20261215,
  shrinkK: 20,
  tailMeanDays: 14,
  samePoCorrelation: "learned",
  executionFactor: "learned",
  executionFactorPrior: 0.94,
  slipMode: "line",
  buildLagDays: "learned",
  buildLagPriorDays: 1,
  capacityQuantile: null,
  countSuspectedDuplicateBuilds: true,
  assumeMissingPoRaisedToday: true,
  chaseArrivalQuantile: 0.1,
  chasePlanSteps: 10,
  maxChaseCandidates: 60,
};

export function withDefaults(p: Partial<EngineParams> = {}): EngineParams {
  return { ...DEFAULT_PARAMS, ...p };
}

/** Stable key for caching results per parameter set. */
export function paramsKey(p: EngineParams): string {
  return JSON.stringify(p, Object.keys(p).sort());
}
