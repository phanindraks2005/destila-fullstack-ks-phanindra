# UI v2 report: "dark command centre"

> **History:** this is not the current design. It was replaced by UI v3: see [design-v3/DESIGN.md](design-v3/DESIGN.md) and [UI_V3_REPORT.md](UI_V3_REPORT.md).

Built on branch `ui-v2`; UI v3 was built on top of it, so it reached `master` with v1.2. No engine, API or number changed: the redesign is presentation only. Checks: 98 unit tests, 45 e2e tests, `npm run backtest` (all 78 table rows identical to `03_BACKTEST.md`), typecheck, lint, and `next build` with no database all pass.

## 1. First critique of the v1 UI (impeccable, before any change)

⚠️ DEGRADED: single-context (sub-agents were not used, as agreed for this project in Phase 4; Assessment A was written before the detector ran).

Screens reviewed from fresh 1440×900 captures in [screenshots/v2/before/](screenshots/v2/before/) (all nine views) plus full-page captures of each.

### Design health score

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 3 | Loading and "working out" states are clear; the month/as-of controls float in a second header row and are easy to miss |
| 2 | Match system / real world | 4 | Plain factory words everywhere ("already lost", "the part holding it back"); no statistics vocabulary |
| 3 | User control and freedom | 4 | Every drill level and filter in the URL; Back closes one level |
| 4 | Consistency and standards | 3 | Three different "big number + sentence" layouts behave the same, but bar styles differ per screen (grey bars in the inbox, gradient-free blue step line, hatched stacks) |
| 5 | Error prevention | 3 | What-if guards repeat clicks; date input accepts any day in range |
| 6 | Recognition rather than recall | 2 | Navigation is six text tabs with no icons; the active month is a small segmented control far from the content; on long pages the header scrolls away and the reader loses "which month am I in" |
| 7 | Flexibility and efficiency | 3 | Deep links, keyboard paths, "What's mine"; no persistent navigation for quick switching |
| 8 | Aesthetic and minimalist design | 2 | Correct and calm, but grey and flat: one long document column, every section the same weight, charts in default Recharts style |
| 9 | Error recovery | 4 | Plain sentences with what to do |
| 10 | Help and documentation | 3 | "How the score works" is thorough; in-context help is limited to captions |
| **Total** | | **31/40** | **Good: solid, under-designed** |

### Design specificity verdict

**LLM assessment.** The words are authored for this factory; the look is not. Take the copy away and the layout is a generic report: paper background, one headline, then sections stacked down a single column with hairline rules. The v1 direction ("shop-floor planning board", floor-tape yellow) only survives as a 6 px yellow bar in the logo and the today line. Nothing on screen says "control room". The overview is 2,250 px tall at 1440 px wide: the day chart, the most visual thing on the page, starts below the second scroll.

**Deterministic scan.** `impeccable detect --json app components`: **0 findings** (no AI-slop patterns, no banned CSS). The problems are compositional, which a detector does not see.

### Overall impression

Trustworthy and readable, but it reads as a printed report, not as an app someone runs a morning review from. The single biggest opportunity: turn the long document into a **dashboard of distinct surfaces** with a fixed frame (navigation + month + date always visible), so the 10-second answer, the shortfall breakdown, the causes and the actions are all inside the first screen.

### What is working

1. **One number, one sentence.** "24.6%" with "December: about 25% of the plan will be built on time" passes the 10-second test on every screen. Keep it.
2. **Status is never colour alone.** Hatched at-risk/lost, icon + word badges, validated palette. Carry this over exactly.
3. **Cause → answer pairing.** Every "why it's low" item ends in its plan step or an honest "no action". That is the product's best idea.

### Priority issues

