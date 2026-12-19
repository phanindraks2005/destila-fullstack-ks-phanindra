# UI v3

Part 1 (design system, shell, Overview) is first; part 2 (search, suppliers, inbox, every other screen, release v1.2) follows it.

# Part 1: design system, shell, Overview

Built on branch `ui-v3`, cut from `ui-v2`; merged into `master` with v1.2. Built on the approved design in `docs/design-v3/` (the README and the six `.dc.html` mocks; the tokens are written down in `docs/design-v3/DESIGN.md`). Presentation only: no engine, parameter or API number changed.

## What was built

**Design system** (`app/globals.css`, D-064, D-065, D-069)
- One token layer for both themes. Per-theme primitives (`--d-*` near-black, `--l-*` warm paper) feed the semantic names v2 already used, which `@theme inline` maps into Tailwind. The five screens not yet redrawn (action plan, what-if, inbox, how it works, data quality) pick up the v3 palette and type with no code change.
- Archivo (variable, width axis) for text, with big numbers at weight 800 and 78-84% width. JetBrains Mono upper case at 11-12 px for labels, dates and IDs. Tabular figures on every number.
- Hairlines and no shadows: Tailwind's shadow scale is emptied, and overlays get a 1 px control-colour ring.
- Lime means only "good / do this". Focus rings use the text colour.
- Light theme: the approved mark colours stay; text in a status colour uses a darker step of the same hue.

**Shell** (`components/app/header.tsx`, D-066)
- A 216 px sidebar: two-tone ring wordmark, then Today, Action plan, What-if, Problems inbox, Suppliers (new; a placeholder page, `app/suppliers/`), How it works, Data quality, all with lucide icons. It collapses to icons, by keyboard too.
- A top bar on the page, not in a band:
  - mono "TUE 15 DEC 2026 / DECEMBER PLAN, FINAL" (January: "PLAN, DRAFT"). The date is the as-of control and opens a date picker.
  - "Search POs, orders, suppliers / Ctrl K". It opens in part 2; for now it is disabled, with a tooltip.
  - The month switch, and an icon-only theme button (sun in dark, moon in light) with an `aria-label` and a tooltip. The choice is remembered and dark is the default.

**Overview** (`app/page.tsx`, `components/overview/`)
1. **Needs attention** (`attention-strip.tsx`, rules in `lib/ui/attention.ts`, D-068). Up to four links, urgent or watch, two lines each, never cut off. As of 15 Dec:
   - "3 actions due today or late"
   - "4 POs not approved · oldest PO-4750 · 76 days"
   - "90 critical problems"
   - "SO-113 still in the plan · cancelled · 300 units"
2. **Readiness ring** (`readiness.tsx`, D-066). Four arcs in plan order: 2,660 / 3,490 / 10,810 / 7,990 units (11 / 14 / 43 / 32%), summing to the 24,950-unit plan. Each arc is labelled directly with a leader line. The centre shows "On time / 24.6% / likely 23 to 27%".
   - Hover or focus: the arc thickens, the others fade to 25%, and the centre shows that part with one sentence. At risk: "A part is not expected in time. Biggest: toughened glass 60cm black."
   - Click or Enter: the calendar panel becomes "At risk · 10,810 units across 21 orders", listing SO-168 Kitchenworks Distributors 2,081, SO-167 Metro Modular 1,571, …, each linking to its drill-down. "Back to calendar" or Escape returns, and focus goes back to the arc.
