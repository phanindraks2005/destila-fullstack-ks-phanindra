# Phase 4 report: the screens

> **History:** written at the end of Phase 4; test counts and status are from that time. The screens were redesigned in UI v3 (v1.2), and the linked screenshots show that final UI, not the one described here.

Six screens for the plant head, built on the Phase 3 engine without changing a number. Each screen answers one question in ten seconds, on a projector, in plain words.

```bash
npm run dev                        # http://localhost:3000 (pre-warms December at start)
npm run e2e                        # 19 Playwright tests (PW_CHANNEL=chrome to use the installed Chrome)
```

## The screens

| # | Screen | Screenshot (1440×900) |
|---|---|---|
| 1 | **Month overview** `/?month=2026-12&asOf=2026-12-15`. Score, likely range, units and ₹ not expected on time, the plan bar, "Why it's low", what to do first, a chart per build day. January draft: "What should we start now?" | [01-month-overview.png](screenshots/01-month-overview.png) |
| 2 | **Drill-down**: month → day → order → product → parts → PO → supplier, in a side panel with a breadcrumb. Every level is in the URL; Back closes one. | [02-drilldown-parts-po.png](screenshots/02-drilldown-parts-po.png) |
| 3 | **Action plan** `/actions`: staircase, the ten steps with owner, gain, act-by and needed-by, urgency badge, "What's mine" filter, "Already assumed in the score" | [03-action-plan.png](screenshots/03-action-plan.png) |
| 4 | **What-if** `/what-if`, and inline on every part and PO in the drill-down: old score, new score, change, orders that gain, Reset | [04-what-if.png](screenshots/04-what-if.png) |
| 5 | **How the score works** `/how-it-works`: plain-words method, diagram, settings, back-test, reliability chart | [05-how-the-score-works.png](screenshots/05-how-the-score-works.png) |
| 6 | **Data quality** `/data-quality`: 863 loader issues by type, what was done, the rows behind each | (smoke-tested; no screenshot asked) |

![Month overview](screenshots/01-month-overview.png)

## The 10-second check

For each screen: the one sentence a plant head should take away, and what the biggest text on the screen says. Two screens failed the check and were changed in this phase.

| Screen | The sentence to take away | Biggest text on screen (after fixes) | OK? |
|---|---|---|---|
| Month overview | About a quarter of December's plan will be built on time. | **24.6%** + "December: about 25% of the plan will be built on time." | ✅ |
| Month overview, January draft | About 28% of January's draft could be built on time, if we start these orders now. | **28.1%** + "January (draft plan): about 28% of it could be built on time." with "What should we start now?" right below | ✅ |
| Drill-down, product level | This product line will not make its day, and this one part is why. | "About **0** of 50 expected on time, held back by induction glass top 280x350." | ✅ after fix |
| Drill-down, PO level | When this PO will really arrive. | "Promised 11 Oct (65 days ago). This supplier is usually about 3-4 weeks late. Expected around 11 Jan." | ✅ after fix |
| Action plan | Do these five things and December goes from 24.6% to 30.9%. | **30.9%** + "Do these 5: December goes from 24.6% to 30.9%." | ✅ |
| What-if | If PO-4827 arrives on 18 Dec, December goes to 27.6%. | **27.6%** + "If PO-4827 (Sunrise Glass Works) arrives on 18 Dec, December would be at 27.6%." | ✅ after fix |
| How the score works | The score can be trusted: it said 35.9% for November, and 34.4% was built. | **35.9%** + "On 1 Nov the score said 35.9% of November would be built on time. 34.4% was." | ✅ |
| Data quality | The data had 863 problems; every one was handled and nothing was changed silently. | **863** + "data problems found and handled. Nothing was changed silently." | ✅ after fix |

The fixes:
- **Drill-down:**
  - The panel title (a product or PO name) was the biggest text. It is now 24 px, and each level's lead sentence is 28 px.
  - The product level's sentence now names the part holding the line back.
- **What-if:** the headline said "With this change…". It now names the change.
- **Data quality:**
  - The big "863" was outside the heading, so the H1 read "data problems found and handled when the files were loaded."
  - The H1 now carries the number for screen readers, plus the second half of the message: "Nothing was changed silently."

The smoke tests pin every headline sentence above (except the drill-down levels, which `e2e/drill.spec.ts` covers by title).

## Numbers agree everywhere