- **[P1] Document layout instead of an app frame.** The top tabs and month/as-of controls scroll away; content is one 1,280 px column of stacked sections. *Why:* in a review meeting people jump between screens and months; they lose their place. *Fix:* fixed left sidebar (icon + label, collapsible), sticky top bar with month switch, as-of date and theme toggle; content as a grid of cards. *Command:* `/impeccable layout`.
- **[P1] The main chart is below the fold and generic.** The day chart is a default stacked bar chart 1,600 px down the page. Past and future days differ only by a grey band. *Why:* "which days are lost, which are still winnable" is the second question everyone asks. *Fix:* a month calendar heatmap (one tile per day, past vs future clearly different, today highlighted, click = drill), with the stacked bars as a toggle, placed in the first two screens. *Command:* `/impeccable bolder`.
- **[P2] The hero is typographic only.** The score has no shape: the likely range (23–27%) is a phrase in grey text. *Fix:* a radial gauge whose arc fills to the score, with the likely range drawn as a band on the arc. *Command:* `/impeccable bolder`.
- **[P2] Grey bars everywhere carry no meaning.** "Why it's low" impact bars and the inbox bars are `foreground/70` grey; the step chart is a thin blue line on a grid. *Fix:* one signature accent for "what we can act on", status colours only for status, soft gradient area under the staircase, labels on the steps. *Command:* `/impeccable colorize`.
- **[P3] The inbox stages are a bar list.** Stages are a sequence (PO not raised → … → received short), but they are drawn as a ranked list. *Fix:* a horizontal pipeline with counts, each stage a filter. *Command:* `/impeccable layout`.

### Persona red flags

- **Plant head on a projector (project persona).** Reads the hero fine. Loses "which month is this" after one scroll. Cannot see the day picture without scrolling twice.
- **Buyer on a laptop (Rohan Mehta).** My work is a long table; the five calls are rows, not things you could tick off. The PO for the call is hidden in a sub-table.
- **Keyboard user (Alex, power user).** Good: skip link, focus management. Missing: a way to switch screens without tabbing through the whole header each time on long pages (a sidebar fixes this: it is always the first landmark).

### Minor observations

- Month buttons are 14 px of grey text inside a hairline box; "Dec" selected is the only dark element in the header, so it reads as a button, not a state.
- `▸ Show the numbers by day` is the only way to the table and sits under a 380 px chart.
- The What-if result compares two numbers in plain text; there is no visual "before → after".
- The drill-down parts table is wide and dense; the part holding the line back is a pink row, but you have to read the table to see that most parts are fine.

### Questions to consider

- What if the overview fitted the plant head's whole morning question (score, shortfall, causes, first actions) inside 1440×900?
- What would this look like on the wall of a control room, and what of that survives on a washed-out projector? (Answer: a dark default and a one-click light "Presentation" theme.)
- Does every chart need axes, or do most of them need direct labels?

## 2. Direction

Written before any code: [UI_DIRECTION_V2.md](UI_DIRECTION_V2.md). In short: the plant's control room. A deep charcoal-navy wall (#0D131A) of panels one step up (#151C25, #1B2430) with hairline borders; floor-tape yellow (#F5C518) as the one accent, reserved for "now" (today, the named step, focus, the logo); status colours only for status (built on time green, expected on time blue, at risk amber + hatch, already lost red + hatch); big tabular Barlow Condensed numerals; motion as one entrance per screen plus numbers that count up. The light **Presentation** theme is the v1 palette, one click away. Decisions: D-055 to D-063.

## 3. What changed, screen by screen

Every number, sentence and link from v1 is still there. Before = v1 (light, the only theme it had); after = v2 dark and Presentation. All at 1440×900.