3. **Headline, units and rupees**, then the **score trend** (`score-trend.tsx`, `GET /api/score/trend`, D-067): "27.1% → 24.6% −2.5 pts", "range narrowed: 9 pts → 3.5 pts", with the likely range as a band. It loads after the page, behind a skeleton.
4. **"Five calls today lift it to 30.9%"** links to the action plan. **Copy today's brief** (`copy-brief.tsx`, `lib/ui/brief.ts`, D-070) copies three plain lines, shows "Brief copied" for 2 s, and falls back to `execCommand`, then to a selected text box.
5. **The month, day by day:** day number and on-time share, a thin bar (lost colour for days gone, at-risk colour for days ahead), today ringed in lime, Sundays empty. Pointing at a day writes, e.g., "Wed 23 Dec · 1,100 planned · about 224 expected on time · held back most by toughened glass 60cm black". Clicking opens the v2 drill-down.
6. **Do first:** the plan's first five steps (mono step number, action, owner · today / late / this week, gain in lime), headed "24.6% → 30.9%".
7. **Kept from v2, below the first screen:** the back-test note, January's "Start now", the by-day table (`day-table.tsx`), "Why it's low" with its answers, the drill-down sheet, URL state, Back.

**Removed:** v2's Overview headline card, dial, plan-bar tiles and calendar-heatmap/bar chart (`components/overview/headline.tsx`, `day-chart.tsx`).

## Skills used, and what each did

| Skill | What it did here |
|---|---|
| frontend-design | Kept the build to the approved spec, with no new direction. It flagged the generic tells to avoid (card on every block, glow on the score, arrows as text glyphs, mono everywhere), which became the D-065 rules. |
| design-md | Wrote the approved system down as `docs/design-v3/DESIGN.md` (tokens in front matter, layout and component rules in prose). |
| ui-ux-pro-max: design-system | The token architecture: primitive (`--d-*`/`--l-*`) → semantic (v2 names kept, new `strip`, `tile-hover`, `faint`, `leader`, `urgent`) → Tailwind `@theme inline`. |
| ui-ux-pro-max: ui-styling | The shell in Tailwind v4 and Base UI: sidebar, month segmented control (`aria-pressed`), date popover, search box with tooltip, icon-only theme button. Semantic tokens only, no raw hex in components. |
| dataviz | Ring (direct labels, fixed plan order, 3 px gaps, hover and focus states), sparkline (crosshair, band for the likely range, recessive axes) and calendar (position plus legend words, not colour alone). Its palette validator ran on the fixed palette; results are under "Open differences". |
| design:ux-copy | Reviewed every new label ("Needs attention", "Point at the ring, click to list", "Back to calendar", "Brief copied", the search tooltip, the Suppliers placeholder) against the plain-words glossary. |
| impeccable | Critique, then polish, of the built Overview against the design (below). Its detector found nothing in the Overview, shell or tokens. |
| design:accessibility-review + axe | axe on ten views in both themes (0 violations); a manual keyboard, focus, reflow (720 px) and contrast pass (`docs/ACCESSIBILITY.md`, UI v3). |
| webapp-testing | The Playwright specs: `e2e/overview-v3.spec.ts` (interactions), `e2e/a11y.spec.ts` (axe) and the screenshot run. |

### impeccable: critique and polish

The critique was done by one reviewer, not the skill's two separate assessments (no subagents were started). It compared the built Overview at 1440 × 900 and 1280 × 800 in both themes with the mocks' markup, inline styles and embedded data.

| Found | Fixed |
|---|---|
| 1280 px: in the calendar the day number ran into the share ("1437%") | Tiles get a 4 px gap and 7 px side padding below 1280 px |
| 1280 px: "PO-4919" broke at its hyphen in Do first | IDs are kept whole (`whitespace-nowrap` on `XX-1234`) |
| 1280 px: the search hint was cut to "Search POs, …" | "Search" below 1360 px, the full hint above (never cut off) |
| 1280 px: the "Expected" label sat 8 px from the headline | The ring gives back 14 px less below 1360 px |
| Acronyms lost their case mid-sentence ("held back most by bLDC motor 1350") | One `lowerFirst` (keeps acronyms) used everywhere, unit-tested |
| The attention links' two lines had no space between them in the text | `{" "}` between them |
| Browser defaults: scrollbar, caret, form-control accent | Set to the theme (`scrollbar-color`, `caret-color`, `accent-color`) |
| 70-day PO rule hid PO-4865 (68 days, past 99% of approvals) | Rule learned from the data: 50 days (D-068) |