| Where | December as of 15 Dec |
|---|---|
| Overview headline | 24.6%, about 6,150 of 24,950 units, likely 23–27%, ₹17.1 crore of ₹22.8 crore not expected on time |
| Plan bar = day table month row | built on time 2,660 / expected on time 3,490 / at risk 10,810 / already lost 7,990 (sum 24,950) |
| Action plan | 24.6% → 30.9% after 5 → 31.9% after 10 (+1,800 units, +₹1.89 crore) |
| What-if (PO-4827 arrives 18 Dec) | 24.6% → 27.6%, +724 units, SO-168 69 → 793 |
| How it works | December is 24.6% (as of 15 Dec); back-test November 35.9% predicted, 34.4% built |
| `npm run score` (CLI) | 24.6% [23.1–26.6], 6,150 units, the same 10 steps |

Every displayed column with a total is apportioned (largest remainder), so the rows add up exactly (D-039). `e2e/totals.spec.ts` checks it for December, November and the January draft:
- the day rows sum to the month row in all six columns;
- every row's four parts equal its plan;
- the month row equals the plan bar's label and legend;
- the headline shows the same totals.

## Which skill did what

| Order | Skill | What it did here |
|---|---|---|
| 1 | **frontend-design** | Wrote the visual direction before any code ([UI_DIRECTION.md](UI_DIRECTION.md)): the shop-floor planning board, floor-tape yellow for "now", Barlow / Barlow Condensed, one huge number per screen, no card grid. Its review against the brief removed the first draft's navy + Inter, its four KPI cards and its 01/02/03 numbering on reasons. |
| 2 | **ui-ux-pro-max** (+ **ui-styling**, **design-system**) | `--design-system` suggested navy `#1E40AF` + Fira Sans/Fira Code: rejected as the generic dashboard default (D-033). UX guidelines used: contrast, focus rings, 44 px targets on main controls, deep linking, predictable Back. **ui-styling**: added the shadcn (Base UI) badge, dialog, sheet, table, tooltip, skeleton, toggle-group, select, input, label, separator. **design-system**: three-layer tokens (primitive → semantic → component) in `app/globals.css`. |
| 3 | **dataviz** | Picked each chart's form (plan bar instead of gauge, stacked day bars, step line, lateness histogram, reliability scatter). Ran the palette validator: the first palette failed (blue under the chroma floor, amber text 2.94:1); the final four colours pass all six checks. Hatch texture for at risk / lost, 2 px gaps, 4 px rounded ends, legends plus direct labels, table views. |
| 4 | **design:ux-copy** | The glossary (D-035): "likely between", "possible futures", "the part holding it back", "already lost", "still possible"; every button, empty state and error ("what happened + what to do", no stack trace). |
| 5 | **impeccable** | Critique and polish on the running screens (one context, no sub-agents, as agreed). Fixes: the PO "Promised" date (first open line, not the earliest), the reason detail repeating the part name, uneven chart ticks, hard-to-read labels on hatched segments, drill links missing month/as-of, "·" separators, "at risk" rupee wording, the rounding footnote (replaced by exact apportioning), January's start-now list ordered by gain. Its detector flagged a `border-l-4` callout; replaced. Re-run clean. |
| 6 | **design:accessibility-review** | WCAG 2.1 AA audit, 9 findings, all fixed: [ACCESSIBILITY.md](ACCESSIBILITY.md). |
| 7 | **webapp-testing** | Playwright: smoke per screen, totals, drill-down URL and Back, keyboard focus, the five screenshots. Its method (wait for the network to settle, inspect, act) in TypeScript `@playwright/test` rather than its Python examples, to match the repo (D-043). It also caught a real bug: with reduced motion on, the plan bar and the staircase line were still invisible when the page looked ready. They now follow the setting (`isAnimationActive="auto"`, same start state on server and client). |

## Accessibility fixes

From [ACCESSIBILITY.md](ACCESSIBILITY.md):
1. **Drill-down focus** (critical). Keyboard focus stayed behind the panel. It now moves to the panel's title on open and on every level change, and Escape returns it to the opener.
2. **What-if focus** (critical). Add, Work out, Remove and Reset each dropped focus to the top of the page. Focus now moves to the next sensible control, and busy buttons use `aria-disabled`.
3. **Charts as tab stops.** Recharts made each chart an unnamed `role="application"` in the tab order. That layer is now off, and each chart's numbers are on the page as text or a table.
4. **Drill rows.** They were focusable `<tr>`s labelled with internal ids. The first cell is now a real button, named by its content.
5. **Live results.** What-if results are read out by a live region that is always on the page, and the "What's mine" filter announces itself.
6. **Contrast fixes:**
   - input borders 1.8:1 → 3.7:1;
   - the today line gets a graphite core (yellow alone was 1.6:1);
   - pale supplier bars get an amber outline.
7. **Headings.** The 404 and error pages now have an H1.

