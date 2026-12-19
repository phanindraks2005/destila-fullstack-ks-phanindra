# Changelog

## Docs and repo polish (v1.2.3)

No code changed: `app/`, `components/`, `lib/`, `scripts/`, `tests/`, `e2e/`, `drizzle/` and `docker/` are identical to v1.2.2 (D-084).

- **Docs:** `npm test` needs `data/` (the README said those tests skip without it); the checks line works on a fresh clone; a shorter README opening; history notes on the phase reports and the UI v1 and v2 docs; stale branch and line-ending statements corrected; personal to-do items and local paths removed from two reports.
- **Repo:** `package.json` has the release version and a description; five unused starter icons deleted from `public/`; `.gitignore` also covers local tool config, CSVs and zips.

## Approved audit fixes (v1.2.2)

Seven of the audit's findings, approved by the owner (D-082). The rest are known and deferred (D-083, listed in `docs/AUDIT_REPORT.md`). The code is frozen for submission after this.

- **Faster first pages.** The caches now live on `globalThis` (`lib/server/store.ts`), so the start-up pre-warm fills the same caches the pages read. Docker's "Ready" now waits for the whole pre-warm, about 25 s after Next starts. First loads right after Ready: Overview 8.5 s → 0.56 s, score trend 23.7 s → 0.015 s, action plan request 3.6 s → 0.03 s, back-tests 4.0 s → 0.02 s.
- **My work's Call first** shows one full-width card per row from 1,400 px, so supplier names are no longer cut to "N…". Cause: a Tailwind breakpoint-ordering trap.
- **Action plan:** "When to act" wraps instead of cutting off PO ids; its dates are 14 px; reasons say "First needed 22 Dec", not an ISO date.
- **14 px** for "N days stuck" on the inbox stage tiles and for the days in stage in My work.
- **Drill-down:** a part covered by free stock says so ("covered by free stock (46,050 pcs any order can use)"), not "0 in stock for this order".
- **Screen readers:** My work's headline has a space between its two sentences.
- **Checked:**
  - 135 unit tests pass.
  - The back-test prints the same table rows; the score and plan numbers are unchanged.
  - Typecheck, lint, and the build with no database pass.
  - `docker compose down`, then `up --build`.
  - 90 browser tests against Docker, plus a new one: the first Call first card shows its whole name at 1,440 and 1,920 px. It fails on the old layout (cards 157 px wide, every name cut).
  - Screenshots retaken from the Docker build: action plan, inbox and My work, both themes.

## Final audit (v1.2.1)

Docs and submission files only: no engine, API or UI behaviour changed. Full report: `docs/AUDIT_REPORT.md`; decisions D-078 to D-081.

- **Checked:** five plan lines and every December total against my own script on the raw CSVs (all match); the back-test from a fresh database (66 of 66 rows); 865 data issues against 02_DATA_NOTES (all 29 types documented); every screen in both themes at 1,280, 1,440 and 1,920 px; a fresh clone through Docker (179 s to Ready) and without Docker; 135 unit and 90 browser tests, typecheck, lint, build with no database; git history, GitHub and the code zip for data or secrets (none).
- **Fixed in docs:** README test counts (135 unit, 90 browser), theme (dark by default plus Presentation), Suppliers, search and the new routes; 01_PARAMETERS sensitivity numbers re-measured on the current engine (D-079); 02_DATA_NOTES §17 (`<`, not `<=`) and §18 (first-in-first-out matching); back-test run time; the UI v2 heading; DECISIONS status lines on 22 entries (16 superseded, 6 with outdated numbers or claims), 11 missing alternatives, one wrong reference (D-081).
- **Submission:** 01-03 recopied with "v1.2.1"; `08_code.zip` rebuilt from v1.2.1 without Windows line-ending conversion and checked byte for byte against git (D-080); 00_SUBMISSION and 04_AI_USAGE updated; the transcripts note lists all seven sessions.
- **Waiting for a yes (not changed):** My work's Call first cards at ≥ 1,400 px (High); the pre-warm does not reach the routes' caches (Medium); cut-off PO ids and 12-13 px dates on the action plan (Medium); five Low wording and clean-up items (D-078).