## Tests and checks

| Check | Result |
|---|---|
| `npm test` | 119 passed (14 files). New: `tests/ui/attention.test.ts` (rules), `brief.test.ts` (format, `lowerFirst`), `trend.test.ts` (days, summary, paths), `overview-v3.test.ts` (real data: segments sum to the plan, 21 at-risk orders, 23 Dec's part, trend first point = the 1 Dec score and last = today's) |
| `npm run e2e` (`PW_CHANNEL=chrome`, against :3001) | 75 passed. New: `overview-v3.spec.ts` (hover and focus change the centre; click/Enter lists orders and Back returns; day hover line; attention links; trend; copy brief and its fallback; theme toggle remembered; sidebar), `a11y.spec.ts` (axe, 20 runs). `totals.spec.ts` (month total = sum of days = the ring) still green |
| `npm run backtest -- --source csv` | Every table row identical to `docs/03_BACKTEST.md` |
| `npm run typecheck`, `npm run lint` | Pass |
| `next build` with no database | Pass (`DATABASE_URL` pointing at a closed port; 17 pages, `/api/score/trend` dynamic, `/suppliers` static) |

## Screenshots against the design

Built: `docs/screenshots/v3/dark/01-overview.png`, `presentation/01-overview.png` (1440 × 900) and `01-overview-1280.png` in each (1280 × 800), plus every other screen in both themes.

The mocks need their design-tool runtime (`support.js`, not in the folder) to fill their templates, so they cannot be screenshotted whole from the repo. The comparison was made against their markup, inline styles and embedded data, and against the static parts that do render (shell, ring, headline, trend text, call to action). All of those match in position, size and colour at 1440 × 900.

Every number the mocks show is the same on the built screen except those listed below:
- 24.6%, likely 23 to 27%, the four arcs and their percentages.
- ₹17.1 crore of ₹22.8 crore.
- 27.1% → 24.6%, −2.5 pts, 9 → 3.5 pts.
- 30.9%.
- The five Do first steps and gains (+682, +389, +244, +92, +143).
- The at-risk order list (SO-168 2,081, SO-167 1,571, SO-169 1,437, …).
- The per-day shares, and 14 of 15 "held back most by" parts.

## Open differences from the design

