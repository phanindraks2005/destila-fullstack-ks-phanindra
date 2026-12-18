/**
 * Runs once when the server starts: computes the default view (15 Dec, December), the
 * back-tests and the Overview's score trend (UI v3) in the background, so the first page load does not wait for the engine (score and plan take about 7 s cold, D-038).
 * Never at build time (no database then), and a failure only logs: pages compute on demand.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  if (!process.env.DATABASE_URL || process.env.PREWARM === "0") return;
  const { prewarm } = await import("./lib/server/engine-cache");
  const { DATA_TODAY } = await import("./lib/data/constants");
  prewarm(DATA_TODAY, DATA_TODAY.slice(0, 7)).catch((err) => console.warn("[prewarm] skipped:", err instanceof Error ? err.message : err));
}
