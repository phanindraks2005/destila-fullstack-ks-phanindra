/**
 * npm run db:seed
 *
 * Reads every CSV in DATA_DIR (default ./data), cleans it with the named rules in
 * lib/data, and replaces the database contents in ONE transaction:
 *   - clean rows        -> one table per CSV
 *   - every problem     -> data_issues
 *   - rows in vs loaded -> load_stats
 * Re-running gives the same result (tables are truncated first).
 */
import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { connect } from "../lib/db/client";
import * as schema from "../lib/db/schema";
import { readAllTables } from "../lib/data/load";
import { cleanAll, DB_TABLE, TABLE_FILES, type TableName } from "../lib/data/clean";
import { RULES, type RuleId } from "../lib/data/rules";

/** Insert order: parents before children (foreign keys). */
const INSERT_ORDER: [TableName, PgTable][] = [
  ["customers", schema.customers],
  ["vendors", schema.vendors],
  ["people", schema.people],
  ["products", schema.products],
  ["bom", schema.bom],
  ["salesOrders", schema.salesOrders],
  ["salesOrderLines", schema.salesOrderLines],
  ["productionPlan", schema.productionPlan],
  ["productionActuals", schema.productionActuals],
  ["purchaseOrders", schema.purchaseOrders],
  ["purchaseOrderLines", schema.purchaseOrderLines],
  ["receipts", schema.receipts],
  ["qualityChecks", schema.qualityChecks],
  ["inventorySnapshots", schema.inventorySnapshots],
  ["valueChainInbox", schema.valueChainInbox],
];

/** Postgres allows 65,535 bind parameters per statement; 1,000 rows stays well under. */
const CHUNK = 1000;

async function main() {
  const dataDir = resolve(process.env.DATA_DIR ?? "data");
  console.log(`Reading CSVs from ${dataDir}`);
  const raw = readAllTables(dataDir);
  const { tables, issues } = cleanAll(raw);

  const handle = await connect();
  const { db } = handle;
  try {
    await db.transaction(async (tx) => {
      const all = [...INSERT_ORDER.map(([t]) => DB_TABLE[t]), "data_issues", "load_stats"];
      await tx.execute(sql.raw(`TRUNCATE ${all.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`));

      for (const [name, table] of INSERT_ORDER) {
        const rows = tables[name] as Record<string, unknown>[];
        for (let i = 0; i < rows.length; i += CHUNK) {
          await tx.insert(table).values(rows.slice(i, i + CHUNK));
        }
      }
      for (let i = 0; i < issues.length; i += CHUNK) {
        await tx.insert(schema.dataIssues).values(issues.slice(i, i + CHUNK));
      }
      await tx.insert(schema.loadStats).values(
        INSERT_ORDER.map(([name]) => ({
          tableName: DB_TABLE[name],
          sourceFile: TABLE_FILES[name],
          rowsInFile: raw[name].length,
          rowsLoaded: tables[name].length,
          rowsExcluded: raw[name].length - tables[name].length,
        })),
      );
    });
  } finally {
    await handle.close();
  }

  printSummary(raw, tables, issues);
}

function printSummary(
  raw: ReturnType<typeof readAllTables>,
  tables: ReturnType<typeof cleanAll>["tables"],
  issues: ReturnType<typeof cleanAll>["issues"],
) {
  // SEED_SUMMARY=short (the Docker start-up): two lines instead of two tables, so the log stays readable.
  if (process.env.SEED_SUMMARY === "short") {
    const rows = INSERT_ORDER.reduce((n, [name]) => n + tables[name].length, 0);
    const excluded = INSERT_ORDER.reduce((n, [name]) => n + raw[name].length - tables[name].length, 0);
    console.log(`Loaded ${rows.toLocaleString("en-IN")} rows into ${INSERT_ORDER.length} tables (${excluded} excluded, each logged).`);
    console.log(`${issues.length} issues written to data_issues. Full detail: npm run db:check, or the Data quality screen.`);
    return;
  }
  console.log("\nRows per table (in file -> loaded):");
  console.table(
    INSERT_ORDER.map(([name]) => ({
      table: DB_TABLE[name],
      in_file: raw[name].length,
      loaded: tables[name].length,
      excluded: raw[name].length - tables[name].length,
    })),
  );

  // Every rule, including the ones that found nothing ("checked, 0 found").
  const counts = new Map<string, number>();
  for (const i of issues) counts.set(i.issueType, (counts.get(i.issueType) ?? 0) + 1);
  console.log("Data checks (rule -> issues logged):");
  console.table(
    (Object.keys(RULES) as RuleId[]).map((rule) => ({
      rule,
      severity: RULES[rule].severity,
      found: counts.get(rule) ?? 0,
    })),
  );
  console.log(`${issues.length} issues written to data_issues.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
