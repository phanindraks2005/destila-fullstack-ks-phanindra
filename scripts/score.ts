/**
 * npm run score -- --asOf 2026-12-15 --month 2026-12 [--runs 500] [--source db|csv] [--top 10]
 *
 * Prints the month's Plan Readiness Score, its P10-P90 range, the value-weighted score
 * and the top chase actions. If the month is already over in the data (the back-test),
 * it also prints what was actually built, measured the same way.
 *
 * --source csv runs straight from ./data with the Phase 1 cleaning rules (no database).
 */
import { resolve } from "node:path";
import { prepare, scoreOf, chaseList } from "../lib/engine";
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
  const actions = chaseList(prep, top);
  const t2 = performance.now();

  console.log(`\nPlan Readiness - ${month}, as of ${asOf}  (plan "${result.planVersion}", ${result.runs} runs, seed ${result.seed})\n`);
  printNode("Month", result.tree);
  for (const e of result.excluded) console.log(`  Excluded: ${e.reason}: ${e.planLineIds.length} lines, ${n0(e.plannedUnits)} units (${crore(e.plannedValue)})`);
  console.log("\nNotes:");
  for (const n of result.notes) console.log(`  - ${n}`);

  console.log(`\nTop ${actions.length} chase actions (gain = extra units on time this month if done):`);
  for (const a of actions) {
    console.log(`  ${String(a.rank).padStart(2)}. ${a.title}`);
    console.log(`      owner ${a.ownerName} (${a.ownerRole}) | +${a.gainUnits.toFixed(0)} units, +${crore(a.gainValue)} | needed by ${a.neededBy}, act by ${a.actBy} | orders ${a.ordersAffected.join(", ")}`);
    console.log(`      ${a.reason}`);
  }

  // Back-test view: if the month has ended in the data, show what really happened.
  const dataEnd = data.productionActuals.reduce((m, a) => (a.buildDate > m ? a.buildDate : m), "");
  if (toDay(dataEnd) >= monthEndDay(month) && toDay(asOf) <= monthEndDay(month)) {
    const truth = scoreOf(prepare(data, "2026-12-15", month, { runs: 1 }));
    const planned = truth.tree.plannedUnits;
    const builtAll = data.productionActuals.filter((a) => a.buildDate.startsWith(month));
    const filed = builtAll.reduce((s, a) => s + a.builtQty, 0);
    const deduped = builtAll.filter((a) => !a.suspectedDuplicate).reduce((s, a) => s + a.builtQty, 0);
    console.log(`\nWhat actually happened in ${month} (known after the month):`);
    console.log(`  Built on time against plan lines: ${n0(truth.tree.builtOnTime)} / ${n0(planned)} = ${pct(truth.tree.builtOnTime / planned)}   <- same measure as the score`);
    console.log(`  Built in the month for plan lines: ${n0(truth.tree.expectedByMonthEnd)} / ${n0(planned)} = ${pct(truth.tree.expectedByMonthEnd / planned)}`);
    console.log(`  All builds dated in the month: ${n0(filed)} as filed (${pct(filed / planned)}), ${n0(deduped)} without suspected duplicates (${pct(deduped / planned)})`);
    console.log(`  Score as of ${asOf}: ${pct(result.tree.score)} on time, ${pct(result.tree.expectedByMonthEnd / result.tree.plannedUnits)} by month end. Gap reported, not tuned (Phase 3).`);
  }
  console.log(`\nTiming: prepare ${prep.timing.prepare.toFixed(0)} ms, simulate ${prep.timing.simulate.toFixed(0)} ms, score total ${(t1 - t0).toFixed(0)} ms, chase list ${(t2 - t1).toFixed(0)} ms`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