## UI v3 part 2: search, suppliers, inbox, every screen in v3 (v1.2)

Presentation and two new read-only endpoints: no engine number changed. `npm run backtest -- --source csv` reproduces all 66 table rows of `docs/03_BACKTEST.md`. Full report: `docs/UI_V3_REPORT.md` (part 2).

- **Fixes from the part 1 review:** the trend's range band is lighter in the dark theme (D-071); "Why it's low" now matches Do first: mono rank, a 4 px solid bar sized to the biggest cause, the best action as one line with its gain in lime, and a quiet line when no action can help.
- **No hatching, icon tiles or boxed callouts anywhere** (D-071, D-077); the full list is in the report.
- **Ctrl K search** (`GET /api/search`): suppliers, POs, orders, parts and customers, grouped, each with one fact ("+682 if shipped", "approve"); arrow keys and Enter open the drill-down or page; an accessible combobox in a focus-trapped dialog (D-073).
- **Suppliers:** "Promised dates are rarely kept. Plan on the real ones." 16% of PO lines arrived by their promise; typical delay 8 days domestic, 15 import; every supplier worst first with deliveries, typical delay, on-promise share, open and overdue lines, oldest overdue and the delay the score expects; a row opens the supplier's open POs (D-072).
- **Problems inbox:** an answer-first overview ("₹34.8 crore of products are waiting on 518 part problems." and where most are stuck), severity counts, seven stages in three phases with the biggest marked, customers counted once, owner cards that open My work; My work with Call first, our plan's top action and why it differs, and a one-line urgent list (D-074). Every filter, search, URL state and count-once total is unchanged.
- **Every other screen in v3:** action plan (staircase in v3 colours, steps like Do first, "When to act" by bucket), drill-down (text breadcrumbs, one-line notes, quiet in-stock parts, restyled PO timeline), What-if (before and after rings, D-076), How the score works, Data quality; both themes. Status words lose their pills (D-075).
- **Tests:** 135 unit tests (new: scorecard, search ranking, inbox summary) and 90 end-to-end (new: search by keyboard, suppliers, inbox both modes and owner card to My work, "Why it's low" rows, no stripes on six screens, axe on 24 views). Screenshots of every screen in both themes in `docs/screenshots/v3/`; the README set is refreshed.

## UI v3 part 1: design system, shell, overview

Presentation only: no engine number changed. `npm run backtest` reproduces every table row of `docs/03_BACKTEST.md`. Built on the approved design in `docs/design-v3/`; full report with screenshots against the design: `docs/UI_V3_REPORT.md`.

- **Design system:** one token layer for both themes (near-black dark by default, warm paper "presentation" for projectors), mapped into Tailwind; Archivo with narrowed big numbers, JetBrains Mono for labels, dates and IDs; hairlines and no shadows; lime means only "good / do this" (D-064, D-065, D-069). The tokens are written down in `docs/design-v3/DESIGN.md`.
- **Shell:** a 216 px sidebar with a ring wordmark and lucide icons, including the new **Suppliers** screen (a placeholder until part 2); a top bar with the as-of date and plan in mono (the date opens a picker), a search box (opens in part 2), the month switch and an icon-only theme button (D-066).
- **Overview:**
  - **Needs attention** strip: actions due today or late, POs waiting 50+ days for approval, critical inbox problems, cancelled orders still in the plan; each links to the page that fixes it (D-068).
  - **The readiness ring:** four arcs that add up to the plan, labelled directly. Point at or tab to an arc to read it in the centre; click or press Enter to list its biggest orders (D-066).
  - **The score trend:** how this month's score moved each day since the 1st, with its likely range narrowing, from a new endpoint `GET /api/score/trend` that is cached and pre-warmed (D-067).
  - **"Five calls today lift it to 30.9%"** and **Copy today's brief** (three lines for a chat or email, D-070).
  - **The month calendar:** each day's on-time share; point at a day for what holds it back most; click to drill in.
  - **Do first:** the plan's first five steps with owner, urgency and gain.
  - Kept below the first screen: the by-day table, "Why it's low" with its answers, January's "Start now".
