/**
 * Deterministic randomness.
 *
 * Every random draw belongs to one item (a PO line, a receipt, a PO) in one run, and
 * its stream is seeded by (seed, run, item). So:
 *  - same seed -> same answer (tests are exact);
 *  - changing one PO in a what-if does not shift the random numbers of any other item
 *    ("common random numbers"), so before/after differences are the effect of the
 *    change, not noise.
 */

/** 32-bit FNV-1a hash of a string. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: small, fast, good-enough PRNG. Returns a function giving u in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random stream for one item in one run. `itemHash` = hash32(item id), precomputed. */
export function streamFor(seed: number, run: number, itemHash: number): () => number {
  const mixed = (seed ^ itemHash ^ Math.imul(run + 1, 0x9e3779b1)) >>> 0;
  const rng = mulberry32(mixed);
  rng(); // discard the first draw: decorrelates nearby seeds
  return rng;
}

/** Standard normal from two uniforms (Box-Muller). */
export function normal(rng: () => number): number {
  const u1 = Math.max(rng(), 1e-12);
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Standard normal CDF (Abramowitz & Stegun 7.1.26, |error| < 1.5e-7). */
export function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/**
 * Gaussian copula: a uniform for one line that is correlated (rho) with the other
 * lines of the same PO through the shared `poZ`. rho = 0 -> independent, 1 -> same truck.
 */
export function correlatedUniform(poZ: number, lineZ: number, rho: number): number {
  const z = Math.sqrt(rho) * poZ + Math.sqrt(1 - rho) * lineZ;
  return Math.min(Math.max(normCdf(z), 1e-9), 1 - 1e-9);
}