| Screen | What changed | Before | After: dark | After: Presentation |
|---|---|---|---|---|
| **Frame** (all screens) | Left sidebar with icons (collapsible, saved), sticky top bar with screen name, month, as-of date, theme button. Content in a 12-column grid of cards. | | | |
| **1 Overview** | Dial with the score, built + expected arcs and the likely range as a band; sentence beside it; plan bar under it. Four tiles (built, still to build = expected + at risk, lost) with mini bars that add up to the plan. "Month at a glance" calendar heatmap with a Bars toggle; "Why it's low" as ranked impact bars with icon squares and answer boxes; "What to do first" with a mini staircase and the top five. Score, shortfall, causes and first actions now start in the first screen. | [before](screenshots/v2/before/01-overview.png) | [dark](screenshots/v2/after/dark/01-overview.png) | [presentation](screenshots/v2/after/presentation/01-overview.png) |
| **2 Drill-down: line** | Floating sheet on a scrim; breadcrumb chips; a parts strip (one tile per part by status; the part holding it back wider, red border, "Holding it back"); table heads on the raised surface. | [before](screenshots/v2/before/02-drilldown.png) | [dark](screenshots/v2/after/dark/02-drilldown.png) | [presentation](screenshots/v2/after/presentation/02-drilldown.png) |
| **3 Drill-down: PO** | PO timeline (raised → approved → promised → expected, expected window as a band, overdue hatched, Today marker); owner with initials; supplier's lateness record in its own panel with a styled tooltip. | [before](screenshots/v2/before/03-drilldown-po.png) | [dark](screenshots/v2/after/dark/03-drilldown-po.png) | [presentation](screenshots/v2/after/presentation/03-drilldown-po.png) |
| **4 Action plan** | Hero staircase: gradient area, score at every step, "After 5: 30.9%" in tape. "When to act" timeline. Step cards with owner initials, urgency chips, gain after the steps above (large) and alone; first five bordered in tape. | [before](screenshots/v2/before/04-action-plan.png) | [dark](screenshots/v2/after/dark/04-action-plan.png) | [presentation](screenshots/v2/after/presentation/04-action-plan.png) |
| **5 What-if** | Hero card; the change form and the result as two cards; before and after dials side by side with the change counted up between them; bars for the orders that change. | [before](screenshots/v2/before/05-what-if.png) | [dark](screenshots/v2/after/dark/05-what-if.png) | [presentation](screenshots/v2/after/presentation/05-what-if.png) |
| **6 How the score works** | Same content in cards: hero, the formula, the five-step method as numbered tiles, settings and back-test tables with raised heads, reliability chart with a styled tooltip, limits. | [before](screenshots/v2/before/06-how-it-works.png) | [dark](screenshots/v2/after/dark/06-how-it-works.png) | [presentation](screenshots/v2/after/presentation/06-how-it-works.png) |
| **7 Data quality** | Hero card; one tile per kind (broken, suspicious, worth knowing) with its count and meaning; the problem table in a card. | [before](screenshots/v2/before/07-data-quality.png) | [dark](screenshots/v2/after/dark/07-data-quality.png) | [presentation](screenshots/v2/after/presentation/07-data-quality.png) |
| **8 Problems inbox** | Headline card; count-once note in a box under it; the seven stages as a pipeline of filter buttons; customers and severity as bars; owners as cards; the problem tree in a card. | [before](screenshots/v2/before/08-inbox.png) | [dark](screenshots/v2/after/dark/08-inbox.png) | [presentation](screenshots/v2/after/presentation/08-inbox.png) |
| **9 Inbox: My work** | Owner picker as initials chips; "Call first" as numbered supplier cards with their POs inside (the first in tape); our plan's top action in its own panel; the urgent list in a card. | [before](screenshots/v2/before/09-inbox-my-work.png) | [dark](screenshots/v2/after/dark/09-inbox-my-work.png) | [presentation](screenshots/v2/after/presentation/09-inbox-my-work.png) |

The README's seven screenshots in `docs/screenshots/` are re-taken by the same test, in the dark theme.

## 4. Which skill did what