Contrast on every text and badge pair passes AA; the tightest is the "good" badge at 4.51:1. Reflow at 200% zoom (720 px): no horizontal scroll on any screen.

## Tests

| Suite | Result |
|---|---|
| `npm test` (Vitest) | **72 passed** (7 files). The golden real-data suite now has a 120 s timeout (D-043). |
| `npm run e2e` (Playwright, Chrome) | **19 passed** (about 1.7 min). Smoke ×8, totals ×3, drill ×3, screenshots ×5. |
| `npm run backtest -- --source csv` | All 66 table rows identical to [03_BACKTEST.md](03_BACKTEST.md) |
| `npm run score -- --source csv --asOf 2026-12-15 --month 2026-12` | Identical to [PHASE_3_REPORT.md](PHASE_3_REPORT.md): 24.6% [23.1–26.6], steps 27.4 / 28.9 / 29.9 / 30.3 / 30.9 / 31.1 / 31.3 / 31.6 / 31.8 / 31.9 |
| `DATABASE_URL= npm run build` | Passes with no database (5 partial-prerender pages, 7 dynamic API routes) |
| `npm run typecheck`, `npm run lint` | Clean |

One thing to know about the unit tests:
- On this machine, three golden tests first failed with Vitest's 5 s timeout. The back-test took 58 s today; Phase 3 measured 16 s.
- To rule out Phase 4, the **committed Phase 3 code** was run in a temporary worktree. It failed the same three tests with the same timings.
- So the cause is the machine's speed, not the new code. No value assertion failed. The fix is a test timeout, not an engine change.

## Engineering notes

- **Server components** read data through `lib/server/views.ts`. It turns failures into plain sentences: database down, no plan, or generic.
- **Client components** are used only for interaction: drill-down, what-if, filter, charts. They call the typed client `lib/ui/api.ts`.
- **Loading and error states:**
  - every page streams behind a skeleton in its own shape;
  - every client fetch has loading, error and empty states;
  - `app/error.tsx` has a retry button and never shows a stack trace.
- **URL state** with `history.pushState` (D-037). Back closes one drill level; deep links open any level.
- **Pre-warm** in `instrumentation.ts` (D-038). December's score and plan are ready about 7 s after the server starts, the back-tests about 10 s after.
- **Responsive** down to 1280 px as asked, and it still reflows at 720 px.

## Known UI gaps

- **No dark theme.** The projector brief made light the default, and a dark theme would need its own validated palette (dataviz rule).
- **Mouse-only extras:** the day chart's bars and the plan bar's tooltips. The same numbers and actions are one click away by keyboard: the "Show the numbers by day" table, and the legend, which carries every value.
- **No real screen-reader pass.** Names, roles and live regions were checked from the DOM, not with NVDA or VoiceOver.
- **Slow first product level.** Opening a product level the first time can take several seconds on the dev server while the API works out that line. The overview, plan and back-tests are pre-warmed; product and PO levels are not.
- **The inline what-if tries one change at a time.** Combining changes is done on the What-if screen. The inline form links there with the change filled in.
- **Not designed for phones.** It is a review-room tool.
- **One process at a time on PGlite.** It lets one process open the database, so `npm run score`/`backtest` from the database need the dev server stopped, or `--source csv`.
- **Screenshots use reduced motion** so every number is final. With motion on, the headline counts up and the bar fills once on load.
- **Not started:** the Value Chain Inbox (bonus), as instructed.

## Decisions made in this phase

New entries in [DECISIONS.md](DECISIONS.md):

| Id | Decision |
|---|---|
| D-033 | Visual direction: shop-floor board, light theme, Barlow; ui-ux-pro-max's navy/Fira rejected |
| D-034 | Chart choices and the validated palette (hatched at risk / lost) |
| D-035 | Words: one glossary, no statistics on screen |
| D-036 | What is hidden from the screen (raw P10/P90, run counts, value score, line ids) and why |
| D-037 | Drill-down state in the URL with `history.pushState` |
| D-038 | Cache pre-warm in `instrumentation.ts` |
| D-039 | Exact rounding (largest remainder): rows and columns add up on screen |
| D-040 | No `AGENTS.md` (`agentRules: false`, `experimental.agentUpgrade: false`), no dev badge |
| D-041 | Engine additions for the screens (`poDetail`, action fields, three API routes); no number moved |
| D-042 | Accessibility: the panel manages its own focus; charts are not tab stops |
| D-043 | End-to-end tests in TypeScript Playwright; real-data unit tests get 120 s |

Not committed: `.claude/launch.json` (the desktop app's preview config) is now in `.gitignore`. `data/` and `.pglite/` stay ignored.
