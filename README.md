# Destila · Plan Readiness Score

A kitchen-appliance factory plans what to build each day. This app answers two questions for the month's final plan: **how much of it will really be built on time**, and **what to chase first to raise that**. It reads the factory's orders, plan, purchase orders, receipts, quality checks and builds as they were known on a chosen date, works out every plan line's chance of being built on time from how each supplier really behaves, and turns that into one number, the reasons behind it, and a short, owned action plan. "Today" in the data is 15 December 2026.

**December, as of 15 Dec: about 25% of the plan will be built on time (24.6%, likely 23–27%).** That is about 6,150 of 24,950 planned units, and ₹17.1 crore of the plan's ₹22.8 crore is not expected on time. Five actions, starting with "Chase Sunrise Glass Works to ship PO-4827 now", take it to 30.9%.

| Month overview | Problems inbox |
|---|---|
| ![Today: 24.6% on time in the readiness ring, the month as a calendar, what to do first](docs/screenshots/01-month-overview.png) | ![Problems inbox: ₹34.8 crore waiting on 518 part problems](docs/screenshots/06-inbox-overview.png) |
| **Drill-down to the part** | **Suppliers** |
| ![A plan line: about 0 of 50 on time, held back by the induction glass top on PO-4858, 65 days overdue](docs/screenshots/02-drilldown-parts-po.png) | ![Suppliers, worst first: 16% of deliveries arrive by the promised date](docs/screenshots/08-suppliers.png) |

---

## Run it

You need the take-home `data/` folder (with `tables/` and `bonus/` inside). It is **not in git**, on purpose: the data must not be published. Put it in the project root, next to `docker-compose.yml`.

### With Docker (recommended)

```bash
docker compose up --build
```

Docker Desktop (or another Docker engine) must be running. Wait for this line, about 3 minutes the first time (most of it is building the image) and under a minute after that:

```
 Ready: open http://localhost:3000
```

It starts Postgres 16, applies the migrations, loads and cleans the CSVs (865 data problems found, each logged), works out December's score, action plan, back-tests and score trend (about 25 s), then says Ready, so every first page opens at once. Every start reloads the CSVs, so it is always safe to run again. To start from an empty database: `docker compose down -v`.

- **Ports:** the app is on 3000, Postgres on 5432. If either is taken: `APP_PORT=3001 DB_PORT=5433 docker compose up --build` (PowerShell: `$env:APP_PORT=3001; $env:DB_PORT=5433; docker compose up --build`).
- **No `data/` folder?** The app container stops at once and says how to fix it.

### Without Docker

Needs **Node 24** or newer. No database server needed: PGlite (Postgres compiled to WebAssembly, installed by npm) keeps the database in a `.pglite/` folder.

```bash
npm install
```

npm may warn that it skipped an install script (`allow-scripts ... esbuild`). Nothing needs approving: the app and the scripts work without it.

Create a file named `.env` in the project root with these two lines:

```
DATABASE_URL=pglite://./.pglite
DATA_DIR=./data
```

(Or copy `.env.example` to `.env`, which points at a local Postgres instead, e.g. `docker compose up db`.)

```bash
npm run db:setup     # migrate, then load and clean the CSVs (about 20 s; ends with "865 issues written to data_issues.")
npm run dev          # http://localhost:3000 (the first page takes about 30 s while December's score is worked out)
```

PGlite lets one process open the database at a time: stop `npm run dev` before `npm run db:setup`, `npm run score` or `npm run backtest`, or add `--source csv` to the last two to read `data/` directly.

---

## What the score means

1. **One number per month:** the share of the month's final plan (in units) expected to be built on or before its planned day.
2. **Per plan line,** a line is built on time only if every part it needs is in stock, received and passed quality check in time; the line is held back by its latest part.
3. **"In time" is learned from history:** each supplier's real delays, approval waits, quality-check times, split deliveries and rejects, from data before the as-of date only.
4. **It is a chance, not a yes or no:** 500 simulated months give the likely range (23–27% for December). Totals are always sums of the same runs, so every level adds up.
5. **The action plan** picks, one at a time, the action that adds the most units on time given the steps above it, and names who does it and by when.