| # | Skill | Used for |
|---|---|---|
| 1 | **impeccable** (critique) | The v1 critique in section 1: Nielsen scores, specificity verdict, detector scan (0 findings), priority issues that became the plan. |
| 2 | **frontend-design** | `UI_DIRECTION_V2.md` before coding: concept, palette, type scale, spacing and radius hierarchy, motion, chart style; then a review of the plan against generic defaults (dropped: a violet accent, a #0B0B0F canvas, white labels inside marks, one radius on every card, calendar coloured by majority status). |
| 3 | **design-md** | Read the Linear and Stripe systems for dark craft: surfaces that step up in lightness instead of shadows, 1 px hairlines, one accent used sparingly, a top-edge highlight on cards. Taken as principles, not copied (no purple). |
| 4 | **ui-ux-pro-max** (design-system, ui-styling) | Three-layer tokens in `app/globals.css` (primitives `--d-*` / `--l-*` → semantic shadcn names → component tokens such as `--heat-*`, `--on-mark`, `--glow-score`), the `dark`/`presentation` variants, restyled shadcn primitives (tooltip, sheet). |
| 5 | **dataviz** | Every chart: palette validated for both themes (lightness band, chroma, CVD ΔE, contrast), the dial, the calendar ramp (one hue, ink flips at step 4), staircase labels (selective, not on every point), stacked bars with 2 px gaps and hatches, pipeline and owner bars, histogram, PO timeline; hover tooltips on all of them. |
| 6 | **web-interface-guidelines** + **design:accessibility-review** | Review of the result: theme-color meta per theme, native select colours, `overscroll-behavior: contain` on the sheet; axe on all views and both themes, keyboard pass, contrast table (section 5). |
| 7 | **impeccable** (polish + re-critique) | Final pass at 1440 and 1280 px and with the rail collapsed: the dial's range band redrawn, the first staircase label moved off the axis, the heavy yellow fill on highlighted steps in Presentation toned down; detector scan again (0 findings); the re-critique in section 6. |
| 8 | **webapp-testing** | The e2e suite run against the dev server: 45/45 pass. Selectors changed only where the markup did (the plan bar legend → the four tiles), no expected number touched; the screenshot test extended to nine views × two themes. |

## 5. Accessibility results (both themes)

Full tables: [ACCESSIBILITY.md](ACCESSIBILITY.md), section "UI v2".

- **axe-core, WCAG 2.1 A + AA, nine views × two themes: 0 violations** after the fixes. Before the fixes it found one rule (label in name, 2.5.3) on the calendar days, the inbox pipeline, owner cards and bars (the bars had it in v1 too) and the "Why it's low" links: all now named by their visible text.
- **Contrast:** every text pair ≥ 5.09:1 in dark (body 14.41:1 on cards), every mark and control edge ≥ 3.69:1; Presentation keeps the v1 values plus the new calendar ramp (≥ 4.92:1). Focus outline raised from 50% to full strength (blue on white was 2.2:1, now 6.12:1).
- **Keyboard:** skip link, rail, top bar, then content; a visible 3 px outline at every stop in both themes; theme toggle works with Enter and keeps focus; drill-down focus and Escape unchanged (e2e).
- **Reduced motion:** entrance, dial fill, count-ups and hover lifts off; numbers render final.
- **Colour never alone:** hatches for at risk and lost in both themes, icon + word badges, ticks on done days and selected filters, "Today" written, "Holding it back" written.

## 6. Re-critique of v2 (impeccable, after the polish pass)

⚠️ DEGRADED: single-context, as in section 1.

| # | Heuristic | v1 | v2 | What moved it |
|---|---|---:|---:|---|
| 1 | Visibility of system status | 3 | 4 | Month, as-of date and screen always visible in the sticky bar; today ringed in the calendar and timelines |
| 2 | Match system / real world | 4 | 4 | Same plain words; floor-tape accent for "now" |
| 3 | User control and freedom | 4 | 4 | Unchanged: URL state, Back, Escape |
| 4 | Consistency and standards | 3 | 4 | One card system, one radius hierarchy, one status palette across all charts |
| 5 | Error prevention | 3 | 3 | Unchanged |
| 6 | Recognition rather than recall | 2 | 4 | Sidebar with icons, active screen marked; calendar shows which days are gone without reading |
| 7 | Flexibility and efficiency | 3 | 4 | Screens one click from anywhere; collapsible rail; one-click Presentation |
| 8 | Aesthetic and minimalist design | 2 | 4 | Dashboard of distinct surfaces; the overview's whole morning answer starts in the first screen; colour carries meaning only |
| 9 | Error recovery | 4 | 4 | Unchanged plain messages, restyled |
| 10 | Help and documentation | 3 | 3 | Unchanged |
| **Total** | | **31/40** | **38/40** | **Excellent: minor polish left** |

**Detector:** `impeccable detect --json app components`: 0 findings (before and after).

**What still could be better (not done, out of scope or a judgement call):**
- The calendar's day tiles are 72 px tall; on a 1280 px screen with the rail open the month card is tight. Collapsing the rail fixes it; a denser tile could too.
- The overview's right column (Why it's low) is taller than the left in December; on short months the cards end unevenly. A masonry layout would fix it at the cost of reading order.
- The native date input keeps the browser's own look in both themes (a custom picker is a lot of risk for a date field).
