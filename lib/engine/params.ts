import type { EngineParams } from "./types";

/** Defaults. Every value is explained in docs/01_PARAMETERS.md. Nothing is tuned yet (Phase 3). */
export const DEFAULT_PARAMS: EngineParams = {
  runs: 500,
  seed: 20261215,
  shrinkK: 20,
  tailMeanDays: 14,
  samePoCorrelation: "learned",
  executionFactor: 1.0,
  countSuspectedDuplicateBuilds: true,
  assumeMissingPoRaisedToday: true,
  chasedArrivalDays: 2,
  maxChaseCandidates: 60,
};

export function withDefaults(p: Partial<EngineParams> = {}): EngineParams {
  return { ...DEFAULT_PARAMS, ...p };
}

/** Stable key for caching results per parameter set. */
export function paramsKey(p: EngineParams): string {
  return JSON.stringify(p, Object.keys(p).sort());
}
