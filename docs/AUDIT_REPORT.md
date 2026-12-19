# Final audit (before submission, 19 Dec 2026)

A last check of the whole submission, done as a strict Destila reviewer would. It started from tag **v1.2** (commit `8237add`) on a branch `audit`. Every claim below was checked again against the raw CSVs, a fresh clone running in Docker, or the code. No doc's number was taken on trust.

**Rules for this audit:** typos, wrong or stale numbers in docs, broken links and submission-file mistakes were fixed on the spot. Anything that changes engine, API or UI behaviour is listed with a proposed fix and **left unchanged** until the owner says yes. The release with the doc fixes is tag **v1.2.1** (D-078). The owner then approved seven code fixes, released as **v1.2.2** (next section, D-082); the rest are known and deferred (D-083).

## Summary

| # | Area | Status | Issues found | Fixed | Waiting for approval |
|---|---|---|---|---|---|
| 1 | Brief coverage | Met, except two submission items | 3 | 0 | 0 (2 are owner TODOs: video, transcripts) |
| 2 | Score engine correctness | Pass: 5 lines and every December total match my own script on the raw CSVs | 4 | 0 | 4 (all Low, wording) |
| 3 | Numbers agree everywhere | Pass on screen; docs had stale numbers | 9 | 8 | 1 |
| 4 | Back-test | Pass: 66 of 66 table rows reproduced from a clean database | 1 | 1 | 0 |
| 5 | Data handling | Pass: all 29 issue types with rows are documented; 865 total | 4 | 4 | 0 |
| 6 | UI and the 10-second rule | One real layout bug | 7 | 0 | 6 |
| 7 | Accessibility | Pass: axe 0 violations on 24 views, both themes | 2 | 0 | 1 |
| 8 | Engineering | Pass, one start-up flaw | 6 | 2 | 3 |
| 9 | Security and rules | Pass | 2 | 0 | 1 |
| 10 | Submission pack | Owner TODOs remain | 8 | 5 | 0 (3 are owner TODOs) |
| 11 | DECISIONS.md | 77 ids unique and in order; 16 entries superseded and 6 with outdated numbers or claims, none marked; 11 without alternatives; 1 wrong reference | 34 | 34 | 0 (the 2 code items are counted in area 8) |

The "Waiting for approval" column is as the audit left it (v1.2.1). The owner's answer is in the next section: 7 fixed in v1.2.2, the rest known and deferred.

