# Phase 5 report: review fixes and the problems inbox

> **History:** written at the end of Phase 5; test counts and status are from that time. The screens were redesigned in UI v3 (v1.2), and the linked screenshots show that final UI, not the one described here.

Phase 5 fixes six points from the Phase 4 review and adds the bonus screen, the **Problems inbox**, built from the company's value-chain export. No engine number changed: `npm run score -- --asOf 2026-12-15 --month 2026-12` gives the same 24.6% (23–27%), the same 6,150 units and the same 10 steps (step 5: +143 after the steps above, +27 alone). So the back-test was not re-run.

## The finding: the export repeats its money on every row

| | Rows added up | Counted once | Too high by |
|---|---|---|---|
| Value at risk (repeats per product build, 99 products) | ₹179.7 crore | **₹34.8 crore** | 5.2× |
| Order value (repeats per order, 46 orders) | ₹627.1 crore | **₹49.3 crore** | 12.7× |

- A product missing 9 parts has 9 rows, each with the product's full value. An order's value is on every row of the order.
- 12 rows (SO-128 / Chimney 60cm BLDC Black) have no value at all: the product is not on its order, so it has no price. The screen says "value unknown" and never counts it as ₹0.
- Every total on the screen counts each product once and each order once (D-046). The naive sums are on the screen too, named as what not to add up.
- In the data: two `inbox_value_repeated` issues and an `inbox_value_inconsistent` check that found 0 (865 issues, was 863). The full note, and how the inbox differs from our score, is in [02_DATA_NOTES.md §20](02_DATA_NOTES.md).

## Screenshots

| | |
|---|---|
| ![Inbox overview](screenshots/06-inbox-overview.png) | ![Inbox, my work](screenshots/07-inbox-my-work.png) |
| **06 Inbox overview.** "Products worth ₹34.8 crore are waiting on 518 part problems." Who is waiting, who holds it up, where it is stuck, how urgent: every bar filters. | **07 My work** (Rohan Mehta). "137 problems holding up products worth ₹24.4 crore. Call Neelkanth Foam first." Then the calls, each with its POs. |

01 (overview), 02 (drill-down) and 03 (action plan) were re-taken for the review fixes; 04 and 05 were re-taken in the same run and look the same.

## Fixes from the review

| # | Review point | What it says now |
|---|---|---|
| 1 | "Already lost" said the units were not built; 630 of 7,990 were built late | "Their day passed before they were built. 630 were built late." |
| 2 | Cards and plan bar used different words | Cards: "Built on time", "Still to build" ("3,490 expected on time, 10,810 at risk"), "Already lost", with the plan bar's swatches |
| 3 | Causes in "Why it's low" had no answer | Each shows its plan step (linked), "assumed in the score", or why there is none. The glass cause names PO-4800: approving it today "would be ready about 6 Jan, and it is first needed on 28 Dec, so it adds only about 1 unit on time" (D-044) |
| 4 | Action rows showed one gain | "+143 units on time after the steps above" and "Alone: +27", and one line on why they differ (D-045) |
| 5 | "Not ordered" did not say what the score assumes | "Not ordered. The score assumes it is ordered today from Eastline Glass Co.: it arrives and clears quality check about 12 Jan." |
| 6 | Truncated text could not be read | "Show more" wherever text is clamped, only when it is really cut |

## The inbox

- **Two modes, one toggle** (D-047). Overview for the CEO; My work for a buyer, with Call first (D-049).
- **The list:** Customer → Order → Product → Part, with counts and value counted once at every level, expand and collapse all, a sticky header, arrow keys.
- **Filters:** six multi-select menus with live counts, a search, removable chips, "Clear all". Counts are faceted: each list applies the other filters but not its own (D-048).
- **URL state:** every filter, the search and the mode; a copied link opens the same view, Back undoes a filter (D-051).
- **Link to our score:** each part opens our drill-down at that part (`part` URL key, D-050). The screen says the inbox is the company's own export, with a "How it differs" list.
- **Severity** is icon + word + colour: Critical red (octagon), Warning amber hatched (triangle), Watch blue (eye).

## Which skill did what

| Skill | Used for |
|---|---|
| frontend-design | The inbox inside the existing direction: one big number and one sentence per mode, bands rather than cards, Barlow, graphite |
| ui-ux-pro-max:ui-styling | Base UI popover and checkbox for the filter menus, chips, the segmented toggle, the sticky tree table |
| dataviz | Bar form for each question (not a funnel for stages: parts skip stages), direct labels, the severity palette checked with the validator (a grey Watch failed) |
| design:ux-copy | Headlines and labels in plain words: "Who is waiting", "Who holds it up", "Call first", "value unknown, not counted as ₹0" |
| design:accessibility-review | axe on six views at two widths, keyboard pass, contrast; six fixes ([ACCESSIBILITY.md](ACCESSIBILITY.md#phase-5-problems-inbox-and-review-fixes)) |
| impeccable (polish) | Found that bars in one list were drawn on different track widths (₹9.36 crore drawn shorter than ₹6.93 crore); all rows now share one grid |
| webapp-testing | The new end-to-end tests, in TypeScript `@playwright/test` as in Phase 4 (D-043) |

## Tests

- **Unit (Vitest): 94 pass.** New: `tests/inbox/model.test.ts` (16: count-once on fixtures, unknown values, filters, facets, tree sums, search, urgency, call-first, URL round trip; on real data the 179.7 / 34.8 and 627.1 / 49.3 sums, the 12 unknown rows, stage counts, plan links), `tests/ui/why-answer.test.ts` (4), 2 in `tests/engine/chasePlan.test.ts` (alternatives, ready-by dates).
- **End-to-end (Playwright, Chrome): 34 pass**, run on a freshly seeded database. New: `e2e/inbox.spec.ts` (6: headline and the repeated-values note; totals counted once in bars and every tree level; a bar filters and the counts follow; multi-select, shared link, Clear all, Back; search, expand and collapse, keyboard, link into the drill-down; My work), `e2e/review-fixes.spec.ts` (5, one per fix), 2 smoke, 2 screenshots.
- `npm run typecheck`, `npm run lint`: clean. `npm run build` passes with an unreachable database.

## Decisions made for you

- **Counts are faceted** (each list ignores its own filter), so picking a second customer is one click.
- **Owners overlap:** value by owner adds up to more than the total, and the screen says so rather than splitting a product's value between people.
- **Customers start collapsed in the list** (all six fit on one screen); a filtered list of 40 problems or fewer opens fully.
- **My work uses a flat list, not the tree:** one person's problems sorted by urgency answer "what next" better than a hierarchy.
- **Call first skips problems with no supplier** ("PO not raised", "BOM not approved"): there is no one to call. They stay in the urgent list.
- **On `/inbox` the header shows "Company export, as of Tue 15 Dec"** instead of the month and as-of controls: the export has one date.
- **Watch is blue, not grey:** grey failed the colour-blind check against amber.
- **The drill-down panel wraps Tab itself:** Base UI's trap missed "Show more" buttons that appear after it opens (D-045).
- **The e2e run used a second server** (`next start -p 3001` on a fresh database; `E2E_BASE_URL`, D-051) because PGlite allows one process and the dev server on port 3000 was already running. That dev server's database was seeded before Phase 5, so its Data quality page still says 863 until it is stopped and `npm run db:setup` is run.

## Decisions in this phase

D-044 (cause answers, plan alternatives), D-045 (both gains, Show more, "Not ordered"), D-046 (count-once rule), D-047 (two modes), D-048 (inbox charts and palette), D-049 (urgency order and Call first), D-050 (link to the drill-down), D-051 (URL state, e2e base URL).
