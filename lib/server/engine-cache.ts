/**
 * Server-only: the engine's data and prepared scores, cached per server process.
 * Data is loaded once (it only changes on re-seed); prepared scores are kept per
 * (asOf, month, params) in a small LRU because each one holds every simulation run.
 */
import "server-only";
import { connect, type DbHandle } from "../db/client";
import { queryEngineData } from "../db/engine-data";
import type { EngineData, EngineParams } from "../engine/types";
import { chasePlan, prepare, paramsKey, withDefaults, type ChasePlan, type Prepared } from "../engine";
import { backtest, reliability, type BacktestResult, type ReliabilityRow } from "../engine/backtest";
import { dataIssues } from "../db/schema";
import { processStore } from "./store";

/** Shared with the pre-warm in instrumentation.ts (a separate bundle): see store.ts. */
const state = processStore("engine", () => ({
  handle: null as Promise<DbHandle> | null,
  data: null as Promise<EngineData> | null,
  backtests: null as Promise<BacktestCase[]> | null,
  issues: null as Promise<IssueRow[]> | null,
}));

export function loadEngineData(): Promise<EngineData> {
  const data = (state.data ??= (async () => {
    state.handle ??= connect();
    return queryEngineData((await state.handle).db);
  })());
  data.catch(() => {
    state.data = null; // retry on the next request if the DB was not ready
    state.handle = null;
  });
  return data;
}

/** Does the data have a plan (any version) for this month? */
export async function hasPlan(month: string): Promise<boolean> {
  return (await loadEngineData()).productionPlan.some((l) => l.buildDate.startsWith(month));
}

/** Prepared scores per (asOf, month, params). Small LRU: each entry holds the simulation runs. */
const MAX_CACHED = 8;
const cache = processStore("prepared", () => new Map<string, Promise<Prepared>>());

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

// ---------------------------------------------------------------------------------
// Shared by the pages (server components) and the API routes, so both show the same numbers.
// ---------------------------------------------------------------------------------


const planMemo = processStore("plans", () => new WeakMap<object, Map<number, ChasePlan>>());

/** The greedy action plan for a prepared month, computed once per (prepared score, steps). */
export async function getChasePlan(asOf: string, month: string, steps = 10, params: Partial<EngineParams> = {}): Promise<ChasePlan> {
  const prep = await getPrepared(asOf, month, params);
  let byN = planMemo.get(prep);
  if (!byN) planMemo.set(prep, (byN = new Map()));
  let plan = byN.get(steps);
  if (!plan) byN.set(steps, (plan = chasePlan(prep, steps)));
  return plan;
}

export interface BacktestCase {
  label: string;
  role: "training" | "test";
  result: Omit<BacktestResult, "lines" | "orders">;
  reliability: ReliabilityRow[];
}

/** The three back-tests of docs/03_BACKTEST.md (same dates, same seed), for "How the score works". */
const CASES = [
  { label: "October", role: "training", asOf: "2026-10-01", month: "2026-10", linesBefore: undefined },
  { label: "November", role: "test", asOf: "2026-11-01", month: "2026-11", linesBefore: undefined },
  { label: "1-14 December", role: "test", asOf: "2026-12-01", month: "2026-12", linesBefore: "2026-12-15" },
] as const;
export function getBacktests(): Promise<BacktestCase[]> {
  const backtests = (state.backtests ??= loadEngineData().then((d) =>
    CASES.map((c) => {
      const { lines, orders: _orders, ...rest } = backtest(d, c.asOf, c.month, {}, { linesBefore: c.linesBefore });
      void _orders;
      return { label: c.label, role: c.role, result: rest, reliability: reliability(lines) };
    }),
  ));
  backtests.catch(() => (state.backtests = null));
  return backtests;
}

export interface IssueRow {
  id: number;
  tableName: string;
  rowRef: string | null;
  issueType: string;
  severity: "info" | "warning" | "error";
  details: string;
  actionTaken: string;
}

/** The database handle (opened once per process). */
export async function getDb(): Promise<DbHandle["db"]> {
  state.handle ??= connect();
  return (await state.handle).db;
}

/** Every row of data_issues (a few thousand), read once. */
export function getDataIssues(): Promise<IssueRow[]> {
  const issues = (state.issues ??= (async () => {
    state.handle ??= connect();
    return (await state.handle).db.select().from(dataIssues).orderBy(dataIssues.id);
  })());
  issues.catch(() => (state.issues = null));
  return issues;
}

/** Warm the default view (today, its month) so the first visitor does not wait. */
export async function prewarm(asOf: string, month: string): Promise<void> {
  const t0 = performance.now();
  await getChasePlan(asOf, month);
  console.log(`[prewarm] ${month} as of ${asOf}: score and action plan ready in ${Math.round(performance.now() - t0)} ms`);
  await getBacktests();
  console.log(`[prewarm] back-tests ready in ${Math.round(performance.now() - t0)} ms`);
  // Last: the Overview's score trend (one score per day so far this month, D-067).
  const { getTrend } = await import("./trend");
  await getTrend(month, asOf);
  console.log(`[prewarm] score trend ready in ${Math.round(performance.now() - t0)} ms`);
}