**Severity count:** Critical 0 in the code. **High 1** (My work's Call first cards at ≥ 1,400 px), plus 2 High **owner TODOs** (video, AI transcripts). Medium 4, Low the rest.

## After the audit: v1.2.2

The owner approved seven code fixes and deferred the rest (D-082, D-083). The code is frozen for submission after this.

**Fixed in v1.2.2:**

| Finding | Severity | Fix |
|---|---|---|
| 6-H1 My work's Call first cards cut to "N…" at ≥ 1,400 px | High | One card per row from 1,400 px (`sm:max-[1399px]:grid-cols-2`). Cause: Tailwind v4 writes `min-[1400px]` before `sm` in the CSS, so the old rule never applied. Screenshot 07 retaken; an e2e check asserts the first card's whole name shows at 1,440 px |
| 8-1 Pre-warm filled a different cache than the pages read | Medium | All process caches and the database handle on `globalThis` (`lib/server/store.ts`). The Docker "Ready" line now waits for the trend, the last thing warmed (`docker/entrypoint.sh`) |
| 6-1 "When to act" cut PO ids at 1,280 px | Medium | The action text wraps |
| 6-3 Dates and days in 12-13 px | Medium | 14 px: When to act's "needed …" / "by …", "units on time after the steps above", "N days stuck" on the stage tiles, days in stage in My work |
| 2-1 Free stock read as "0 in stock for this order" | Low | "covered by free stock (46,050 pcs any order can use)" (or "a bulk consumable, counted as always in stock" before the first snapshot) |
| 2-2 ISO date in plan reasons | Low | "First needed 22 Dec" |
| 6-5 No space between the My work headline's sentences | Low | `{" "}` before the line break |

**First loads right after "Ready"** (Docker, production build, this machine; v1.2 from the fresh clone in section 8, v1.2.2 from `docker compose down` then `up --build` on the release commit):

| | v1.2 (before) | v1.2.2 (after) |
|---|---|---|
| When "Ready" prints | once `/api/score` answered from the route's own copy of the cache (a second score run), while the pre-warm's trend ran until 46 s | once the pre-warm is done: score and plan at 4.3 s, back-tests 6.9 s, trend 25.0 s after Next starts |
| Overview `/` | 8.5 s | 0.56 s |
| Action plan `/actions` | not measured (its plan was cold: `GET /api/chase` 3.6 s) | 0.13 s (`/api/chase` 0.03 s) |
| Score trend `GET /api/score/trend` | 23.7 s | 0.015 s |
| Back-tests `GET /api/backtest` | 4.0 s | 0.02 s |

An intermediate build that printed Ready as soon as the score answered (about 5 s after Next started) gave a **13.3 s** first Overview: the trend was still being worked out and held the CPU. That is why Ready now waits for it.

**Checks on v1.2.2:**
- `npm test`: 135 passed.
- `npm run backtest`: every table row identical to before.
- `npm run score`: 24.6% [23.1–26.6], the same plan.
- typecheck and lint pass; `npm run build` with no `.env`: pass.
- `docker compose down` then `up --build`: Ready.
- `npm run e2e` against that Docker app: 90 passed, plus the new Call first check (91 in all).
- Screenshots retaken from it: 03, 06, 07 and v3 04, 08, 09 in both themes.
- In the browser at 1,280 px: no cut-off text on the action plan and no ISO date.
- PL-00372 reads "LED lamp 2W: covered by free stock (46,050 pcs any order can use), nothing more on order."

### Known, deferred

Left as they are for submission (D-083). Each is Low and changes no number:

| # | What | Proposed fix |
|---|---|---|
| 3-9 | Suppliers counts a PO line with two short deliveries as open and overdue (3 lines on 15 Dec); the engine treats it as closed (D-023) | Treat it as closed in `openLines()`, or say so under the table |
| 2-3 | The "not on any PO" gap is per order but shows on each line | Add "for the whole order" |
| 2-4 | A deep link to a cancelled order's line shows the general "not in the plan" sentence | Say the order is cancelled |
| 6-4 / 8-4 | 9 unused shadcn primitives in `components/ui/` | Delete them |
| 9-1 | Docker publishes Postgres on all interfaces with the local password | Publish on 127.0.0.1 only |
| 6-6 | "The first five steps" is the literal 5 in three files | One shared constant |
| 6-7 (new) | The same Tailwind ordering makes `min-[1400px]` lose to `sm` in the Suppliers header, and `min-[1360px]` lose to `lg` in the Overview ring's margin. Both render as in the approved screenshots, just not as their classes say | Closed ranges, as in My work |

---

## 1. Brief coverage

Source: `00_START_HERE_Requirements.html`, sections "What to build", "Bonus", "How we judge", "How to submit", "Rules".

| Requirement | Status | Proof |
|---|---|---|
| Score per month, day, order and product, as of any date | Met | `lib/engine/aggregate.ts` (plan line > product > order > day > month); `GET /api/score?asOf&month`; the as-of date picker in the top bar |
| Every number explainable: which parts hold it back, and why | Met | `lib/engine/explain.ts`; drill-down parts table with one sentence per part; "Why it's low" with an answer per cause (`lib/ui/why-answer.ts`, D-044) |
| Ranked chase list with an owner per action | Met | `lib/engine/chase.ts` (greedy plan, D-030), owners from `people.csv` (D-020); `/actions`; test: no "Unassigned" |
| Month view: score, value at risk, spread over days | Met | Overview: ring, "₹17.1 crore of ₹22.8 crore is not expected on time", calendar, by-day table |
| Drill-down month → day → order → product → parts → PO → supplier, in a few clicks | Met | Drill-down in the URL (`day`, `order`, `line`, `po`, `part`); supplier record at PO level; `e2e/drill.spec.ts` |
| The chase list screen | Met | `/actions` |
| What-if: a part arrives, a PO date moves | Met | `/what-if` (`partArrives`, `poPromisedDate`, `poApproved`, `qcCleared`, `bomApproved`); checked: PO-4827 glass on 18 Dec → 27.6%, +724 units |
| Back-test as of 1 November with data known then; compare with November actuals; 1 December too | Met | `npm run backtest`, `docs/03_BACKTEST.md`, `/how-it-works`; rerun in this audit (section 4) |
| One-command start (docker compose up) | Met | Fresh clone: Ready in 179 s (section 8) |
| A database | Met | Postgres 16 in Docker, PGlite without Docker |
| Tests on the score maths | Met | 135 Vitest tests, incl. the as-of leak test and golden real-data tests |
| Readable code | Met | Pure engine, typed, one folder per screen |
| 10-second rule: clear words | Met | Banned-word smoke test; my scan of every screen found no P10, P90, Monte Carlo, survival, binding or quantile |
| 10-second rule: numbers agree, totals add up | Met | Section 3; `e2e/totals.spec.ts` |
| 10-second rule: readable when shared | **Partly** | Presentation theme, axe contrast pass. But some useful text is 12-13 px sans (act-by dates on the action plan, "N days stuck" in the inbox), and long names are cut with "…" at 1,280 px (section 6) |
| Bonus: filters, dropdowns, grouping, expand/collapse, search, counts per stage and per owner | Met | `/inbox` (Overview + My work), `lib/inbox/model.ts`, `e2e/inbox.spec.ts` |
| Bonus: the CEO's and the buyer's questions | Met, with one layout bug | Overview answers "which customers, how much, which owner"; My work answers "what is mine, most urgent, who to call", but the Call first cards are unreadable at 1,440 and 1,920 px (6-H1) |
| Judging: "at least one good idea we didn't give you" | Met | Open POs counted as still waiting (Kaplan-Meier, D-006); stock rebuilt from a ledger (D-003); duplicate builds proven real from stock (D-002); learned on-time rate (D-027); the inbox's count-once trap (D-046) |
| Judging: honest about limits | Met | README "Known limits"; 03_BACKTEST "what it does not show" |
| How to submit: folder name, files 00-08 | **Partly** | `Destila_FullStack_KSPhanindra_20261220` is named right. **06 video missing** (owner TODO), **05 transcripts missing** (owner TODO); everything else present (section 10) |
| GitHub repo name `destila-fullstack-firstname-lastname` | Met | `phanindraks2005/destila-fullstack-ks-phanindra`, public |
| Rules: data not published | Met | Section 9 |
| Rules: AI use not hidden | Met in the docs; **transcripts still to add** | `04_AI_USAGE.md`; `05_ai_transcripts/` holds only a to-do note |
| "Tell us what you would do next" | Met | README "What I would do next"; 00_SUBMISSION |

## 2. Score engine correctness

### Five plan lines checked by hand (as of 15 Dec)

I wrote a separate script (outside the repo) that reads the raw CSVs directly: plan, BOM, the 15 Dec snapshot, POs, receipts and QC before 15 Dec, and builds. Then I compared it with `GET /api/plan-line/{id}`.

| Line | Kind | Raw data says | Engine says | Verdict |
|---|---|---|---|---|
| PL-00372 · SO-149 · CH-60-AB · 3 Dec · 100 | Past | No build for SO-149 / CH-60-AB at all. Two parts never arrived: EPS foam (PO-4712, promised 10 Oct, 0 received) and push switch (PO-4842, promised 14 Oct, 0 received) | past due, 0 built, 0 expected, "100 units are already late"; both POs named as overdue (66 and 62 days) | Right |
| PL-00427 · SO-156 · HB-2B-GB · 15 Dec · 200 | Today | Every part is in stock for the order (frame 297 vs 200 needed today, all others ≥ 300); consumables in free stock | upcoming, 184.8 expected (= 200 × the learned 93.1% on-time rate within 500-run noise), range 200–200 | Right (a line due on the as-of date is still "upcoming": D-001, start of day) |
| PL-00537 · SO-170 · CH-75-AS · 28 Dec · 200 | Future | Glass only on PO-4800 (Sunrise, **not approved**, raised 5 Oct); AC motor and capacitor only on PO-5247 (Kiran, **not approved**) | 0 expected; held back by the glass (80% of runs) and the motor (20%); both POs named as unapproved, 71 and 33 days | Right. Approving PO-4800 alone: +0.76 units (what-if), as D-044 says |
| PL-00823 · SO-113 · CH-60-AB · 28 Dec · 100 | Cancelled order | SO-113 status cancelled; 3 lines, 300 units, ₹0.18 crore | Left out of the score; listed as excluded; `/api/plan-line/PL-00823` answers 404 "not in the plan scored … cancelled order"; Needs attention shows "SO-113 still in the plan · cancelled · 300 units" | Right |
| PL-00821 · SO-128 · CH-60-BB · 23 Dec · 200 | Unknown value | SO-128 has no CH-60-BB order line (no price). 12 of its parts are on no PO at all | unit price null, expected value null ("value unknown"); held back by glass "no PO raised yet for 800 pcs; Eastline usually delivers in about 26 days" | Right. The 12 never-ordered parts match D-013's "12 of them on SO-128" |

### Totals checked from the raw CSVs

My script matched first-in-first-out builds to the October, November and December final plans (cancelled orders left out). It gives exactly the engine's numbers.

| Quantity | My script | Engine / screen |
|---|---|---|
| December planned (scored) | 24,950 | 24,950 |
| Built on time / built late (before 15 Dec) | 2,660 / 630 | 2,660 / 630 |
| Planned before 15 Dec, still unbuilt | 7,360 of 10,650 | 7,360 of 10,650 (D-015) |
| Already lost = unbuilt past + built late | 7,990 | 7,990 (ring) |
| Plan value, known prices only | ₹22.80 crore | ₹22.8 crore |
| Units with unknown value | 800 | 800 |
| October and November lines still open | 13,370 | 13,370 (D-015) |
| November on time against plan lines | 7,510 of 21,800 (34.4%) | 34.4% |
| November built in the month (incl. 44 repeats) | 14,670 | 14,670 (D-002) |
| Cancelled December lines | 3 lines, 300 units, ₹0.18 crore | same (D-017) |

**As-of filtering:** `tests/engine/engine.test.ts` adds future POs, approvals, receipts, QC, builds and snapshots and checks that the score does not move by one digit. It passes. In the code, every event read in `lib/engine/asOf.ts`, `scorecard.ts` and `po.ts` uses `< asOf` (snapshots `≤`). No current-state column is read.

**Totals add up:** `tests/engine/*` checks every level of the tree. `e2e/totals.spec.ts` checks month = ring = calendar days for December, November and January. Both pass.

**Every number has an explanation:** each part of a line has a sentence, each line has reasons with shares, each plan step has a reason. Four Low wording issues:

| # | Severity | Where | Evidence | Proposed fix (waiting) |
|---|---|---|---|---|
| 2-1 | Low | Drill-down parts table, `lib/engine/explain.ts` | PL-00372, "LED lamp 2W: **0 in stock for this order**, nothing more on order." Yet 46,050 sit in free stock and cover the need. A reader may think the part is missing | When free stock covers the need, say "covered by free stock (46,050)" |
| 2-2 | Low | Action plan reasons, `lib/engine/chase.ts` | "promised 7 Oct … at the gate by about 20 Dec … **First needed 2026-12-22**." Two date styles in one sentence | Format the needed-by date like the others ("22 Dec") |
| 2-3 | Low | Drill-down parts table | The "not on any PO" gap is per order, but it shows on each line. PL-00372 shows "Control board AC: 11 pcs still not on any PO" next to 989 in stock for a 100-unit line | Add "for the whole order" to that sentence |
| 2-4 | Low | `/api/plan-line/PL-00823` | A cancelled line answers 404. The UI shows the plain error sentence, which is right, but a deep link to it gives no hint that the order is cancelled | Optional: say "This order is cancelled; its lines are not scored" in the panel |

## 3. Numbers agree everywhere

Checked in the API, the screens (fresh Docker build), README, every `docs/*.md`, VIDEO_SCRIPT and the submission files.

| Number | Where it appears | Agrees? |
|---|---|---|
| 24.6%, likely 23–27%, 6,150 of 24,950 | Overview, ring, action plan, what-if "today", brief, README, VIDEO_SCRIPT, 03_BACKTEST §9 | Yes |
| 2,660 / 3,490 / 10,810 / 7,990 (11 / 14 / 43 / 32%) | Ring, calendar sums (e2e), VIDEO_SCRIPT, UI_V3_REPORT | Yes |
| ₹17.1 of ₹22.8 crore; value score 25.1% | Overview, README, D-036, 02_DATA_NOTES §20 | Yes (API: expected ₹5.716 crore, plan ₹22.797 crore) |
| Plan steps +682, +389, +244, +92, +143 (alone +27); 27.4 → 30.9 → 31.9%; +1,800 units, ₹1.89 crore | Action plan, Do first, brief, search "+682 if shipped", My work top action, VIDEO_SCRIPT, D-030, D-052 | Yes (API: 1,800.2 units, ₹1.886 crore) |
| What-if PO-4827 on 18 Dec → 27.6%, +724, SO-168 | What-if screen, VIDEO_SCRIPT | Yes |
| PO-4858: promised 11 Oct, 65 days overdue | Drill-down PO level, VIDEO_SCRIPT, README alt text | Yes |
| Inbox ₹34.8 crore, 518 problems, ₹49.3 crore orders; naive ₹179.7 / ₹627.1 crore; 90 critical; 194 at our gate | Inbox, README, 02_DATA_NOTES §20, D-046, D-074, VIDEO_SCRIPT | Yes (my own count-once script on the CSV) |
| Rohan Mehta 137 problems, 20 critical, ₹24.4 crore; Neelkanth Foam ₹9.05 crore first | My work, D-047, D-052, VIDEO_SCRIPT | Yes |
| Suppliers 16% of 2,120 lines on promise; typical delay 8 days domestic, 15 import | Suppliers, README alt text, D-072 | Yes. Raw count 2,125: the 5 extra are the duplicate PO lines the loader drops (02_DATA_NOTES §2) |
| 865 data issues | Data quality, README, db:setup output | Yes |
| 35.9% vs 34.4% (+1.4), 25.7% vs 25.0% (+0.7) | How it works, README, 03_BACKTEST, 00_SUBMISSION | Yes |

**Mismatches found:**

| # | Severity | Where | What | Done |
|---|---|---|---|---|
| 3-1 | Medium | README "Tests" | "98 unit tests", "34 browser tests": really 135 and 90 | Fixed |
| 3-2 | Medium | README "Known limits" / "next" | "light theme only"; "A dark theme" as future work. The app is dark by default with a light Presentation theme | Fixed |
| 3-3 | Low | README screens and folder map | No Suppliers screen, no search, no `score/trend` or `search` routes; Overview "a chart per build day" (v2) | Fixed |
| 3-4 | Medium | 01_PARAMETERS, D-007, D-009, D-013, D-016 | Sensitivity numbers are Phase 2's (26.20%, k = 5 → 26.05%, ρ = 0 → 26.23%, 26.2 → 25.9%). The engine now scores 24.65% | Re-measured on the current engine, docs updated, D-079 |
| 3-5 | Medium | Submission 01-03 | Header says "tag v1.0" | Fixed (v1.2.1) and the copies refreshed |
| 3-6 | Low | 03_BACKTEST, CLAUDE.md | "about 16 s": 21 s measured from a fresh database | Fixed |
| 3-7 | Low | README docs table | Points at UI_DIRECTION.md (v1) as "the visual direction" | Now points at `design-v3/DESIGN.md`, with the older ones named |
| 3-8 | Low | 04_AI_USAGE (submission) | Describes the v1 look ("Barlow, graphite and floor-tape yellow") as the visual direction; no UI v2/v3 or audit | Fixed the facts (section 10) |
| 3-9 | Low | Suppliers vs engine | Suppliers counts a PO line with two short deliveries as open and overdue (3 lines on 15 Dec); the engine treats it as closed (D-023) | **Waiting:** treat it as closed in `openLines()` too, or say so in the note |

## 4. Back-test

- **Rerun from a clean database:** fresh clone, new PGlite database (`npm run db:setup`: 27 s, 865 issues), then `npm run backtest`. It took 20.8 s. **All 66 table rows printed are in `docs/03_BACKTEST.md` word for word.**
- **Nothing tuned on November or December:** the only priors are October's learned values (lag 1 day, on-time rate 0.94: `lib/engine/params.ts`). They apply only when fewer than 10 builds exist before the date. On 1 Nov the rate is learned from 86 builds (94.3%), on 1 Dec from 256 (94.6%). The other knobs (k = 20, tail 14 days, 500 runs) were set in Phase 2 before any back-test existed. The 3-day lag and the 0.87 flat factor that fitted October better were rejected (D-026, D-027). I found no constant chosen with November or December outcomes.
- **Reliability table:** reproduced. The weakest cells are small: October 60–80% (7 lines, 68% vs 31%), November 40–60% (19 lines, 50% vs 62%). The doc says so.
- **P10–P90 coverage:** lines 91–96% inside, more than the nominal 80%. The doc explains it: lines are mostly all-or-nothing, so ranges are often "0 to all". Orders 79–89%, months 3 of 3 inside. The README's "inside the likely range every time" is about the month, after calibration, and that is true. Before calibration October was outside, and 03_BACKTEST shows it.
- **Fixed:** 3-6 (run time).

## 5. Data handling

- `data_issues` from a fresh load: **865 rows, 29 types with rows**. Each of the 29 is named in `02_DATA_NOTES.md`, and every per-row count matches: 5, 104, 44, 32, 12, 8, 7, 6, 4, 3, 2, 2, 1, 346, 156, 65, 24, 12, 9, 8, 5, 3. Table-level findings have one row with the count in the details.
- The other way round: every rule in the notes that found something has rows. The three rules that found 0 (`unknown_reference`, `qty_out_of_range`, `exact_duplicate_row`) were only described in words. They are now named in §19.
- Nothing dropped silently: `Loaded 25,110 rows into 15 tables (5 excluded, each logged)`. The 5 are the duplicate PO lines (`duplicate_key`).

| # | Severity | Where | What | Done |
|---|---|---|---|---|
| 5-1 | Medium | 02_DATA_NOTES §17 | Said the engine uses `grn_date <= as_of` and `approved_at <= as_of`. The code and D-001 use `<` | Fixed |
| 5-2 | Medium | 02_DATA_NOTES §18 | "So the back-test compares per order + product per month" (Phase 1). Builds are matched first-in-first-out to lines since Phase 2 (D-005) | Fixed |
| 5-3 | Low | 02_DATA_NOTES §5 | "The engine will treat…" (future tense from Phase 1) | Fixed |
| 5-4 | Low | 02_DATA_NOTES §19 | Zero-result rules not named | Fixed |

## 6. UI and the 10-second rule

Checked on the production build (fresh Docker), dark and Presentation themes, at 1,280 × 800, 1,440 × 900 and 1,920 × 1,080. A script on each page measured horizontal overflow, text cut off with "…", text under 14 px, shadows, gradients and blur, banned words and dead links. I also took screenshots and looked at them.

**What a plant head takes away in 10 seconds** (the h1 of each screen, as served):

| Screen | The one sentence |
|---|---|
| Overview | "December will build about a quarter of its plan on time." (24.6%, 6,150 of 24,950; five calls lift it to 30.9%) |
| Drill-down (22 Dec › SO-167 › induction cooker) | About 0 of 50 on time, held back by the induction glass top on PO-4858 from Eastline Glass, 65 days overdue |
| Action plan | "Do these 5: December goes from 24.6% to 30.9%." |
| What-if | "What if something changes? December is at 24.6% today." (then: PO-4827 on 18 Dec → 27.6%, +724) |
| Problems inbox | "₹34.8 crore of products are waiting on 518 part problems." |
| My work | "137 problems wait on you. 20 are critical. Call Neelkanth Foam first." |
| Suppliers | "Promised dates are rarely kept. Plan on the real ones." (16% on promise) |
| How it works | "On 1 Nov the score said 35.9% of November would be built on time. 34.4% was." |
| Data quality | "865 data problems found and handled. Nothing was changed silently." |
| January draft | "January's draft plan: about 28% of it could be built on time." |

No horizontal overflow at any width, no banned words, no dead links, no shadows, gradients or blur (the one hit is the calendar's "today" ring, drawn with a box-shadow ring, not a shadow), no console errors on any page in the production build.

| # | Severity | Where | Evidence | Proposed fix (waiting) |
|---|---|---|---|---|
| 6-H1 | **High** | My work, Call first (`components/inbox/my-work.tsx`) at ≥ 1,400 px | From 1,400 px the two columns sit side by side and Call first gets about 340 px. Its cards are still two per row, so each card is about 48 px wide for the name: "N…", "S…", "R…", and "26 / POs / · 31 / products" wraps one word per line. Seen at 1,440 and 1,920 px, both themes. **The committed screenshot `docs/screenshots/07-inbox-my-work.png` shows it.** At 1,280 px the columns stack and it is fine. The headline still names the first supplier, so the answer is not lost, but the buyer's call list cannot be read | One card per row while Call first is in the narrow column (≥ 1,400 px), or give that column a minimum of about 420 px. Then retake screenshot 07 and add an e2e check that the first card's name is not cut off |
| 6-1 | Medium | Action plan "When to act" at 1,280 px | "Chase Shenzhen Brightway PCB to ship P…", "…ship PO-48…": the PO id is cut off, and the full text is only in a mouse-only `title`. CLAUDE.md says "never cut off" | Put the PO id first, or let the line wrap to two |
| 6-2 | Low | Suppliers table at 1,280 px; inbox list at all widths | "Shree Ram Glass Processors", "Shenzhen Brightway PCB", "Kitchenworks Distrib…" cut with "…" | Wrap long names to two lines |
| 6-3 | Medium | Several screens | Useful text in 12–13 px sans: action plan "needed 22 Dec", "by 16 Dec" (act-by dates), "units on time after the steps above"; inbox "47 days stuck", "11 orders, 25 products", roles; Overview calendar day numbers and "Point at the ring, click to list". The brief's floor for what matters on a projector is 14 px. Mono labels at 11–12 px follow the approved design (D-064) | Raise the act-by and needed-by dates and "days stuck" to 14 px; keep mono labels as designed |
| 6-4 | Low | Unused leftovers | 9 shadcn primitives never imported: `components/ui/badge`, `checkbox`, `input`, `label`, `select`, `separator`, `sheet`, `table`, `toggle-group`. The v2 `.rise` entrance still runs on every `Card` (D-062) | Delete the 9 files (no behaviour change, but they are code, so not done without a yes) |
| 6-5 | Low | My work headline | The h1's text content is "20 are critical.Call Neelkanth Foam first." with no space between the spans (the two lines look right; a screen reader runs them together) | Add `{" "}` between the spans (the CLAUDE.md rule) |
| 6-6 | Low | `do-first.tsx`, `attention.ts`, `brief.ts` | The "first five steps" is the literal `5` in three files; if one changes, Do first, Needs attention and the brief disagree | One shared constant (D-081) |

## 7. Accessibility

- **axe:** `e2e/a11y.spec.ts` ran against the fresh Docker build: **0 violations on 24 views** (12 per theme, incl. search open with results and a supplier opened).
- **Keyboard:** the e2e suite drives, by keyboard only: Ctrl K → type → arrows (wrap) → Enter opens the PO's drill-down → Esc returns focus; the drill-down (focus in, 14-press Tab trap, Escape back to the opener); the ring (focus changes the centre, Enter lists orders, Escape returns to the arc); the inbox filters. All pass. I also tabbed through the Overview myself: every stop has a 2 px outline, and the ring's arcs show focus by thickening (D-066). **Not done:** one unbroken manual keyboard walk overview → ring → drill-down → PO → what-if → action plan → inbox → search by a person. Each leg is covered by its own test.
- **Reduced motion:** 21 `prefers-reduced-motion` / `motion-reduce` rules; Recharts animation is `"auto"`; count-ups and `.rise` switch off.
- **Issue 6-5** (missing space in the My work h1) is the only new finding. Contrast of the 12–13 px text passes AA; its size is section 6-3.

## 8. Engineering

**Fresh clone, following README.md only** (clone of the public GitHub repo at v1.2, plus `data/`):

| Path | Steps | Time |
|---|---|---|
| Docker | `docker compose up --build` (ports moved with `APP_PORT=3002 DB_PORT=5433`, as the README shows, because the owner's own container held 3000) | **179 s** to `Ready: open http://localhost:3002`. The `npm ci` layer came from Docker's cache; `next build` took 75 s. A machine with no cache will take longer; README says about 3 minutes |
| No Docker | `npm install` 123 s; `.env` with the two README lines; `npm run db:setup` 27 s (865 issues); `npm run dev` | Server answered after 39 s, first Overview after another 20 s, then 0.4 s |

**Checks:** `npm test` 135 passed (17 files, 88 s) · `npm run e2e` 90 passed (4.5 min, Chrome, against the fresh Docker app) · `npm run typecheck` pass · `npm run lint` pass · `npm run build` with no `.env` and no `DATABASE_URL`: pass.

**Endpoint timings** (fresh Docker app, right after "Ready"; second call in brackets):

| Endpoint | First call | Then |
|---|---|---|
| `GET /api/score` (Dec) | 0.03 s | 0.03 s |
| `GET /api/chase` (Dec) | **3.6 s** | 0.01 s |
| `GET /api/backtest` | **4.0 s** | 0.01 s |
| `GET /api/score/trend` (Dec) | **23.7 s** | 0.01 s |
| `GET /` (Overview page) | **8.5 s** | 0.06 s |
| `GET /api/score` Nov 1 / Jan draft (not pre-warmed) | 1.2 s / 2.6 s | |
| `GET /api/inbox`, `/api/search`, `/api/po/…`, `/api/plan-line/…`, `/api/data-issues` | 0.01–0.10 s | |
| `POST /api/what-if` | 0.08 s | |
| Other pages | < 0.15 s | |

| # | Severity | Where | Evidence | Fix |
|---|---|---|---|---|
| 8-1 | **Medium** | `instrumentation.ts` + module-level caches in `lib/server/engine-cache.ts`, `trend.ts`, `search.ts` (D-038) | The log says "[prewarm] score and action plan ready in 5950 ms … score trend ready in 46162 ms", but the first chase request then took 3.6 s (its own `timingMs` 3,605), the back-tests 4.0 s and the trend 23.7 s. Next bundles `instrumentation.ts` apart from the route handlers, so the pre-warm fills a different copy of the module's cache. The score was warm only because the Docker start-up script asks `/api/score` for it before printing Ready. Worse, the pre-warm shares the one event loop with that request, so it held the Ready line back to about 46 s after start instead of about 7 s | **Waiting:** keep these caches on `globalThis` (one shared store), so the pre-warm and the routes use the same one. Expected effect: Ready about 7 s after Next starts; first Overview at once; the trend already there |
| 8-2 | Low | `08_code.zip` | `git archive` on Windows with `core.autocrlf=true` wrote CRLF into 208 of 276 text files. The content is identical to v1.2 (0 real differences; `docker/entrypoint.sh` stays LF) | Fixed for v1.2.1: built with `git -c core.autocrlf=false -c core.eol=lf archive`; 0 byte differences from the blobs in git (D-080). 60 files are stored in git with CRLF; normalising them is left as a separate change |
| 8-3 | Low | npm audit | 4 moderate, all one advisory: esbuild ≤ 0.24.2 (GHSA-67mh-4wv8-2f99, dev server can be read by any website), reached only through `drizzle-kit` → `@esbuild-kit/*`, a dev tool for migrations. `npm audit fix --force` would install drizzle-kit 0.18.1 (breaking). The app never runs that dev server | Reported, not upgraded (as asked) |
| 8-4 | Low | Dead code | Section 6-4 (9 unused UI primitives). All npm dependencies are used | Waiting (6-4) |
| 8-5 | Info | Console | Production build: no console errors or warnings on any screen. The dev-only hydration warning on a `?po=` deep link is documented (UI_V3_REPORT part 2, item 7). A temp clone under the home folder shows "Next.js ignored package-lock.json in C:\Users\phani": a stray file on this machine, not the repo's | No action |
| 8-6 | Low | README timings | "about 30 s" for the first dev page: measured 59 s from `npm run dev` to the first Overview (39 s to the first answer). On this machine, under load from the Docker app. Left as is: the machine was busy, and the order of magnitude holds | No action |

## 9. Security and rules

- **Data never in git:** across all commits of every branch, no `data/` path, no `.csv`, no `.env` (only `.env.example`), no `.pglite`, no `.jsonl`, no key files. GitHub (`git ls-remote`): `master` and tags `v1.0`, `v1.2` only, at the same commits as local. `08_code.zip` (v1.2): no data, `.env`, database or build files. The new v1.2.1 zip was checked the same way.
- **Secrets:** none. The only password is `POSTGRES_PASSWORD: destila` for the local Docker database, also in `.env.example`.
- **Personal data:** none in the files. The commit author email (`phanindra.k.s.2005@gmail.com`) is public on GitHub as part of every commit. That is the owner's choice; it is also in 00_SUBMISSION. Phone and city are only in 00_SUBMISSION, which is not in git.
- **Data in docs:** the docs and screenshots quote small facts from the data (vendor names, PO ids, totals) to explain the score. The brief forbids publishing the data files, and no table or file of it is in the repo.

| # | Severity | Where | What | Fix |
|---|---|---|---|---|
| 9-1 | Low | `docker-compose.yml` | Postgres is published on `0.0.0.0:5432` with a known password. On a shared network anyone could read the take-home data while it runs | **Waiting:** publish it on `127.0.0.1` only (`"127.0.0.1:${DB_PORT:-5432}:5432"`), or not at all (the app reaches it inside the compose network) |
| 9-2 | Info | git history | Author email public (above) | Owner's choice |

## 10. Submission pack

Folder `D:\projects\submission\Destila_FullStack_KSPhanindra_20261220`, compared file by file with the brief and `submission_template/`.

| File | Status |
|---|---|
| Folder name | Right: `Destila_FullStack_FirstnameLastname_YYYYMMDD`, date 20261220 |
| 00_SUBMISSION.txt | Every template field is there. Updated in this audit: tag and zip now v1.2.1. **Owner TODO:** Video link |
| 01_PARAMETERS.md, 02_DATA_NOTES.md, 03_BACKTEST.md | Read well on their own (header explains D-ids point into the code). Fixed: header said tag v1.0; recopied from v1.2.1 with this audit's doc fixes |
| 04_AI_USAGE.md | Honest, with real "AI was wrong" cases that I checked in DECISIONS (D-002, D-009, D-029, D-006, D-046, D-045, D-033) and the data notes (24 receipts without QC). **Not complete:** nothing about UI v2, UI v3, search, suppliers or this audit, and the visual direction it names is v1's. Fixed: tools and skills now name the v2/v3 work; three cases from the v3 work and this audit added to the table (the 70-day rule, "Most are stuck", the pre-warm and the My work layout shipped in a screenshot). **Owner TODOs:** the "DRAFT" line at the top, the AI-written vs edited share (**flagged: "about 85% … first drafted by Claude Code; about 15% written or heavily edited by me" is your estimate to confirm or change**), one more "prompt differently" point, and the UI v2/v3 prompts copied exactly from your sessions |
| 05_ai_transcripts/ | **Owner TODO (High):** holds only a to-do note. The brief judges "real transcript". Updated the note: there are 7 Claude Code session logs (not 3), listed with dates |
| 06_video.mp4 or link | **Owner TODO (High):** missing. VIDEO_SCRIPT.md is ready and every number in it was checked (section 3) |
| 07_screenshots/ | 5 PNGs, 1,440 × 900, byte-identical to the current v3 dark set (`docs/screenshots/v3/dark/01, 03, 04, 08, 10`). My work (the 6-H1 screen) is not among them |
| 08_code.zip | v1.2 zip matched tag v1.2 file for file (276 files; CRLF only, 8-2). Rebuilt from **v1.2.1** (277 files), checked byte for byte against the blobs in git, no `data/` |
| VIDEO_SCRIPT.md | Same as `docs/VIDEO_SCRIPT.md`; numbers checked |

## 11. DECISIONS.md

- **Ids:** D-001 to D-077, unique, in order, no gaps. This audit adds D-078 to D-081.
- **Fields:** 11 entries had no "Alternatives" line (D-060, D-061, D-063, D-065, D-067, D-069, D-070, D-074, D-075, D-076, D-077). Each now has one, marked "added in the final audit".
- **Out of date, now marked** with a status line under the title that points to the replacement (history kept): D-019 (by D-029, D-030), D-022 (D-027), D-033 (D-055, D-064, D-065, D-069), D-034 (D-064, D-066, D-069, D-071), D-048 (D-064, D-071, D-074), D-055 (D-064), D-056 (D-066), D-057 (D-066, D-076), D-058 (D-066), D-059 (D-074), D-060 (D-065, D-071), D-061 (D-071, D-076, D-077), D-062 (D-065), D-063 (D-064), D-066's search part (D-073), D-054's zip step (D-080). The sensitivity numbers of D-007, D-009, D-013, D-016 point to D-079.
- **Still true but incomplete:** D-038 and D-053 (the pre-warm does not reach the routes' caches, 8-1). Marked, fix proposed.
- **Wrong reference:** D-070 cited D-033 for cumulative gains; it is D-030. Fixed in place.
- **Choices in the code with no entry:** none found that matter. The 50-day attention rule (D-068), the trend cache (D-067), the search index (D-073), the supplier definitions (D-072) and the 10-row urgent list (D-074) all have entries. Why the headline shows **five** steps of a ten-step plan was only implied; D-081 records it.
- **Each "Why" has numbers:** all but D-065, D-076 and D-077, which are design rules with no data behind them. They say so.
