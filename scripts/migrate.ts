/** Apply the SQL migrations in ./drizzle to DATABASE_URL. Safe to run repeatedly. */
import { join } from "node:path";
import { connect } from "../lib/db/client";

async function main() {
  const handle = await connect();
  try {
    await handle.migrate(join(process.cwd(), "drizzle"));
    console.log(`Migrations applied (${handle.kind}).`);
  } finally {
    await handle.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
