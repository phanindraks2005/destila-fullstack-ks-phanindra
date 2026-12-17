# Destila · Plan Readiness Score

How much of this month's production plan can really be built on time, and what to chase first to raise it.

> Status: **Phase 3, back-test and calibration.** Data loader (Phase 1), score engine, action plan, what-if, API and CLI (Phase 2),
> calibrated on October and tested on November and December (Phase 3). Screens come next.
> See [docs/PHASE_3_REPORT.md](docs/PHASE_3_REPORT.md) and [docs/03_BACKTEST.md](docs/03_BACKTEST.md).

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
| `npm run score -- --asOf 2026-12-15 --month 2026-12` | Print the score, its P10-P90 range and the 10-step action plan with the cumulative score (`--single` for single-action gains; `--source csv` to run straight from `data/` with no database). For a past month it also prints predicted vs actual. |
| `npm run backtest` | Reproduce every table in [docs/03_BACKTEST.md](docs/03_BACKTEST.md) from scratch (fixed seed, ~16 s; `--source csv` works too) |
| `npm test` | Vitest: cleaning rules and the score engine (the real-data test skips when `data/` is absent) |
| `npm run typecheck` | TypeScript strict check |

## Where things are

```
lib/db/schema.ts     Postgres schema (Drizzle), one table per CSV + data_issues + load_stats
lib/db/client.ts     DB connection (node-postgres, or PGlite for pglite:// URLs)
lib/db/engine-data.ts  DB rows -> engine input
lib/data/            CSV -> clean rows + issues. Pure functions, no DB access
  rules.ts           the rule book: every check, its severity and description
  clean.ts           the pipeline: which rule runs on which table, and what it does
lib/engine/          the score engine. Pure TypeScript, no DB, no Next.js
lib/server/          server-only caching + API request helpers
app/api/             score, plan-line, chase, what-if route handlers
scripts/             migrate, seed, db-check, score (CLI), backtest
tests/data/          Vitest tests for the cleaning rules
tests/engine/        Vitest tests for the engine (fixtures + a golden real-data test)
docs/                data notes and phase reports
```

## API

All routes read the database at request time (never at build time) and cache results per as-of date and month.

| Route | Returns |
| --- | --- |
| `GET /api/score?asOf=2026-12-15&month=2026-12` | Score tree month > day > order > product, views by order / product / customer, every plan line with reasons |
| `GET /api/plan-line/PL-00700?asOf=2026-12-15` | One plan line: parts, POs, suppliers and why it is short |
| `GET /api/chase?asOf=2026-12-15&month=2026-12&limit=10` | The action plan: each action's gain given the ones above it, and the score after doing 1..n (adds up exactly), with owner and deadline. `&mode=single` ranks each action on its own |
| `POST /api/what-if` `{ "asOf", "month", "overrides": [...] }` | Score before / after the overrides, change per order |

## Data handling

Every problem found in the CSVs is written to the `data_issues` table with the rule that found it, the row, and the action taken. Nothing is dropped or changed silently.
See [docs/02_DATA_NOTES.md](docs/02_DATA_NOTES.md).
