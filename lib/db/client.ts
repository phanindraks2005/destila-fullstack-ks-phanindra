/**
 * Database connection.
 *
 * DATABASE_URL decides the driver:
 *  - postgres://...   -> real Postgres via node-postgres (Docker, normal use)
 *  - pglite://<dir>   -> PGlite (Postgres compiled to WASM, from npm), stored in <dir>.
 *                        A no-Docker fallback for machines without Postgres. Same SQL,
 *                        same migrations; only the driver differs.
 */
import "dotenv/config";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = ReturnType<typeof drizzlePg<typeof schema>>;

export interface DbHandle {
  db: Db;
  kind: "postgres" | "pglite";
  /** Apply the SQL migrations in ./drizzle. */
  migrate: (migrationsFolder: string) => Promise<void>;
  close: () => Promise<void>;
}

export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env (or run `docker compose up`).",
    );
  }
  return url;
}

export async function connect(url: string = databaseUrl()): Promise<DbHandle> {
  if (url.startsWith("pglite://")) {
    // Imported lazily so the normal Postgres path never loads the WASM build.
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const client = new PGlite(url.slice("pglite://".length));
    const db = drizzle({ client, schema, casing: "snake_case" });
    return {
      // Both drivers expose the same query builder; the cast only unifies the type.
      db: db as unknown as Db,
      kind: "pglite",
      migrate: (folder) => migrate(db, { migrationsFolder: folder }),
      close: () => client.close(),
    };
  }

  const pool = new Pool({ connectionString: url });
  const db = drizzlePg({ client: pool, schema, casing: "snake_case" });
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  return {
    db,
    kind: "postgres",
    migrate: (folder) => migrate(db, { migrationsFolder: folder }),
    close: () => pool.end(),
  };
}