- **Accessibility:** 0 axe violations on ten views in both themes; contrast for every v3 pair computed; light-theme text steps for status colours (`docs/ACCESSIBILITY.md`, UI v3).
- **Tests:** 118 unit tests (+20: needs-attention rules, the brief, the trend, the ring and calendar on real data) and 75 end-to-end (+30: the v3 Overview interactions and an axe run per view and theme). Screenshots of every screen in both themes in `docs/screenshots/v3/`.

## UI v2: dark command centre (branch `ui-v2`; UI v3 was built on it, so it reached master with v1.2)

Presentation only: no engine, API or number changed. `npm run backtest` reproduces all 78 table rows of `docs/03_BACKTEST.md`; 98 unit tests pass. Full report with before/after screenshots: `docs/UI_V2_REPORT.md`.

- **Frame:** a dark theme by default and a one-click light **Presentation** theme for projectors, saved per browser (D-055). A left sidebar with icons (collapsible) and a sticky top bar with the month, the as-of date and the theme replace the top tabs (D-056). Every screen is a grid of cards (D-063).
- **Overview:** the score as a dial with the likely range on it and four tiles that add up to the plan (D-057); a month calendar heatmap (past and future days look different, today ringed, click a day to drill in) with the stacked bars as a toggle (D-058); "Why it's low" as ranked impact bars with their answers; "What to do first" as a mini staircase and the top five steps.
- **Action plan:** the staircase as a gradient area with the score at every step; a "When to act" timeline; step cards with owner initials, urgency chips, and the gain after the steps above and alone (D-060).
- **Drill-down:** breadcrumb chips, a parts strip with the part holding the line back emphasised, a PO timeline (raised → approved → promised → expected, today marked), the supplier's lateness record in a panel (D-061).
- **What-if:** before and after dials side by side, the change counted up between them, bars for the orders that gain (D-061).
- **Problems inbox:** the seven stages as a pipeline of filter buttons, owner cards, customer and severity bars, "Call first" as supplier cards with their POs; the count-once note stays under the headline (D-059).
- **How the score works, Data quality:** the same content in cards; data quality gets a tile per kind of problem with its count.
- **Motion:** cards rise in a short stagger (CSS), numbers count up, dials fill; all off with reduced motion (D-062).
- **Accessibility:** 0 axe violations on all nine views in both themes; every contrast pair computed (`docs/ACCESSIBILITY.md`, UI v2). Buttons in the calendar and the inbox are now named by their visible text (WCAG 2.5.3, the inbox bars had this gap in v1); focus outlines are full strength.
- **Tests:** 98 unit and 45 end-to-end tests pass (34 → 45: the screenshot test now takes nine views in each theme). The plan bar's numbers are read from the four tiles (`data-testid="kpi"`, `data-units`) instead of the hidden legend; no expected number changed. `next build` passes with no database.

## Phase 6 (final): Docker verified, docs, submission pack

- **Review fix, My work:** under the headline, our December score's top action for the person, linked to that step of the action plan, with one sentence on why it can name a different supplier from Call first (value waiting vs units it really gets built) (D-052).
- **Docker:** verified from scratch with `docker compose down -v` then `up --build`: 161 s to "Ready" cold (image build included), 45 s with cached layers. 865 data issues, December 24.6%, every screen and API route 200, all 34 e2e tests pass against it.
  - One clear `Ready: open http://localhost:3000` line, printed only once December's score is worked out.
  - A two-line seed summary instead of two long tables.
  - Stops at once with a boxed message if `data/` is missing.
  - A health check, a clean stop, and CRLF stripped from the start-up script in the image (D-053).