## The screens

| Screen | What it answers |
|---|---|
| **Overview** `/` | The month's score in one sentence, built / expected / at risk / lost, why it is low (each cause with its answer), a calendar of build days and what to do first. Click anything to drill down: day → order → product → parts → PO → supplier. |
| **Action plan** `/actions` | "Do these 5: December goes from 24.6% to 30.9%": a staircase, then each step with its owner, gain and act-by date. Filter by person. |
| **What-if** `/what-if` | Change a part's arrival, a PO's approval or a quality check, and see the new score and the orders that gain. |
| **Suppliers** `/suppliers` | Every supplier, worst first: deliveries, typical delay, share on promise, open and overdue lines, and the delay the score expects. A row opens its open POs. |
| **Problems inbox** `/inbox` | The company's own export of 518 part problems: by customer, owner, stage and severity, a filterable list, and "My work" for a buyer with who to call first. Values counted once (adding rows would say ₹179.7 crore; it is ₹34.8 crore). |
| **How the score works** `/how-it-works` | The method in plain words, the back-test and the reliability chart. |
| **Data quality** `/data-quality` | 865 data problems found and handled, by type, with what was done about each. |

Every view is a URL (month, as-of date, drill level, filters), so any screen can be shared. **Ctrl K** (or the search box in the top bar) finds a PO, order, part, supplier or customer from any screen. The app opens in a dark theme; the sun/moon button switches to a light **Presentation** theme for projectors and calls.

## Back-test

Calibrated on October only, the score as of 1 November said **35.9%; 34.4% was built on time in November** (+1.4 points), and 25.7% vs 25.0% for 1–14 December. The real result fell inside the likely range every time. Details: [docs/03_BACKTEST.md](docs/03_BACKTEST.md).

---

## Architecture

```
data/*.csv ──► lib/data (clean, pure) ──► Postgres / PGlite (tables + data_issues)   npm run db:setup
                                               │
                                     lib/db/engine-data.ts  (rows ──► EngineData)
                                               │
          lib/engine (pure: as-of snapshot ► supplier behaviour ► simulation ► totals ► reasons ► action plan)
                                               │
                    lib/server (cache, pre-warm) ──► server components (app/*) and API routes (app/api/*)
```

- **The engine is pure TypeScript:** no database, no Next.js, no I/O. It takes plain rows and an as-of date and only uses events dated before it. A test adds future rows and checks that nothing changes.
- **Nothing is changed silently:** every exclusion, fix or flag in the loader writes a `data_issues` row.
- **Deterministic:** seeded random streams per run and item, so the same inputs always give the same numbers.

```
app/            screens: / (overview + drill-down), actions/, what-if/, inbox/, suppliers/, how-it-works/, data-quality/
app/api/        score, score/trend, plan-line/[id], chase, what-if, po/[id], backtest, data-issues, inbox, search
components/     one folder per screen + app/ (shared) + ui/ (shadcn on Base UI)
lib/data/       CSV -> clean rows + data_issues (rules.ts is the rule book)
lib/db/         Drizzle schema, client (Postgres or PGlite), DB -> engine input
lib/engine/     the score engine (pure)
lib/inbox/      the inbox model (pure): count-once totals, filters, tree, urgency, call-first
lib/server/     server-only cache, pre-warm, request helpers
lib/ui/         formatting (totals that add up), plain-words glossary, URL helpers
scripts/        migrate, seed, db-check, score (CLI), backtest
tests/          Vitest: data rules, engine, inbox, UI helpers
e2e/            Playwright: smoke, totals, drill-down, inbox, review fixes, v3 (search, suppliers), axe, screenshots
docker/         container start-up script
```

Stack: Next.js 16 (App Router), React 19, TypeScript strict, Tailwind v4, shadcn/ui, Drizzle, Postgres 16 (or PGlite), Vitest, Playwright.

## Tests