1. **Unapproved POs: 4, not 2.** The mock hard-coded "PO-4785, PO-4800 · 70+ days". The rule is now learned from the data (50 days, past 99% of approvals) and finds PO-4750, PO-4785, PO-4800 and PO-4865, so it shows "4 POs not approved · oldest PO-4750 · 76 days" (D-068).
2. **21 Dec's blocking part:** the build says toughened glass 60cm black, the mock induction glass top. The build uses the engine's attribution, the same as "Why it's low": a line's at-risk units are shared among the parts that held it back, in proportion to how often each did. The two are close that day: SO-128 has 200 units short on the glass, and SO-167 has up to 214 short across two products.
3. **Do first wording:** the mock writes "Chase Shenzhen Brightway PCB, PO-4919" for steps 2-5 and "to ship PO-4827" only for step 1. The build says "Chase … to ship PO-…" for all five, so the action reads the same way every time.
4. **The as-of date is the date text itself** (a popover), not a separate control. A separate control wrapped the top bar to two rows at 1440 px.
5. **Text sizes:** body text the mock sets at 13 px is 14 px (the brief's floor); mono labels stay at 11-12 px.
6. **Strip second line** is mono upper case for every item (the mock mixes); at 1280 px some items wrap to three lines rather than cut.
7. **Colour-blind margin of the approved palette** (dataviz validator): dark at-risk/lost ΔE 13.6 for normal vision (floor 15), light 8.0 normal / 5.7 deutan. Not changed, because the palette is approved; colour is never the only signal (names on every arc, fixed order, gaps, position and legend words in the calendar, dot vs ring in the strip).
8. **Below the first screen** the v2 content (by-day table, "Why it's low", back-test note) is kept with v3 styling. The mocks stop at the first screen.
9. **Low-contrast borders by design:** control borders (1.28:1 dark) and leader lines are under 3:1. Controls are identified by icon and text, and labels by their own words (`docs/ACCESSIBILITY.md`).

## Not in part 1

Search (Ctrl K), the Suppliers screen and the inbox redesign (`Search.dc.html`, `Suppliers.dc.html`, `InboxBuyer.dc.html`, `InboxCEO.dc.html`) are part 2.


# Part 2: search, suppliers, inbox, every screen in v3 (v1.2)

Merged into `master` and tagged **v1.2**. Engine, parameters and back-test unchanged: `npm run backtest -- --source csv` prints 66 table rows and every one is in `docs/03_BACKTEST.md` as it is.

## 0. Fixes from the part 1 review

- **a) Trend band:** the band's fill is the design's expected colour (#7cb8d6) at **11%** in the dark theme, 16% in the light theme, through one token `--band-opacity` (D-071). I measured the part 1 band: it already used the design's 16% and the same geometry, so it was not drawn heavier than the file. It still read heavier, because 16% over the near-black page is a 1.35 : 1 step against 1.2 : 1 in the light theme. 11% gives the dark band the light theme's weight. If you want the file's 16% in dark as well, it is one token.
- **b) "Why it's low"** now matches Do first: one hairline panel, title and one-line summary; rows split by 1 px hairlines; mono rank 01-03; title 16 px semibold; units right-aligned in tabular figures with "units" in text-3; a 4 px solid bar, radius 2, hairline track, lost colour for days already gone and at-risk colour for parts, width relative to the biggest cause; description in text-2 14 px; "Across 4 orders" as an 11 px mono label. The best action is one line (lime arrow, "Best action · step 8:", the action, owner, "+52 units" in mono lime) and a small "See step 8" link. No action: a quiet text-3 line with a slash-circle icon and the exact sentence asked for.
- **c) Sweep:** everything replaced is listed in the next section.

### What the sweep changed (0c)

| Where | v1/v2 element | Now (v3) |
|---|---|---|
| `app/globals.css` | `.hatch-risk`, `.hatch-lost` (repeating-linear-gradient), `--hatch-mix`, `.float` shadow, `.glow-score`, `--shadow-float`, `--glow-*` | removed; `--band-opacity` added |
| `components/app/plan-bar.tsx` (drill-down day and order) | 28 px bar, hatched at risk and lost, % labels in little boxes | 8-12 px solid bar, 3 px gaps, legend with words and units |
| `components/drill/po-timeline.tsx` | hatched overdue stretch, glowing lime "today" pill, tinted card | solid lost-colour stretch, 2 px lime rule with a mono "Today" label, hairline panel, mono 01-04 milestones |
| `components/drill/supplier-chart.tsx` | faded bars mixed with `--hatch-mix`, outlined | solid at-risk bars, the usual bucket full strength and the rest at 35%; mono ticks |
| `components/whatif/result.tsx` | hatched "fewer" bar, v2 dials, "→" glyph | solid lost-colour bar, two small rings (D-076), lucide arrow |
| `components/drill/drill-panel.tsx` | pill breadcrumbs, boxed red callouts with 24 px icons, tinted part tiles with a ring, red-tinted holding row, float shadow | underlined text breadcrumbs, one-line notes (D-077), tiles on the tile surface with an urgent hairline for the holding part, nav-active holding row, no shadow |
| `components/overview/why-low.tsx` | icon tiles, hatched bars, boxed answer callouts | as in 0b |
| `components/app/states.tsx` | boxed error (red tint, 24 px icon), dashed empty box | one line with a 16 px icon |
| `components/app/card.tsx` | 12-16 px radius, 24-32 px padding, 20 px titles | 14 px radius, 16 × 22 px padding, 17 px titles |
| How it works | hero card with glowing 112 px number; numbered circles in boxed steps with floating arrows; filled formula chip | hero on the page; five columns split by hairlines with mono 01-05; outlined formula terms |
| Data quality | hero card with glow; three severity cards | hero on the page; three stats in a row; mono table heads |
| What-if | hero card with glow; boxed form; boxed change rows | hero on the page; plain form with mono labels; hairline rows |
| Overview, below the fold | "What really happened" in a bordered box; January "Start now" rows with initials and pill badges | one-line note; rows like Do first (mono number, owner · urgency, gain in mono) |
| `components/app/status.tsx` | pill badges with tinted fill | icon + word in the status text colour (D-075) |
| Action plan | `Card`, pill urgency badges, gradient staircase | panels, Do first rows, flat staircase (part 2, step 4) |
| Inbox | v2 bars, pipeline and owner tiles (`components/inbox/bars.tsx`, deleted) | the v3 overview (section 3) |
| `components/ui/dialog.tsx`, `sheet.tsx` | `backdrop-blur-xs`, black/10 overlay | theme scrim, no blur |
| Deleted as unused | `score-gauge.tsx`, `big-pct.tsx`, `inbox/bars.tsx`, `FirstActions`, `UrgencyBadge` | none |