- **Fresh clone:** a clean clone plus `data/` works by the README alone, with Docker and without (npm install 84 s, `db:setup` 20 s, first page 31 s). The README now has the measured timings, a ready `.env` and PowerShell port overrides (D-054).
- **README** rewritten for reviewers: summary, December headline, two screenshots, run it, the score in five lines, screens, back-test, architecture, tests, docs, limits, next.
- **Video script:** `docs/VIDEO_SCRIPT.md`, 5 minutes with timestamps, clicks and words.
- **Tests:** 98 unit (+4) and 34 end-to-end. One read-before-render race in the e2e tests fixed (the card test now waits for the four legend items). `E2E_BASE_URL` runs them against any running app.
- **No engine change:** `npm run backtest` reproduces every table in `docs/03_BACKTEST.md` row for row.

## Phase 5: review fixes and the problems inbox

**Fixes from the Phase 4 review:**
- **"Already lost" is right now:** "Their day passed before they were built. 630 were built late." (it said they were not built).
- **Same words in the cards and the plan bar:** "Built on time", "Still to build" with its split ("3,490 expected on time, 10,810 at risk"), "Already lost".
- **Every cause in "Why it's low" has its answer:** the plan step that fixes it (linked to that step), "already assumed in the score", or why there is none. When the plan's step is for another order, the cause's own PO is named with why it is not in the plan, e.g. PO-4800 to Sunrise Glass Works would be ready about 6 Jan and is first needed on 28 Dec (D-044).
- **Action plan rows show both gains:** "+143 units on time after the steps above" and "Alone: +27", with one line on why they differ (D-045).
- **"Not ordered" says what the score assumes:** "The score assumes it is ordered today from Eastline Glass Co.: it arrives and clears quality check about 12 Jan."
- **Long text is never cut off for good:** "Show more" on action reasons, cause details and "Holding it back".

**New: Problems inbox** (`/inbox`), built from the company's value-chain export (518 part problems):
- **Overview** for the CEO: "Products worth ₹34.8 crore are waiting on 518 part problems.", then who is waiting (customers), who holds it up (owners), where it is stuck (stages in process order) and how urgent (severity). Every bar filters.
- **My work** for a buyer: pick a person; their headline ("Call Neelkanth Foam first"), **Call first** (suppliers ranked by the value they hold up, with the POs for each call) and the problems most urgent first.
- **The list:** Customer → Order → Product → Part, expand and collapse all, sticky header, arrow keys.
- **Filters:** customer, owner, stage, severity, supplier, root cause (multi-select with counts) and a search over order, product, part, PO and supplier. Active filters are chips with "Clear all". Everything is in the URL.
- **Counted once:** the export repeats each product's value on every part row and each order's value on every row. Adding rows would say ₹179.7 crore at risk and ₹627.1 crore of orders; the inbox shows ₹34.8 crore and ₹49.3 crore and says why (D-046).
- **Linked to our score:** each part links to that part in the drill-down (new `part` URL key). The screen says the inbox is the company's own export and how it differs from our score.

**Data:** two `inbox_value_repeated` issues and an `inbox_value_inconsistent` check (0 found): 865 data issues (was 863).

**Engine:** two output fields only (`ChaseAction.readyBy`, `ChasePlan.alternatives`). No number changed: `npm run score` gives the same 24.6% and the same 10 steps, so the back-test was not re-run.

**Tests:** 94 unit tests (new: inbox model on fixtures and real data, cause answers, plan alternatives) and 34 end-to-end tests (new: 6 inbox, 5 review fixes, 2 smoke, 2 screenshots).

## Phase 4: the screens

**New: six screens for the plant head**, readable on a projector. Each has one huge number and one sentence that says what it means.
- **Month overview** (`/`):
  - controls: month switch (Oct, Nov, Dec, Jan draft) and an "As of" date (default 15 Dec 2026);
  - the score, the likely range, units and ₹ not expected on time;
  - "already built on time / still possible / already lost" and one plan bar whose four parts add up;
  - "Why it's low" with the three biggest causes, and a chart per build day with today marked;
  - January (a draft plan) asks "What should we start now?".