```bash
npm test                                  # 135 unit tests (Vitest); the real-data ones skip without data/
npm run e2e                               # 91 browser tests (Playwright, incl. axe on 24 views); starts the dev server if none is running
PW_CHANNEL=chrome npm run e2e             # same, with your installed Chrome (else run: npx playwright install chromium)
E2E_BASE_URL=http://localhost:3000 npm run e2e   # against an app already running, e.g. the Docker one
npm run backtest                          # every back-test table, from scratch (about 20 s)
npm run typecheck && npm run lint && npm run build   # the build needs no database
```

The e2e tests check each screen loads with its sentence, that totals add up on screen (month = ring = calendar days), the drill-down and Back, keyboard focus, the inbox's filters, search, URL state and count-once totals, and they re-take the screenshots in `docs/screenshots/`.

Other commands: `npm run db:check` (row counts and issues), `npm run score -- --asOf 2026-12-15 --month 2026-12` (score, range and action plan in the terminal; for a past month it also prints what was really built).

## Docs

| Doc | What is in it |
|---|---|
| [01_PARAMETERS.md](docs/01_PARAMETERS.md) | Every number the score uses: what, why, how it is learned, from which data; and what was tried and dropped |
| [02_DATA_NOTES.md](docs/02_DATA_NOTES.md) | Every data problem: what, where, what was done |
| [03_BACKTEST.md](docs/03_BACKTEST.md) | The back-test and calibration, table by table |
| [DECISIONS.md](docs/DECISIONS.md) | Every non-obvious choice: decision, why (with numbers), alternatives, impact |
| [CHANGELOG.md](docs/CHANGELOG.md) | What each phase added |
| [PHASE_1 … 6_REPORT.md](docs/PHASE_6_REPORT.md) | One report per phase |
| [design-v3/DESIGN.md](docs/design-v3/DESIGN.md), [ACCESSIBILITY.md](docs/ACCESSIBILITY.md) | The approved visual design (v3; earlier directions: UI_DIRECTION.md, UI_DIRECTION_V2.md); the WCAG 2.1 AA audits |
| [UI_V3_REPORT.md](docs/UI_V3_REPORT.md), [AUDIT_REPORT.md](docs/AUDIT_REPORT.md) | The current UI, screen by screen; the final pre-submission audit |
| [VIDEO_SCRIPT.md](docs/VIDEO_SCRIPT.md) | The 5-minute walkthrough |

## How this was built

- **In phases, with AI.** Claude (chat) did planning, architecture, design mockups, each phase's prompt, and a review of every phase against the raw CSVs. Claude Code (this repo's sessions, see [CLAUDE.md](CLAUDE.md)) wrote the code, tests and docs.
- **I set the direction,** made the decisions and approved every phase before the next one started.
- **Where the AI was wrong and how it was caught** is in [DECISIONS.md](docs/DECISIONS.md): for example D-002 (repeated builds are real), D-009 (parts on one PO do not arrive on the "same truck") and D-029 (chase lead time).

## Known limits

- **About 1.5 test months.** The November error (+1.4 points) is within one month's noise; what the back-test shows is that the steady optimism is gone.
- **Build pace is factory-wide,** not per product family: there is too little history per family.
- **"Chase now" assumes the supplier has the goods.** Nothing in the data records what a chase achieved.
- **Plan versions and cancellations have no dates,** so they are taken as known on every back-test date.
- **The inbox is the company's export, shown as it is;** it is not an input to the score and can differ from it (how: [02_DATA_NOTES.md §20](docs/02_DATA_NOTES.md)).
- **Built for a desktop or projector** (dark theme, plus a light Presentation theme); no phone layout; no real screen-reader pass (checked from the DOM and with axe).

## What I would do next

- Learn per product family and per supplier season as more months arrive, and re-run the back-test every month.
- Record what each chase achieved, so "ships now" is learned instead of assumed.
- Put line capacity into the what-if and the action plan (it is only in the back-test today).
- Feed the inbox's stages back into the score as a cross-check, and flag where the two disagree.
- A phone layout for buyers on the floor.

---

Built by K S Phanindra for the Destila Full Stack Engineer take-home, December 2026. All rights reserved. The take-home data is not included and must not be published.
