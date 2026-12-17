# CLAUDE.md

Take-home for Destila: a **Plan Readiness Score**. How much of a month's final production plan a kitchen-appliance factory will build on time, and what to chase first to raise it. "Today" in the data is **2026-12-15**.

## Key rules

- **Never commit `data/`.** The take-home data must not be published. It is in `.gitignore`; check `git status` before every commit.
- **The engine is pure.** `lib/engine/` never imports the database, Next.js or Node I/O. It takes `EngineData` (plain rows) and returns plain results. Database access lives in `lib/db/`, caching in `lib/server/`.
- **As-of discipline.** On date D the engine may use only events dated before D (and snapshots dated ≤ D). Never read current-state columns (`status`, `received_qty`, …). The as-of test in `tests/engine/engine.test.ts` must stay green.
- **Fairness.** Score against the month's final plan version. Re-planning must never raise a month's score.
- **Calibration is learned, never tuned on a test month.** Build lag and on-time rate come from builds before the as-of date (priors = October's values). October trains; November and 1-14 Dec test (D-031). Re-run `npm run backtest` after any engine change.
- **Totals add up.** Parent = sum of children, at every level. Ranges come from summed runs, never from added percentiles.
- **Deterministic.** Seeded random streams per (seed, run, item). Do not use `Math.random` in the engine.
- **No silent data changes.** Every exclusion, fix or flag in the loader writes a `data_issues` row (`lib/data/rules.ts`).
- **Next.js 16 with `cacheComponents`.** Route handlers that read the database call `await connection()`; `export const dynamic` is not allowed. `next build` must pass with no database. Next's own docs are in `node_modules/next/dist/docs/`.
- **Stack is fixed:** Next 16 App Router, React 19, TS strict, Tailwind v4, shadcn/ui, Postgres 16 (Docker), Drizzle, Vitest. Ask before installing anything outside npm/docker.
- Every non-obvious choice gets a `docs/DECISIONS.md` entry (D-0xx: decision, why with numbers, alternatives, impact). Every engine number goes in `docs/01_PARAMETERS.md`.

## Commands

```bash
npm run db:setup                                        # migrate + load and clean the CSVs (idempotent)
npm run db:check                                        # row counts, built per month, issues
npm run score -- --asOf 2026-12-15 --month 2026-12      # score, range, greedy 10-step action plan (--single: single gains)
npm run score -- --asOf 2026-11-01 --month 2026-11      # same, plus predicted vs what November really built
npm run backtest                                        # every table in docs/03_BACKTEST.md, from scratch (~16 s)
npm run score -- --source csv ...                       # same, straight from data/ (no database)
npm test                                                # Vitest (golden real-data tests skip without data/)
npm run typecheck && npm run lint && npm run build      # before committing
```

No Docker on this machine: `.env` uses `DATABASE_URL=pglite://./.pglite`. Reviewers use `docker compose up --build`.

## Folder map

```
app/api/
  score/route.ts            GET  ?asOf&month          score tree + views + plan lines
  plan-line/[id]/route.ts   GET  ?asOf[&month]        one line: parts > POs > suppliers
  chase/route.ts            GET  ?asOf&month&limit    ranked actions
  what-if/route.ts          POST {asOf, month, overrides}
lib/
  engine/                   PURE score engine
    index.ts                prepare() / scoreOf() / planLineDetail(); re-exports chaseList, whatIf
    asOf.ts                 snapshot as known on a date: plan lines + FIFO builds, open POs, QC queue, stock model
    suppliers.ts            learned behaviour: delays (Kaplan-Meier, shrinkage), approval, QC, splits, rejects, rho
    simulate.ts             Monte Carlo per order + allocation (min over BOM parts)
    aggregate.ts            plan line > product > order > day > month; ranges from summed runs
    explain.ts              plain-English reasons
    execution.ts            learned build lag + on-time rate (from builds before the as-of date)
    chase.ts                greedy action plan (chasePlan) + single gains (chaseList); owners
    backtest.ts             back-test harness: truth, reliability, coverage (scripts/backtest.ts)
    whatIf.ts               overrides -> scenario -> delta
    dist.ts rng.ts dates.ts params.ts types.ts
  data/                     CSV -> clean rows + data_issues (pure); engine-input.ts maps them to EngineData
  db/                       Drizzle schema, client (Postgres or PGlite), engine-data.ts (DB -> EngineData)
  server/                   server-only: engine-cache.ts (data + LRU of prepared scores), http.ts (zod, errors)
scripts/                    migrate, seed, db-check, score (CLI), backtest
drizzle/                    SQL migrations
tests/data/                 cleaning-rule tests
tests/engine/               engine fixture tests (fixture.ts), calibration, chase plan + golden.test.ts on real data
docs/                       01_PARAMETERS, 02_DATA_NOTES, 03_BACKTEST, DECISIONS, CHANGELOG, PHASE_n_REPORT
data/                       take-home CSVs. NOT in git
```