- **Drill-down:**
  - month → day → order → product → parts → PO → supplier, in one side panel with a breadcrumb;
  - every level is in the URL, so Back closes one level and any level can be shared;
  - parts show their status in words: In stock, Waiting for quality check, On a PO, on time, On a PO, late, Not ordered, Design not approved;
  - the part holding the line back is highlighted and named in the first sentence;
  - a PO shows its dates, quantities, owner and expected arrival, plus the supplier's record as a chart.
- **Action plan** (`/actions`): "Do these 5: December goes from 24.6% to 30.9%".
  - A staircase chart, then each step with its owner, gain in units and ₹, act-by and needed-by dates, and an urgency badge.
  - A "What's mine" filter.
  - "Already assumed in the score" for POs that must be raised today.
- **What-if** (`/what-if`, and inline on any part or PO in the drill-down):
  - old score, new score, the change, and the orders that gain;
  - several changes can be combined;
  - Reset.
- **How the score works** (`/how-it-works`):
  - the method in plain words, with a diagram and the settings;
  - the back-test: "On 1 Nov the score said 35.9% of November would be built on time. 34.4% was.";
  - a reliability chart.
- **Data quality** (`/data-quality`): the 863 loader issues by type, what was done about each, and links to the rows.

**New: API routes** `GET /api/po/[id]`, `GET /api/backtest`, `GET /api/data-issues[?type]`. `GET /api/chase` uses the cached plan.

**New in the engine** (no number moved, D-041):
- `poDetail()` for the PO level.
- `actLate`, `partName`, `vendorName`, `poId` and `rmCode` on each action.
- `npm run backtest` and `npm run score` print exactly what Phase 3 printed.

**New: speed.**
- The server pre-computes December's score, its plan and the back-tests at start (`instrumentation.ts`, D-038).
- Pages show skeletons while they load.
- Drill-down levels change without a server round trip.

**New: tests.**
- `npm run e2e`: 19 Playwright tests:
  - one smoke test per screen (the headline sentence, no error, no statistics words);
  - "month total = sum of the days = the plan bar" for December, November and January;
  - a drill-down deep link; Back closing one level at a time; keyboard focus in the panel;
  - the five screenshots in `docs/screenshots/`.
- The real-data unit tests got a 120 s timeout (D-043).

**Accessibility (WCAG 2.1 AA)**, from an audit written up in [ACCESSIBILITY.md](ACCESSIBILITY.md):
- Keyboard focus goes into the drill-down and follows each level.
- The what-if forms keep focus after every action.
- Drill-down rows are real buttons, and results are read out to screen readers.
- Inputs, the today line and the supplier bars have enough contrast.
- Charts follow the reduced-motion setting.

**Changed:** `next.config.ts` sets `agentRules: false`, `experimental.agentUpgrade: false` and `devIndicators: false`, and `AGENTS.md` was removed (D-040).

## Phase 3: back-test, calibration, realistic action plan (no screens yet)

**New: a back-test.**
- The engine was run as if it were 1 Oct, 1 Nov and 1 Dec, seeing only what was known then. Its answers were compared with what the factory really built.
- `npm run backtest` prints every table, the same every time. The write-up is [03_BACKTEST.md](03_BACKTEST.md).

**Changed: the score now knows the factory is not instant.**
- Phase 2 assumed a line was built the same day its last part passed quality check. That was about 5 points too optimistic.
- Now the engine learns two things from past builds:
  - **a build lag:** the factory builds 1–3 days after parts are ready, usually 1;
  - **an on-time rate:** even with all parts in time, about 1 line in 15 misses its date.
- Both are learned only from builds before the date being scored. They were chosen on October and then tested, unchanged, on November and early December:

  | Month | Before | After | Actually built on time |
  | --- | ---: | ---: | ---: |
  | November | 39.1% | **35.9%** | 34.4% |
  | 1–14 December | 28.4% | **25.7%** | 25.0% |

- December as of 15 Dec is now **24.6%** (P10–P90 23.1%–26.6%), down from 26.2%.
- Two other ideas were tried and dropped, with numbers in 03_BACKTEST.md:
  - a daily capacity cap: the factory's best days are bigger than its biggest plan days;
  - a flat factor on every line: it fit the total but made the ranges wrong.

