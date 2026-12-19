/**
 * Server-only: one store per server process, kept on globalThis.
 *
 * Next bundles instrumentation.ts apart from the pages and route handlers, so a plain
 * module-level variable exists once per bundle. The start-up pre-warm (D-038) then filled a
 * copy of the caches the pages never read, and opened a second database handle (D-082).
 * Every process-wide cache and the database handle live here instead, under one name each.
 */
import "server-only";

export function processStore<T>(name: string, init: () => T): T {
  const g = globalThis as unknown as Record<string, unknown>;
  const key = `__planReadiness_${name}`;
  if (!(key in g)) g[key] = init();
  return g[key] as T;
}
