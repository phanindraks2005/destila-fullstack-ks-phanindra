/**
 * npm run backtest [-- --source db|csv] [--runs 500]
 *
 * Reproduces every table in docs/03_BACKTEST.md from scratch, as markdown:
 *   1. what "known as of" excludes on each back-test date
 *   2. October (training month): every calibration candidate
 *   3. the execution model learned on each date
 *   4. before vs after calibration: October, November, 1-14 December
 *   5. reliability tables (predicted vs actual by bucket)
 *   6. range coverage (lines, orders, month)
 *   7. the three ways of counting "built"
 *   8. sensitivity to the 44 suspected duplicate builds
 *   9. the December score today, and the "ships now" times per lane
 * Fixed seed: the output is identical on every run.
 */
import { resolve } from "node:path";
import type { EngineData, EngineParams } from "../lib/engine/types";
import { backtest, coverage, dataEnd, lineError, reliability, shareBrier, type BacktestResult } from "../lib/engine/backtest";
import { learnExecution } from "../lib/engine/execution";
import { prepare, scoreOf } from "../lib/engine";
import { withDefaults } from "../lib/engine/params";
import { toDay } from "../lib/engine/dates";

function arg(name: string, fallback: string): string {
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

const pct = (x: number, d = 1) => `${(100 * x).toFixed(d)}%`;
const pp = (x: number) => `${x >= 0 ? "+" : ""}${(100 * x).toFixed(1)} pp`;
const n0 = (x: number) => Math.round(x).toLocaleString("en-IN");
function table(head: string[], rows: (string | number)[][]) {
  console.log(`| ${head.join(" | ")} |`);
  console.log(`| ${head.map((h, i) => (i === 0 ? "---" : "---:")).join(" | ")} |`);
  for (const r of rows) console.log(`| ${r.join(" | ")} |`);
  console.log("");
}
const h2 = (t: string) => console.log(`\n### ${t}\n`);

/** Phase 2 behaviour: parts are the only limit. */
const BEFORE: Partial<EngineParams> = { buildLagDays: 0, executionFactor: 1 };

const TESTS = [
  { label: "October (training)", asOf: "2026-10-01", month: "2026-10", linesBefore: undefined as string | undefined },
  { label: "November (test)", asOf: "2026-11-01", month: "2026-11", linesBefore: undefined },
  { label: "1-14 December (test)", asOf: "2026-12-01", month: "2026-12", linesBefore: "2026-12-15" },
];

function summaryRow(name: string, r: BacktestResult, monthEndComparable: boolean): (string | number)[] {
  const c = coverage(r.lines);
  const inside = r.actual >= r.range.p10 - 1e-9 && r.actual <= r.range.p90 + 1e-9;
  return [
    name,
    pct(r.predicted / r.planned),
    `${pct(r.range.p10 / r.planned)} – ${pct(r.range.p90 / r.planned)}`,
    pct(r.actual / r.planned),
    pp((r.predicted - r.actual) / r.planned),
    inside ? "yes" : "**no**",
    monthEndComparable ? `${pct(r.predictedByMonthEnd / r.planned)} vs ${pct(r.actualInMonth / r.planned)}` : "n/a (month not over)",
    pct(lineError(r.lines)),
    shareBrier(r.lines).toFixed(4),
    `${pct(c.inside / c.n, 0)}`,
  ];
}
const SUMMARY_HEAD = ["", "Predicted on time", "P10 – P90", "Actual on time", "Error", "Actual inside range?", "By month end: predicted vs actual", "Line error (MAE)", "Brier", "Lines inside own range"];

async function main() {
  const runs = Number(arg("runs", "500"));
  const data = await loadData(arg("source", "db"));
  const t0 = performance.now();
  const p = (x: Partial<EngineParams> = {}) => ({ runs, ...x });

  console.log(`# Back-test tables (seed ${withDefaults().seed}, ${runs} runs, outcomes read as of ${dataEnd(data)})`);

  // 1 ------------------------------------------------------------------------------
  h2("1. What each back-test date cannot see");
  const rows1 = TESTS.map(({ asOf, label }) => {
    const d = toDay(asOf);
    const after = (xs: string[]) => xs.filter((x) => toDay(x.slice(0, 10)) >= d).length;
    const knownPos = new Set(data.purchaseOrders.filter((x) => toDay(x.createdAt.slice(0, 10)) < d).map((x) => x.poId));
    return [
      `${label}: as of ${asOf}`,
      `${after(data.purchaseOrders.map((x) => x.createdAt))} of ${data.purchaseOrders.length}`,
      data.purchaseOrders.filter((x) => knownPos.has(x.poId) && x.approvedAt && toDay(x.approvedAt.slice(0, 10)) >= d).length,
      `${after(data.receipts.map((x) => x.grnDate))} of ${data.receipts.length}`,
      `${after(data.qualityChecks.map((x) => x.checkedAt))} of ${data.qualityChecks.length}`,
      `${after(data.productionActuals.map((x) => x.buildDate))} of ${data.productionActuals.length}`,
      `${data.inventorySnapshots.filter((x) => toDay(x.snapshotDate) > d).length} of ${data.inventorySnapshots.length}`,
    ];
  });
  table(["Back-test date", "POs not yet raised", "Known POs not yet approved", "Receipts (GRN) not yet", "QC checks not yet", "Builds not yet", "Snapshot rows after"], rows1);

  // 2 ------------------------------------------------------------------------------
  h2("2. October: calibration candidates (training month only)");
  const inSample = (x: Partial<EngineParams>) => learnExecution(data, toDay("2026-11-01"), withDefaults(x));
  const octLearned = inSample({ buildLagDays: "learned", executionFactor: "learned" });
  console.log(`Learned from October's own ${octLearned.evidence.builds} builds: build lag median ${octLearned.lagDays} day (values: ${[...new Set(octLearned.lagValues)].join(", ")}; ${octLearned.evidence.lagBuilds} builds where parts were late), on-time rate when parts were in time ${pct(octLearned.onTimeRate)} (${octLearned.evidence.rateBuilds} builds).\n`);
  const cand: [string, Partial<EngineParams>, Map<string, number> | null][] = [
    ["none (Phase 2: parts are the only limit)", BEFORE, null],
    ["(a) build lag 1 day (= October learned)", { buildLagDays: 1, executionFactor: 1 }, null],
    ["(a) build lag 2 days", { buildLagDays: 2, executionFactor: 1 }, null],
    ["(a) build lag 3 days", { buildLagDays: 3, executionFactor: 1 }, null],
  ];
  for (const q of [0.5, 0.75, 0.9, 1]) {
    const cap = inSample({ capacityQuantile: q }).capacity;
    cand.push([`(b) capacity = p${Math.round(q * 100)} of daily output (${[...(cap ?? [])].map(([k, v]) => `${k} ${v}`).join(", ")})`, BEFORE, cap]);
  }
  for (const f of [0.87, 0.94]) cand.push([`(c) factor ${f}, every line scaled`, { buildLagDays: 0, executionFactor: f, slipMode: "scale" }, null]);
  for (const f of [0.87, 0.94]) cand.push([`(c) rate ${f}, whole line slips`, { buildLagDays: 0, executionFactor: f }, null]);
  cand.push([`**(a)+(c) learned: lag ${octLearned.lagDays} day + rate ${octLearned.onTimeRate.toFixed(2)}, line slips (chosen)**`, { buildLagDays: "learned", executionFactor: "learned" }, null]);
  cand.push(["(a)+(c) lag 3 days + rate 0.94 (best fit, not learned)", { buildLagDays: 3, executionFactor: 0.94 }, null]);
  const octRows = cand.map(([name, x, cap]) => {
    const r = backtest(data, "2026-10-01", "2026-10", p(x), { capacity: cap });
    const c = coverage(r.lines);
    return [name, pct(r.predicted / r.planned), pp((r.predicted - r.actual) / r.planned), `${pct(r.predictedByMonthEnd / r.planned)} (${pp((r.predictedByMonthEnd - r.actualInMonth) / r.planned)})`, pct(lineError(r.lines)), shareBrier(r.lines).toFixed(4), pct(c.inside / c.n, 0)];
  });
  console.log(`Actual October: ${pct(backtest(data, "2026-10-01", "2026-10", p(BEFORE)).actual / 17050)} on time per plan line, ${pct(backtest(data, "2026-10-01", "2026-10", p(BEFORE)).actualInMonth / 17050)} by month end.\n`);
  table(["Candidate", "Predicted on time", "Error", "By month end (error)", "Line error (MAE)", "Brier", "Lines inside own P10–P90"], octRows);

  // 3 ------------------------------------------------------------------------------
  h2("3. Execution model used on each date (learned only from builds before it)");
  const rows3 = [...TESTS, { label: "15 December (today)", asOf: "2026-12-15", month: "2026-12", linesBefore: undefined }].map(({ label, asOf }) => {
    const e = learnExecution(data, toDay(asOf), withDefaults());
    const counts = new Map<number, number>();
    for (const v of e.lagValues) counts.set(v, (counts.get(v) ?? 0) + 1);
    return [
      `${label}: ${asOf}`,
      e.evidence.builds,
      e.source.lag === "history" ? [...counts].map(([k, v]) => `${k} d × ${v}`).join(", ") : `${e.lagDays} d (October prior)`,
      e.source.rate === "history" ? `${pct(e.onTimeRate)} (${e.evidence.rateBuilds} builds)` : `${pct(e.onTimeRate)} (October prior)`,
    ];
  });
  table(["Date", "Past builds", "Build lag (days × builds)", "On-time rate when parts in time"], rows3);

  // 4-6 ----------------------------------------------------------------------------
  h2("4. Before vs after calibration");
  const results: { label: string; before: BacktestResult; after: BacktestResult; comparable: boolean }[] = [];
  for (const tst of TESTS) {
    const before = backtest(data, tst.asOf, tst.month, p(BEFORE), { linesBefore: tst.linesBefore });
    const after = backtest(data, tst.asOf, tst.month, p(), { linesBefore: tst.linesBefore });
    results.push({ label: tst.label, before, after, comparable: !tst.linesBefore });
  }
  const rows4: (string | number)[][] = [];
  for (const r of results) {
    rows4.push(summaryRow(`${r.label}, before (${n0(r.before.planned)} units)`, r.before, r.comparable));
    rows4.push(summaryRow(`${r.label}, **after**`, r.after, r.comparable));
  }
  table(SUMMARY_HEAD, rows4);

  h2("5. Reliability: plan lines grouped by predicted on-time share");
  for (const r of results.slice(1)) {
    console.log(`**${r.label}**\n`);
    const b = reliability(r.before.lines);
    const a = reliability(r.after.lines);
    table(
      ["Predicted on-time share", "Before: lines", "Before: predicted", "Before: actual", "After: lines", "After: predicted", "After: actual"],
      a.map((row, i) => [row.bucket, b[i].lines, b[i].lines ? pct(b[i].predicted, 0) : "–", b[i].lines ? pct(b[i].actual, 0) : "–", row.lines, row.lines ? pct(row.predicted, 0) : "–", row.lines ? pct(row.actual, 0) : "–"]),
    );
  }
  console.log(`**October (training)**\n`);
  table(["Predicted on-time share", "Lines", "Predicted", "Actual"], reliability(results[0].after.lines).map((row) => [row.bucket, row.lines, row.lines ? pct(row.predicted, 0) : "–", row.lines ? pct(row.actual, 0) : "–"]));

  h2("6. How often the actual fell inside the P10–P90 range (after calibration)");
  table(
    ["Back-test", "Plan lines inside", "…of lines with a real range (P10 < P90)", "Orders inside", "…of orders with a real range", "Month inside"],
    results.map((r) => {
      const l = coverage(r.after.lines);
      const o = coverage(r.after.orders);
      const m = r.after.actual >= r.after.range.p10 - 1e-9 && r.after.actual <= r.after.range.p90 + 1e-9;
      return [r.label, `${l.inside} of ${l.n} (${pct(l.inside / l.n, 0)})`, `${l.uncertainInside} of ${l.uncertainN} (${pct(l.uncertainInside / Math.max(1, l.uncertainN), 0)})`, `${o.inside} of ${o.n} (${pct(o.inside / o.n, 0)})`, `${o.uncertainInside} of ${o.uncertainN} (${pct(o.uncertainInside / Math.max(1, o.uncertainN), 0)})`, m ? "yes" : "no"];
    }),
  );

  // 7 ------------------------------------------------------------------------------
  h2("7. Three ways to count \"built\" (full months)");
  const rows7 = results.slice(0, 2).map((r) => {
    const month = r.after.month;
    const all = data.productionActuals.filter((a) => a.buildDate.startsWith(month));
    const filed = all.reduce((s, a) => s + a.builtQty, 0);
    const dedup = all.filter((a) => !a.suspectedDuplicate).reduce((s, a) => s + a.builtQty, 0);
    const P = r.after.planned;
    return [month, n0(P), `${n0(r.after.actual)} (${pct(r.after.actual / P)})`, `${n0(r.after.actualInMonth)} (${pct(r.after.actualInMonth / P)})`, `${n0(filed)} (${pct(filed / P)})`, `${n0(dedup)} (${pct(dedup / P)})`];
  });
  table(["Month", "Final plan", "1. On time, per plan line (the score)", "2. By month end, this month's lines", "3a. All builds dated in month, as filed", "3b. … without suspected duplicates"], rows7);

  // 8 ------------------------------------------------------------------------------
  h2("8. November with and without the 44 suspected duplicate builds");
  const withD = results[1].after;
  const noD = backtest(data, "2026-11-01", "2026-11", p({ countSuspectedDuplicateBuilds: false }));
  const noDBefore = backtest(data, "2026-11-01", "2026-11", p({ ...BEFORE, countSuspectedDuplicateBuilds: false }));
  table(
    ["", "Learned on-time rate", "Predicted on time", "Actual on time", "Error", "By month end: predicted vs actual"],
    [
      ["Duplicates counted (default), after", pct(withD.execution.onTimeRate), pct(withD.predicted / withD.planned), pct(withD.actual / withD.planned), pp((withD.predicted - withD.actual) / withD.planned), `${pct(withD.predictedByMonthEnd / withD.planned)} vs ${pct(withD.actualInMonth / withD.planned)}`],
      ["Duplicates removed, before", "100.0%", pct(noDBefore.predicted / noDBefore.planned), pct(noDBefore.actual / noDBefore.planned), pp((noDBefore.predicted - noDBefore.actual) / noDBefore.planned), `${pct(noDBefore.predictedByMonthEnd / noDBefore.planned)} vs ${pct(noDBefore.actualInMonth / noDBefore.planned)}`],
      ["Duplicates removed, after", pct(noD.execution.onTimeRate), pct(noD.predicted / noD.planned), pct(noD.actual / noD.planned), pp((noD.predicted - noD.actual) / noD.planned), `${pct(noD.predictedByMonthEnd / noD.planned)} vs ${pct(noD.actualInMonth / noD.planned)}`],
    ],
  );

  // 9 ------------------------------------------------------------------------------
  h2("9. December as of 15 Dec, and \"ships now\" times");
  const now = scoreOf(prepare(data, "2026-12-15", "2026-12", p()));
  const nowBefore = scoreOf(prepare(data, "2026-12-15", "2026-12", p(BEFORE)));
  const prep = prepare(data, "2026-12-15", "2026-12", p({ runs: 50 }));
  table(
    ["", "Score", "P10 – P90", "Expected units", "Value score"],
    [
      ["Before calibration (Phase 2)", pct(nowBefore.tree.score), `${pct(nowBefore.tree.scoreRange.p10)} – ${pct(nowBefore.tree.scoreRange.p90)}`, n0(nowBefore.tree.expectedUnits), pct(nowBefore.tree.valueScore ?? 0)],
      ["**After calibration**", pct(now.tree.score), `${pct(now.tree.scoreRange.p10)} – ${pct(now.tree.scoreRange.p90)}`, n0(now.tree.expectedUnits), pct(now.tree.valueScore ?? 0)],
    ],
  );
  table(
    ["Lane", "If the supplier ships now: days to GRN (p10 of its order-to-GRN times)"],
    [["Domestic", prep.b.laneFastLead.Domestic], ["Import", prep.b.laneFastLead.Import]],
  );

  console.error(`(backtest took ${((performance.now() - t0) / 1000).toFixed(1)} s)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
