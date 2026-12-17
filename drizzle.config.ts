import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// `drizzle-kit generate` only needs the schema; `push`/`studio` need a real Postgres URL.
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  casing: "snake_case",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://destila:destila@localhost:5432/destila",
  },
});
