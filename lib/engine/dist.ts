/**
 * Empirical delay distributions that respect censoring.
 *
 * Why censoring matters here: if we learned "how late is this supplier" only from POs
 * that have already arrived, the slow ones (still open) would be missing and suppliers
 * would look faster than they are. In the data, POs raised in December show a median
 * delay of 3 days vs 9-13 for older months for exactly this reason.
 * Kaplan-Meier uses the open ones too: "not arrived yet, already at least X days late".
 *
 * A Dist is a discrete distribution over whole days plus a "tail": the probability of
 * being later than anything ever observed, spread as an exponential beyond `tailStart`.
 */

export interface Observation {
  /** Days (e.g. first GRN minus promised date). */
  t: number;
  /** true = it happened at t; false = still waiting, known only that it is > t. */
  event: boolean;
}

export interface Dist {
  values: number[];
  /** cdf[i] = P(X <= values[i]). Ends at 1 - tailMass. */
  cdf: number[];
  /** P(X > last observed value): mass for "later than anything seen". */
  tailMass: number;
  tailStart: number;
  tailMeanDays: number;
  /** Number of events (actual observations) behind it. */
  n: number;
}

export const EMPTY_DIST: Dist = { values: [], cdf: [], tailMass: 1, tailStart: 0, tailMeanDays: 14, n: 0 };

/** Kaplan-Meier estimate from (possibly censored) observations. */
export function kaplanMeier(obs: Observation[], tailMeanDays: number): Dist {
  const events = obs.filter((o) => o.event);
  if (events.length === 0) return { ...EMPTY_DIST, tailMeanDays };
  const times = [...new Set(events.map((o) => o.t))].sort((a, b) => a - b);
  const sorted = [...obs].sort((a, b) => a.t - b.t);

  const values: number[] = [];
  const cdf: number[] = [];
  let survival = 1;
  let i = 0; // index into sorted: observations with t < current time are no longer at risk
  for (const t of times) {
    while (i < sorted.length && sorted[i].t < t) i++;
    const atRisk = sorted.length - i; // everyone with t_obs >= t
    const died = events.filter((o) => o.t === t).length;
    survival *= 1 - died / atRisk;
    values.push(t);
    cdf.push(1 - survival);
  }
  const maxT = Math.max(...obs.map((o) => o.t));
  return { values, cdf, tailMass: survival, tailStart: maxT, tailMeanDays, n: events.length };
}

/** CDF at x: P(X <= x) from the discrete part (tail counts only beyond tailStart). */
export function cdfAt(d: Dist, x: number): number {
  let lo = 0;
  let hi = d.values.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (d.values[mid] <= x) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans < 0 ? 0 : d.cdf[ans];
}

/**
 * Mixture w * a + (1 - w) * b. Used for shrinkage: a vendor with few deliveries borrows
 * from its lane (Domestic / Import). Result is again a Dist (inverse-CDF sampling works).
 */
export function mix(a: Dist, w: number, b: Dist): Dist {
  if (a.n === 0 || w <= 0) return b;
  if (b.n === 0 || w >= 1) return a;
  const values = [...new Set([...a.values, ...b.values])].sort((x, y) => x - y);
  const cdf = values.map((v) => w * cdfAt(a, v) + (1 - w) * cdfAt(b, v));
  return {
    values,
    cdf,
    tailMass: w * a.tailMass + (1 - w) * b.tailMass,
    tailStart: Math.max(a.tailStart, b.tailStart),
    tailMeanDays: a.tailMeanDays,
    n: a.n + b.n,
  };
}

/**
 * Inverse-CDF sample conditioned on X >= minValue, from a uniform u in (0,1).
 *
 * This is the "PO age" / survival logic: a PO already 20 days overdue is sampled only
 * from the part of the supplier's history that was at least 20 days late, so its odds
 * reflect being stuck, not a fresh promise.
 */
export function sampleAtLeast(d: Dist, u: number, minValue: number): number {
  const below = cdfAt(d, minValue - 1); // P(X < minValue)
  const discreteEnd = d.values.length ? d.cdf[d.cdf.length - 1] : 0; // = 1 - tailMass
  const massAtOrAbove = 1 - below;
  if (massAtOrAbove <= 1e-12 || d.values.length === 0) return tail(d, minValue, u);
  const target = below + u * massAtOrAbove;
  if (target <= discreteEnd) {
    // smallest value with cdf >= target (and >= minValue by construction)
    let lo = 0;
    let hi = d.values.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (d.cdf[mid] >= target) hi = mid;
      else lo = mid + 1;
    }
    return Math.max(d.values[lo], minValue);
  }
  const w = (target - discreteEnd) / Math.max(1 - discreteEnd, 1e-12);
  return tail(d, minValue, w);
}

/** Exponential tail beyond what was ever observed (or beyond minValue if later). */
function tail(d: Dist, minValue: number, w: number): number {
  const start = Math.max(d.tailStart + 1, minValue);
  return start + Math.floor(-d.tailMeanDays * Math.log(1 - Math.min(w, 1 - 1e-12)));
}

/** p-quantile (0..1) of the distribution, for explanations ("usually N days late"). */
export function quantile(d: Dist, p: number): number {
  return sampleAtLeast(d, p, Number.NEGATIVE_INFINITY);
}
