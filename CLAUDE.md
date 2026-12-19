# CLAUDE.md

**Status: v1.2 = UI v3 (parts 1 and 2) merged into master: the approved design in docs/design-v3/ on every screen, plus Ctrl K search and the Suppliers screen (presentation only; engine numbers unchanged; docs/UI_V3_REPORT.md). v1.2.1 = v1.2 + the final audit's doc fixes (docs/AUDIT_REPORT.md, D-078 to D-081). v1.2.2 = seven approved audit fixes (D-082; the rest deferred, D-083); the code is frozen for submission. v1.0 is the original submission.** Take-home for Destila: a **Plan Readiness Score**. How much of a month's final production plan a kitchen-appliance factory will build on time, and what to chase first to raise it. "Today" in the data is **2026-12-15**.

## Key rules

- **Never commit `data/`.** The take-home data must not be published. It is in `.gitignore`; check `git status` before every commit. The code zip is `git archive` of a commit, never a zip of the folder (D-054).
- **Shell scripts stay LF.** `.gitattributes` forces `*.sh eol=lf`; the image also strips CRLF from `docker/entrypoint.sh`. Python edits on Windows write CRLF unless `newline="\n"`.
- **Process caches live on `globalThis`** (`processStore()` in `lib/server/store.ts`): `instrumentation.ts` is a separate bundle, so a module-level cache would not be shared with the pages (D-082).
- **The engine is pure.** `lib/engine/` never imports the database, Next.js or Node I/O. It takes `EngineData` (plain rows) and returns plain results. Database access lives in `lib/db/`, caching in `lib/server/`.
- **As-of discipline.** On date D the engine may use only events dated before D (and snapshots dated ≤ D). Never read current-state columns (`status`, `received_qty`, …). The as-of test in `tests/engine/engine.test.ts` must stay green.
- **Fairness.** Score against the month's final plan version. Re-planning must never raise a month's score.
- **Calibration is learned, never tuned on a test month.** Build lag and on-time rate come from builds before the as-of date (priors = October's values). October trains; November and 1-14 Dec test (D-031). Re-run `npm run backtest` after any engine change.
- **Totals add up.** Parent = sum of children, at every level. Ranges come from summed runs, never from added percentiles.
- **Inbox: count once.** `value_chain_inbox` repeats `value_at_risk` per product build (`so_id|fg_code|build_date`) and `so_value` per order. Every inbox money total counts each product once and each order once, through `totals()` in `lib/inbox/model.ts`; an empty value is "value unknown", never 0 (D-046, docs/02_DATA_NOTES.md §20).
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
npm run backtest                                        # every table in docs/03_BACKTEST.md, from scratch (~20 s)
npm run score -- --source csv ...                       # same, straight from data/ (no database)
npm test                                                # Vitest; needs data/ (without it 4 test files fail to load, 94 tests pass)
npm run dev                                             # the screens at http://localhost:3000 (pre-warms December at start)
npm run e2e                                             # Playwright: smoke per screen, totals add up, drill/Back, screenshots
PW_CHANNEL=chrome npm run e2e                           # same, with the installed Chrome (else: npx playwright install chromium)
E2E_BASE_URL=http://localhost:3001 npm run e2e          # against another server, e.g. `next start -p 3001` on a fresh database (D-051)
npm run typecheck && npm run lint && npm run build      # before committing
```

Local dev uses PGlite: `.env` has `DATABASE_URL=pglite://./.pglite`. Docker Desktop is installed per user (CLI: `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin\docker.exe`, not on the Bash PATH); start Docker Desktop first.
Reviewers use `docker compose up --build`: it stops with a clear message if `data/tables` is missing, and prints `Ready: open http://localhost:3000` once December's score is warm (D-053). Port 3000 must be free (stop `npm run dev`), or set `APP_PORT`.
PGlite allows one process: stop the dev server before `npm run backtest`/`score` from the database, or use `--source csv`.

## UI rules (Phase 4)

- **Plain words only.** Never on screen: P10/P90, Monte Carlo, survival, binding part, quantile. Use the glossary in `lib/ui/copy.ts` (D-035). The smoke test checks it.
- **One huge number and one sentence per screen.** The sentence is the 10-second takeaway (docs/PHASE_4_REPORT.md).
- **Totals add up on screen.** Use `apportion()` for any displayed column that has a total (D-039). `e2e/totals.spec.ts` must stay green.
- **Drill state is in the URL** (`day`, `order`, `line`, `po`, and `part` to point at one part of a line), changed with `history.pushState`; always keep `month` and `asOf` (D-037, D-050).
- **No cause without an answer:** each cause in "Why it's low" shows its plan step, "assumed in the score", or why there is none (`lib/ui/why-answer.ts`, D-044). Long text is clamped with "Show more" (`components/app/expandable.tsx`), never cut off.
- **Two "call first" answers are both shown:** My work puts our plan's top action for the person under Call first, with why they can differ (`lib/inbox/score-action.ts`, D-052).
- **Inbox state is in the URL** (`mode=work`, repeatable `customer`, `owner`, `stage`, `severity`, `vendor`, `cause`, and `q`), mirrored in local state with a `popstate` listener (D-051).
- **Server components read data** (`lib/server/views.ts`); client components only for interaction, through the typed client `lib/ui/api.ts`. Errors are plain sentences, never a stack trace.
- **Colour is never the only signal**: status = icon + word + colour (no pill); marks are labelled with words and numbers. No hatching or stripes: solid fills, faint = same colour at lower opacity (D-071; an e2e test checks six screens). Tokens live in `app/globals.css`; contrast is in `docs/ACCESSIBILITY.md`.
- **Keyboard:** focus never falls back to the page after an action (D-042). Respect reduced motion (Recharts `isAnimationActive="auto"`).
- **Two themes (D-055, v3 tokens D-064):** dark is `:root`, Presentation (light) is `html[data-theme="presentation"]`. All colours are tokens in `app/globals.css` (primitives `--d-*`/`--l-*` → semantic → Tailwind): `bg-background`, `bg-strip`, `bg-raised` (tile), `bg-nav-active`, `border-border` (hairline), `border-input` (control), `text-muted-foreground` (text-2), `text-faint` (text-3), `text-good`, `text-urgent`, `bg-seg-*`. Never raw hex in components; check both themes for any new colour pair. Text in a status colour uses the `text-*` tokens (darker light-theme steps, D-069), never the `seg-*` mark colours.
- **v3 look (docs/design-v3/DESIGN.md, D-065):** no shadows, glows, gradients or blur; no emoji or text glyphs as icons (lucide, arrows too); lime means only "good / do this" (focus rings are the text colour); panels only where they group, the hero has no card (`Card` is the 14 px hairline panel); notes and states are one line with a 16 px icon, never a box (D-077). Archivo (`font-sans`, big numbers `.num-hero`/`.headline-v3`), JetBrains Mono labels (`.mono-label` 12 px, `.mono-label-sm` 11 px); radius 8 controls/tiles, 12 strip, 14 panels.
- **Overview (v3):** the ring's arcs carry `data-testid="ring-seg"`, `data-seg` and `data-units`; e2e totals read them (a missing arc = 0). The needs-attention rules are pure in `lib/ui/attention.ts` (D-068); the brief text in `lib/ui/brief.ts` (D-070); the trend in `lib/ui/trend.ts` + `lib/server/trend.ts` (D-067).
- **Buttons are named by what they show** (WCAG 2.5.3): axe's label-in-name check wants the visible text word for word inside an `aria-label`. For buttons with several visible parts, drop the `aria-label` and add the extra words as `sr-only` spans in place (the inbox's stage, owner, customer, severity and Call first buttons). Put `{" "}` between adjacent text spans.
- **Search (D-073):** Ctrl K / Cmd K or the top-bar box; `GET /api/search` builds one index per (asOf, month), cached; pure ranking and grouping in `lib/ui/search.ts`. Results open the drill-down (`po`, `order`, `line` + `part`), `/suppliers?vendor=` or the inbox.
- **Suppliers (D-072):** pure `lib/engine/scorecard.ts` (from receipts and POs before the date only), served by `lib/server/suppliers.ts`; the open supplier is `?vendor=` in the URL.