**Fixed: the very first days of data.** Before the first stock count (5 Oct), screws, labels, manuals and other parts nobody ever orders on a PO now count as in stock. Without this, October scored 2%.

**Changed: "chase supplier" is realistic.**
- Phase 2 assumed any supplier could deliver 2 days after a call.
- Now it is "if the supplier ships now": the supplier's own fastest real delivery time, learned from its past orders. That is about 4 days for domestic and 7 for import suppliers.
- An import order needed in 2 days no longer appears as an action.

**New: an action plan that adds up.**
- The chase list is now a plan: action 2 is chosen and measured *after* action 1 is done, and so on.
- Each step shows the score after it, e.g. *"Do actions 1–10: December goes from 24.6% to 31.9%."*
- Each action's gain on its own is still shown, and `mode=single` gives the old ranking.
- POs that the score already assumes will be raised today are listed apart, as "already assumed in the score".

**Changed: API and command line.**
- `GET /api/chase` returns the plan by default (`mode=single` for the old list).
- `GET /api/score` reports the learned build lag and on-time rate.
- `npm run score` prints the plan, and for a past month, predicted vs actual.

**Tests:** 72 (was 55). New: build lag, on-time slips, learning from past builds only, the first-days stock rule, the "ships now" time per lane, and the plan's totals adding up. The back-test numbers are checked against the fixed seed.

## Phase 2: score engine (no screens yet)

**New: the score.**
- `lib/engine/` works out, for any date and month, how many units of the month's final plan will be built on time. It reports units and ₹, a P10–P90 range, and a breakdown by day, order, product and customer.
- It looks only at what was known on that date.
- It is plain TypeScript with no database inside, so it can be tested on small made-up factories.

**New: how it thinks.**
- Stock is rebuilt from receipts and builds, which fills holes in the inventory snapshots.
- Supplier lateness is learned per supplier from history, including the orders still open, and pulled toward similar suppliers when a supplier has little history.
- A PO that is already very late is treated as one that is likely to stay late.
- Unapproved POs, split deliveries, quality-check time and rejections are all simulated, 500 times.

**New: reasons.** Every plan line says in plain English why it is short, e.g. *"Toughened glass 75cm silver: PO-4827 from Sunrise Glass Works was promised 7 Oct (69 days overdue), this supplier is usually 16 days late."*

**New: the chase list.**
- Actions (chase supplier, approve PO, order missing parts, clear QC, approve BOM) are ranked by how many extra units each would get built on time.
- Each action has an owner, a "needed by" date, an "act by" date and a reason.

**New: what-if.** "If this part arrives on 18 Dec", "if this PO's promise moves", "if this PO is approved", "if this receipt clears QC", "if this BOM is approved": it gives the new score and the change.

**New: API and command line.**
- `GET /api/score`, `GET /api/plan-line/:id`, `GET /api/chase`, `POST /api/what-if`.
- `npm run score -- --asOf 2026-12-15 --month 2026-12`.

**Changed: repeated build rows now count.**
- Phase 1 removed 44 production rows that repeat an earlier row.
- The stock records show their parts were used, so they are now kept, marked `suspected_duplicate`, and counted (switchable).
- November built is 14,670, not 12,210. Both are shown.
- New migration `0001`; re-run `npm run db:setup`.

**Changed: `npm run db:check`** shows built quantities with and without the suspected duplicates.

**Docs.** [01_PARAMETERS.md](01_PARAMETERS.md) (every number), [DECISIONS.md](DECISIONS.md) (D-001 to D-024), [PHASE_2_REPORT.md](PHASE_2_REPORT.md), and `CLAUDE.md` at the root.

**Tests.** 55 tests: 31 from Phase 1, 20 engine fixture tests and a 4-test golden run on the real data.

## Phase 1: project setup and data foundation

Next.js 16 app, Postgres 16 in Docker (PGlite fallback), Drizzle schema for all 15 CSVs, a loader that cleans the data and logs 863 issues to `data_issues`, and the data notes. See [PHASE_1_REPORT.md](PHASE_1_REPORT.md).
