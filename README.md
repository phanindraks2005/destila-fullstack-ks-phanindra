# Destila · Plan Readiness Score

How much of this month's production plan can really be built on time, and what to chase first to raise it.

> Status: **Phase 1, foundation.** Project setup, Postgres schema, and a CSV loader that cleans the data and logs every problem it finds.
> The score engine and screens come next.

## Run it

### With Docker (recommended)

1. Put the take-home `data/` folder (with `tables/` and `bonus/`) in the project root. It is **not** in git.
2. Start everything:

   ```bash
   docker compose up --build
   ```

   This starts Postgres 16, applies migrations, loads and cleans the CSVs, and serves the app at http://localhost:3000.
   If port 5432 or 3000 is taken, use `DB_PORT=5433 APP_PORT=3001 docker compose up`.

### Without Docker

Needs Node 24+. Uses a local Postgres, or PGlite (Postgres compiled to WASM, installed by npm) if you have none.

```bash
npm install
cp .env.example .env        # then edit DATABASE_URL (postgres://... or pglite://./.pglite)
npm run db:setup            # migrate + seed
npm run dev                 # http://localhost:3000
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run db:migrate` | Apply SQL migrations in `drizzle/` |
| `npm run db:seed` | Read the CSVs, clean them, reload all tables and `data_issues` (idempotent) |
| `npm run db:setup` | Both of the above |
| `npm run db:check` | Print row counts, built qty per month, issues per table |
| `npm run db:generate` | Generate a new migration after changing `lib/db/schema.ts` |
| `npm test` | Vitest (cleaning rules; the score maths later) |
| `npm run typecheck` | TypeScript strict check |

## Where things are

```
lib/db/schema.ts     Postgres schema (Drizzle), one table per CSV + data_issues + load_stats
lib/db/client.ts     DB connection (node-postgres, or PGlite for pglite:// URLs)
lib/data/            CSV -> clean rows + issues. Pure functions, no DB access
  rules.ts           the rule book: every check, its severity and description
  clean.ts           the pipeline: which rule runs on which table, and what it does
scripts/             migrate, seed, db-check
tests/data/          Vitest tests for the cleaning rules
docs/                data notes and phase reports
```

## Data handling

Every problem found in the CSVs is written to the `data_issues` table with the rule that found it, the row, and the action taken. Nothing is dropped or changed silently.
See [docs/02_DATA_NOTES.md](docs/02_DATA_NOTES.md).