## Folder map

```
app/
  page.tsx                  Month overview (/?month&asOf[&day&order&line&po] opens the drill-down)
  actions/                  Action plan (/actions[?owner=])
  what-if/                  What-if screen (/what-if[?kind&po&part&order&product&date])
  inbox/                    Problems inbox (/inbox[?mode=work&owner&customer&stage&severity&vendor&cause&q])
  how-it-works/             How the score works + back-test + reliability chart
  data-quality/             data_issues by type (/data-quality[?type=])
  suppliers/                supplier scorecards (/suppliers[?vendor=]), worst first; a row opens its open POs
  layout.tsx header in components/app; error.tsx, not-found.tsx (plain messages)
app/api/
  score/route.ts            GET  ?asOf&month          score tree + views + plan lines
  score/trend/route.ts      GET  ?asOf&month          the month's score and range as known each day to asOf (cached, pre-warmed)
  plan-line/[id]/route.ts   GET  ?asOf[&month]        one line: parts > POs > suppliers
  chase/route.ts            GET  ?asOf&month&limit    ranked actions
  what-if/route.ts          POST {asOf, month, overrides}
  po/[id]/route.ts          GET  ?asOf[&month]        one PO: lines, receipts, expected arrival, supplier record
  backtest/route.ts         GET                       the three back-tests (Oct train, Nov and 1-14 Dec test)
  data-issues/route.ts      GET  [?type]              loader issues, grouped
  inbox/route.ts            GET  [?filters&mode&q]    inbox rows, totals counted once, facet counts, call-first
  search/route.ts           GET  ?q&asOf&month        Ctrl K results, grouped, one fact each
components/
  app/                      sidebar + top bar (header), search-palette (Ctrl K), card, score-ring (what-if), theme hooks, count-up, plan-bar, status, states
  overview/ drill/ actions/ whatif/ method/ inbox/ suppliers/   one folder per screen; drill/ = side panel, parts strip, PO level + timeline;
                            overview/ = readiness (ring + calendar + order list), attention-strip, score-trend, do-first,
                            copy-brief, day-table, why-low; actions/staircase; inbox/ = inbox-screen (overview + My work), my-work, filter-bar, tree
  ui/                       shadcn (Base UI) primitives
instrumentation.ts          pre-warms December's score, plan and back-tests at server start (D-038)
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
    po.ts                   poDetail(): one PO as known on the as-of date + supplier record
    scorecard.ts            supplierBoard() / openLines(): supplier scorecards as of a date
    dist.ts rng.ts dates.ts params.ts types.ts
  data/                     CSV -> clean rows + data_issues (pure); engine-input.ts maps them to EngineData
  db/                       Drizzle schema, client (Postgres or PGlite), engine-data.ts (DB -> EngineData)
  server/                   server-only: engine-cache.ts (data + LRU of prepared scores, plan, back-tests, issues),
                            http.ts (zod, errors), views.ts (page data, needs-attention input, plain error messages),
                            inbox.ts (inbox rows), trend.ts (score per day, cached per point), search.ts (Ctrl K index),
                            suppliers.ts (scorecards + open POs per supplier)
  inbox/                    PURE inbox model: model.ts (count-once totals, filters, facets, tree, urgency, call-first), url.ts,
                            summary.ts (stages in three phases, the lead sentence, owners),
                            score-action.ts (our plan's top action per person, for My work)
  ui/                       pure UI helpers: format (apportion), copy (glossary), overview (ring segments, headline), attention,
                            brief, trend, parts, params, why-answer, search (ranking, groups), api client, theme-script
scripts/                    migrate, seed, db-check, score (CLI), backtest
drizzle/                    SQL migrations
tests/data/                 cleaning-rule tests
tests/engine/               engine fixture tests (fixture.ts), calibration, chase plan + golden.test.ts on real data
tests/inbox/ tests/ui/      inbox model (fixtures + real data), cause answers
e2e/                        Playwright: smoke, totals, drill, inbox, review-fixes, overview-v3, v3-part2 (search, suppliers,
                            why-low, no stripes), a11y (axe, 24 views, both themes), screenshots (docs/screenshots/v3/{dark,presentation},
                            + 1280 x 800 Overview; the dark set also refreshes the README's docs/screenshots/01-09)
docker/entrypoint.sh        container start-up: data check -> migrate -> seed -> serve -> "Ready"
docs/                       01_PARAMETERS, 02_DATA_NOTES, 03_BACKTEST, DECISIONS, CHANGELOG, AUDIT_REPORT, PHASE_n_REPORT (1-6), VIDEO_SCRIPT,
                            UI_DIRECTION (+ _V2), UI_V2_REPORT, UI_V3_REPORT, ACCESSIBILITY, design-v3/ (approved mocks + DESIGN.md),
                            screenshots/ (+ v2/before, v2/after/{dark,presentation}, v3/{dark,presentation})
data/                       take-home CSVs. NOT in git
```
