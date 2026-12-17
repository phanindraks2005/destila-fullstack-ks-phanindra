/**
 * npm run db:check
 * Quick sanity read of the loaded database: row counts, built qty per month,
 * and data issues per table / severity. Reads only.
 */
import { sql } from "drizzle-orm";
import { connect } from "../lib/db/client";

async function main() {
  const handle = await connect();
  const q = async (text: string) => (await handle.db.execute(sql.raw(text))).rows;
  try {
    console.log("Load stats:");
    console.table(await q(`SELECT table_name, rows_in_file, rows_loaded, rows_excluded FROM load_stats ORDER BY table_name`));
    console.log("Built qty per month (as filed, and without rows marked suspected_duplicate):");
    console.table(await q(`SELECT to_char(build_date, 'YYYY-MM') AS month, SUM(built_qty)::int AS built_as_filed, (SUM(built_qty) FILTER (WHERE NOT suspected_duplicate))::int AS built_without_suspected_duplicates FROM production_actuals GROUP BY 1 ORDER BY 1`));
    console.log("Final plan qty per month:");
    console.table(await q(`SELECT to_char(build_date, 'YYYY-MM') AS month, plan_version, SUM(planned_qty)::int AS planned FROM production_plan GROUP BY 1, 2 ORDER BY 1`));
    console.log("Data issues by table and severity:");
    console.table(await q(`SELECT table_name, severity, COUNT(*)::int AS issues FROM data_issues GROUP BY 1, 2 ORDER BY 1, 2`));
  } finally {
    await handle.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
