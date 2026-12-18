# UI v3, part 1: design system, shell, Overview

Branch `ui-v3`, cut from `ui-v2`, not merged. Built on the approved design in `docs/design-v3/` (the README and the four `.dc.html` mocks; the tokens are written down in `docs/design-v3/DESIGN.md`). Presentation only: no engine, parameter or API number changed.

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