## 1-4. What was built

- **Ctrl K search** (`Search.dc.html`, D-073): opens from the top-bar box or Ctrl K / Cmd K, Esc closes and gives focus back. It searches suppliers, POs, orders, parts and customers. A query naming one supplier shows Supplier, Purchase orders and "Orders waiting on Sunrise", one fact each (+682 if shipped, 69 days overdue, approve, 2,081 units at risk). Arrow keys wrap, Enter opens the PO's drill-down, the order, the part on its line, the supplier's row or the customer's problems. It is a combobox (`aria-activedescendant`) inside a focus-trapped dialog, with a live result count.
- **Suppliers** (`Suppliers.dc.html`, D-072): the headline; 16% of 2,120 PO lines arrived by the promise; typical delay 8 days domestic and 15 import. The table is worst first (most overdue lines), with supplier, lane, deliveries, typical delay (bar and days), on promise, open lines, overdue, oldest overdue and **Score expects** (the engine's own delay for that supplier, which was cheap: it is already computed). A row opens its open POs, each linking to the drill-down. The note says delivered-only history flatters slow suppliers and links to How it works. Everything is computed from data before the as-of date, and the date picker works.
- **Problems inbox** (`InboxCEO.dc.html`, `InboxBuyer.dc.html`, D-074): see D-074. All filters, search, URL state and the count-once totals work as before, and their tests pass.
- **Restyled:** action plan, drill-down (PO timeline kept), What-if (rings), How it works, Data quality, both themes.

## Skills used, and what each did

| Skill | What it did here |
|---|---|
| impeccable | Loaded at the end of the work (`context`, then its detector over every changed component, page and `globals.css`: **0 findings**), and its critique and polish rules for the in-thread review below. The detector was not run while the screens were being built. |
| (no skill) accessibility review | axe-core in Playwright on **24 views** (12 per theme, including search with results open and a supplier opened): 0 violations after fixes; keyboard paths covered by e2e. The `design:accessibility-review` skill was not loaded. |
| (no skill) UX copy | Every new label was checked against the plain-words glossary and the smoke test's banned words. The `design:ux-copy` skill was not loaded. |
| webapp-testing practice | The Playwright specs below. |

### Critique and polish (1280, 1440, 1920 px, both themes)

| Found | Fixed |
|---|---|
| 1280: My work's urgent list was cut off at the right (two columns too narrow for its 640 px minimum) | Columns side by side from 1400 px; below that Call first sits on top in two columns |
| 1280: the Suppliers headline wrapped to four lines beside three stats | Below 1400 px the headline takes its own row, with the stats under it |
| Action plan: score labels after step 5 sat on top of each other and on "After 5" | Labels up to the highlighted step and the last one only; the tooltip and the step list give the rest |
| Drill-down: 12 lime "In stock" tiles hid the one late part | In stock is drawn in the secondary text colour (D-075) |
| 1920: the suppliers' delay bars stretched to 560 px | Bar capped at 240 px |
| Inbox stage tiles and owner cards used 12-13 px text for values | 14 px values, 13 px captions |
| axe: label-in-name mismatch on the inbox's severity, stage, customer, owner and Call first buttons (their `aria-label` reworded the visible text) | Named from their content, with screen-reader-only words in place |
| axe: the owner counts on the action plan's filter chips were at 70% opacity (contrast) | Full colour |
| What-if: "179 → 181" used a text arrow | lucide arrow, read as "to" |

## Tests and checks

| Check | Result |
|---|---|
| `npm test` | **135 passed** (17 files). New: `tests/engine/scorecard.test.ts` (rounding, delays, on-promise, overdue, nothing read on or after the date), `tests/ui/search.test.ts` (ranking, the one-supplier layout, links), `tests/inbox/summary.test.ts` (phases cover the seven stages, values once, lead sentence, owners) |
| `npm run e2e` (Chrome, against the dev server, then against Docker) | **90 passed**. New: `e2e/v3-part2.spec.ts` (search by keyboard only: Ctrl K, typing, arrows with wrap, `aria-activedescendant`, focus trap, Enter opens the PO; search to a supplier's row; suppliers stats, worst-first order, open/close with Back, PO link; "Why it's low" rows, bar sizes and colours, no box; no gradient or SVG pattern on six screens), inbox (answer-first sentence, three phases with one biggest stage, owner card to My work, ten urgent rows, Call first filter), axe on 24 views, smoke for every screen |
| `npm run backtest -- --source csv` | 66 of 66 table rows identical to `docs/03_BACKTEST.md` |
| `npm run typecheck`, `npm run lint` | Pass |
| `next build` with no database | Pass (`DATABASE_URL` pointing at a closed port; 18 pages, `/api/search` dynamic, `/suppliers` partly prerendered) |

## Screenshots

Every screen in both themes at 1440 × 900 in `docs/screenshots/v3/{dark,presentation}/` (01-11, now with `10-suppliers` and `11-search`), the Overview also at 1280 × 800. The README's set `docs/screenshots/01-09` is the dark copy. All were taken from the production build in Docker, which has no dev overlay.

## Open differences from the design

1. **Suppliers' on-promise share:** Eastline 10% (mock 9%) and Kiran 18% (mock 17%). Lines not yet due and not delivered cannot be judged, so they are left out (D-072). Riddhi Siddhi and Shakti tie on overdue lines and are ordered by open lines, so their order is the reverse of the mock's.
2. **Column names:** the mock's "Open POs" and "Overdue" count PO lines, so the build says "Open lines". "Score expects" is an extra column.
3. **Typical delay rounding:** halves go to the even day (Patel 8.5 → 8, Sunrise 11.5 → 12); the mock rounds every half up.
4. **Search:** PO-4832 shows +66 if shipped (the action plan's own single gain on 15 Dec; the mock +74), and the second order waiting on Sunrise is SO-170 (the mock's SO-169 has no Sunrise line at risk).
5. **Inbox lead:** 194 of 518 problems are after the supplier (37%), so the sentence says "The biggest share is stuck after the supplier", not "Most". The mock's wording comes back on its own whenever a phase holds over half.
6. **My work:** the urgent list shows ten rows and "Show all 137 problems"; the mock shows a fixed slice.
7. **Dev-only console warning:** opening a page whose URL already has the drill-down open (`?po=…`) logs a hydration attribute warning in `next dev`. The dialog marks the page behind it `aria-hidden` before a streamed section hydrates. It is harmless and absent from the production build; no test reads console warnings.

## Release (v1.2)

Merged into `master` and tagged `v1.2`; the checks are in the table above. `v1.0` was not moved, and no `v1.1` tag exists locally or on GitHub, so none was touched.
