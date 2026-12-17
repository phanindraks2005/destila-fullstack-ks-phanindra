/**
 * Server-only: the engine's data and prepared scores, cached per server process.
 * Data is loaded once (it only changes on re-seed); prepared scores are kept per
 * (asOf, month, params) in a small LRU because each one holds every simulation run.
 */
import "server-only";
import { connect, type DbHandle } from "../db/client";
import { queryEngineData } from "../db/engine-data";
import type { EngineData, EngineParams } from "../engine/types";
import { prepare, paramsKey, withDefaults, type Prepared } from "../engine";

let handle: Promise<DbHandle> | null = null;
let data: Promise<EngineData> | null = null;

export function loadEngineData(): Promise<EngineData> {
  data ??= (async () => {
    handle ??= connect();
    return queryEngineData((await handle).db);
  })();
  data.catch(() => {
    data = null; // retry on the next request if the DB was not ready
    handle = null;
  });
  return data;
}

/** Does the data have a plan (any version) for this month? */
export async function hasPlan(month: string): Promise<boolean> {
  return (await loadEngineData()).productionPlan.some((l) => l.buildDate.startsWith(month));
}

/** Prepared scores per (asOf, month, params). Small LRU: each entry holds the simulation runs. */
const MAX_CACHED = 8;
const cache = new Map<string, Promise<Prepared>>();

export function getPrepared(asOf: string, month: string, params: Partial<EngineParams> = {}): Promise<Prepared> {
  const p = withDefaults(params);
  const key = `${asOf}|${month}|${paramsKey(p)}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit); // most recently used
    return hit;
  }
  const prepared = loadEngineData().then((d) => prepare(d, asOf, month, p));
  prepared.catch(() => cache.delete(key));
  cache.set(key, prepared);
  while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
  return prepared;
}
