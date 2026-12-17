/**
 * npm run score -- --asOf 2026-12-15 --month 2026-12 [--runs 500] [--source db|csv] [--top 10] [--single]
 *
 * Prints the month's Plan Readiness Score, its P10-P90 range, the value-weighted score
 * and the greedy action plan (cumulative score after each action). --single prints the
 * single-action ranking instead. If outcomes for the month exist in the data (a back-test),
 * it also prints predicted vs actual, measured the same way (docs/03_BACKTEST.md).
 *
 * --source csv runs straight from ./data with the Phase 1 cleaning rules (no database).
 */
import { resolve } from "node:path";
import { prepare, scoreOf, chaseList, chasePlan } from "../lib/engine";
import { backtest, dataEnd as dataEndOf } from "../lib/engine/backtest";
import type { EngineData, ScoreNode } from "../lib/engine/types";
import { isIsoDate, isIsoMonth, monthEndDay, toDay } from "../lib/engine/dates";

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

async function loadData(source: string): Promise<EngineData> {
  if (source === "csv") {
    const { readAllTables } = await import("../lib/data/load");
    const { cleanAll } = await import("../lib/data/clean");
    const { engineDataFromClean } = await import("../lib/data/engine-input");
    return engineDataFromClean(cleanAll(readAllTables(resolve(process.env.DATA_DIR ?? "data"))).tables);
  }
  const { connect } = await import("../lib/db/client");
  const { queryEngineData } = await import("../lib/db/engine-data");
  const h = await connect();
  try {
    return await queryEngineData(h.db);
  } finally {
    await h.close();
  }
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const n0 = (x: number) => Math.round(x).toLocaleString("en-IN");
const crore = (x: number) => `Rs ${(x / 1e7).toFixed(2)} cr`;

function printNode(label: string, n: ScoreNode) {
  console.log(`${label}`);
  console.log(`  Readiness (units, on time): ${pct(n.score)}  [P10-P90 ${pct(n.scoreRange.p10)} - ${pct(n.scoreRange.p90)}]`);
  console.log(`  Expected ${n0(n.expectedUnits)} of ${n0(n.plannedUnits)} planned units   (already built on time: ${n0(n.builtOnTime)})`);
  console.log(`  Readiness (value): ${n.valueScore === null ? "n/a" : pct(n.valueScore)}   expected ${crore(n.expectedValue)} of ${crore(n.plannedValue)}${n.unknownValueUnits ? `  (+${n0(n.unknownValueUnits)} units with unknown value)` : ""}`);
  console.log(`  Expected built by month end (on time or late): ${n0(n.expectedByMonthEnd)} = ${pct(n.expectedByMonthEnd / n.plannedUnits)}`);
}

async function main() {
  const asOf = arg("asOf", "2026-12-15")!;
  const month = arg("month", asOf.slice(0, 7))!;
  const runs = Number(arg("runs", "500"));
  const top = Number(arg("top", "10"));
  const source = arg("source", "db")!;
  if (!isIsoDate(asOf) || !isIsoMonth(month)) throw new Error("Use --asOf YYYY-MM-DD --month YYYY-MM");

  const data = await loadData(source);
  const t0 = performance.now();
  const prep = prepare(data, asOf, month, { runs });
  const result = scoreOf(prep);
  const t1 = performance.now();
  const single = process.argv.includes("--single");
  const plan = single ? null : chasePlan(prep, top);
  const actions = single ? chaseList(prep, top) : [];
  const t2 = performance.now();

  console.log(`\nPlan Readiness - ${month}, as of ${asOf}  (plan "${result.planVersion}", ${result.runs} runs, seed ${result.seed})\n`);
  printNode("Month", result.tree);
  for (const e of result.excluded) console.log(`  Excluded: ${e.reason}: ${e.planLineIds.length} lines, ${n0(e.plannedUnits)} units (${crore(e.plannedValue)})`);
  console.log("\nNotes:");
  for (const n of result.notes) console.log(`  - ${n}`);

  if (plan) {
    console.log(`\nAction plan: do them in order. Each gain is measured with the actions above it already done.`);
    console.log(`  Today: ${pct(plan.start.score)} (${n0(plan.start.units)} units)`);
    for (const a of plan.steps) {
      console.log(`  ${String(a.rank).padStart(2)}. ${a.title}`);
      console.log(`      owner ${a.ownerName} (${a.ownerRole}) | +${a.gainUnits.toFixed(0)} units, +${crore(a.gainValue)} (alone: +${a.singleGainUnits.toFixed(0)}) | after 1-${a.rank}: ${pct(a.cumulativeScore)} | needed by ${a.neededBy}, act by ${a.actBy}`);
      console.log(`      ${a.reason}`);
    }
    if (plan.steps.length) {
      const last = plan.steps[plan.steps.length - 1];
      console.log(`  => Do actions 1-${last.rank}: ${month} goes from ${pct(plan.start.score)} to ${pct(last.cumulativeScore)} (+${n0(last.cumulativeUnits - plan.start.units)} units, +${crore(last.cumulativeValue - plan.start.value)}).`);
    }
    if (plan.protect.length) {
      console.log(`\n  Already assumed in the score (POs to raise today; units lost if not):`);
      for (const a of plan.protect.slice(0, 5)) console.log(`    - ${a.title}: ${a.gainUnits.toFixed(0)} units at risk | owner ${a.ownerName}`);
    }
  } else {
    console.log(`\nTop ${actions.length} actions, each on its own (gains overlap: do not add them up):`);
    for (const a of actions) {
      console.log(`  ${String(a.rank).padStart(2)}. ${a.title}`);
      console.log(`      owner ${a.ownerName} (${a.ownerRole}) | +${a.gainUnits.toFixed(0)} units, +${crore(a.gainValue)} | needed by ${a.neededBy}, act by ${a.actBy}`);
      console.log(`      ${a.reason}`);
    }
  }

  // Back-test view: outcomes for this month exist in the data.
  const end = dataEndOf(data);
  if (toDay(asOf) < toDay(end) && toDay(asOf) <= monthEndDay(month)) {
    const complete = toDay(end) > monthEndDay(month);
    const bt = backtest(data, asOf, month, { runs }, { linesBefore: complete ? undefined : end });
    const P = bt.planned;
    console.log(`\nBack-test: what really happened${complete ? "" : ` (lines dated before ${end} only: the month is not over)`}`);
    console.log(`  On time per plan line (the score): predicted ${pct(bt.predicted / P)} [${pct(bt.range.p10 / P)} - ${pct(bt.range.p90 / P)}], actual ${pct(bt.actual / P)} (${n0(bt.actual)} of ${n0(P)})`);
    if (complete) {
      const all = data.productionActuals.filter((a) => a.buildDate.startsWith(month));
      const filed = all.reduce((s, a) => s + a.builtQty, 0);
      const deduped = all.filter((a) => !a.suspectedDuplicate).reduce((s, a) => s + a.builtQty, 0);
      console.log(`  By month end, this month's lines: predicted ${pct(bt.predictedByMonthEnd / P)}, actual ${pct(bt.actualInMonth / P)}`);
      console.log(`  All builds dated in the month: ${n0(filed)} as filed (${pct(filed / P)}), ${n0(deduped)} without suspected duplicates (${pct(deduped / P)})`);
    }
    console.log(`  Full tables: npm run backtest (docs/03_BACKTEST.md)`);
  }
  console.log(`\nTiming: prepare ${prep.timing.prepare.toFixed(0)} ms, simulate ${prep.timing.simulate.toFixed(0)} ms, score total ${(t1 - t0).toFixed(0)} ms, ${plan ? `action plan ${plan.timingMs.toFixed(0)} ms (${plan.candidatesEvaluated} re-runs)` : `chase list ${(t2 - t1).toFixed(0)} ms`}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
