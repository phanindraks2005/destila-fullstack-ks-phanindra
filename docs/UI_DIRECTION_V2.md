# UI direction v2 · "Dark command centre"

> **History:** this is not the current design. It was replaced by UI v3: see [design-v3/DESIGN.md](design-v3/DESIGN.md) and [UI_V3_REPORT.md](UI_V3_REPORT.md).

Written before any v2 code (`frontend-design`), with the dark-UI craft notes from `design-md` (Linear, Stripe), tokens from `ui-ux-pro-max:design-system`, and every chart from `dataviz`. It replaces the look of [UI_DIRECTION.md](UI_DIRECTION.md), not its words, its numbers or its accessibility rules.

## Subject, audience, job (unchanged)

A kitchen-appliance factory's month plan. The plant head runs the morning review from it, on a projector or a call; buyers use the action plan and the inbox at their desks. Every screen still answers one question in ten seconds, with **one huge number and one sentence**.

## Concept: the plant's control room

v1 borrowed the production board by the line. v2 moves one floor up, into the **control room** that watches the whole plant: a dark wall of instruments, each a separate lit panel, one dial for the number that matters, and a strip of floor-tape yellow wherever the reader is *now*.

- **Instruments, not paragraphs.** The score is a dial. The month is a calendar of lamps. The shortfall is four gauges that add up to the plan. The plan's actions are a staircase you climb.
- **Floor-tape yellow stays the signature accent**, and only means "now / you are here": today in the calendar, the active screen in the sidebar, the step you are on, the glow behind the score. It is the one colour that is not a status.
- **Status lamps keep their meaning on every screen:** green built on time, blue expected on time, amber at risk (hatched 135°), red already lost (hatched 45°). Always with an icon and a word.
- **Not neon, not gamer.** No gradients as decoration, no glassmorphism, no glow on cards. Depth comes from surface steps and hairlines (Linear), restrained blue-tinted shadows only on things that float (Stripe).

## Palette

### Dark (default): "control room"

| Name | Hex | Role | Contrast |
|---|---|---|---|
| Canvas | `#0D131A` | page background: deep charcoal with a navy cast, never black | |
| Rail | `#10171F` | sidebar and top bar | |
| Panel | `#151C25` | cards (surface 1) | |
| Raised | `#1B2430` | hover, popovers, inputs, the drill-down sheet | |
| Hairline | `#283341` / strong `#36424F` | card borders, table rules / dividers that must be seen | |
| Ink | `#E6ECF2` | text, numbers | 14.4:1 on panel |
| Steel | `#9BA9B7` | secondary text | 7.2:1 on panel, 6.5:1 on raised |
| Input edge | `#66768A` | input and control borders (WCAG 1.4.11) | 3.7:1 on panel |
| Floor tape | `#F5C518` | the accent: now, active, focus ring | 10.5:1 on panel |
| Built green | mark `#2EA86A`, text `#4CC488` | built on time | text 7.8:1 |
| Expected blue | mark `#4F93E6`, text `#7DB2F2` | expected on time, links | text 7.8:1 |
| Risk amber | mark `#CF8E2A`, text `#E8AC4E` | at risk, always hatched | text 8.5:1 |
| Lost red | mark `#E8505A`, text `#F27A82` | already lost, always hatched | text 6.4:1 |

The four marks pass the `dataviz` validator in dark mode against the panel (lightness band 0.48–0.70, chroma, contrast ≥ 3:1, normal-vision ΔE ≥ 15). Amber↔red is 7.2 for deuteranopes: legal only with a second encoding, which they always have (two different hatches, plus icon and word). The first candidates failed: green and amber were too light for the dark band, and red↔amber was 14.3 for normal vision.

Labels inside coloured marks are canvas-dark (`#0D131A`, 5.1–6.7:1), not white: white on the dark-mode green is only 3.0:1.

### Light: "Presentation" (one click, for projectors and calls)

The v1 palette, unchanged and already validated: paper `#F7F8F6`, card `#FFFFFF`, graphite `#1F2933`, steel `#52606D`, the four status colours `#1E7B4F` / `#2563A8` / `#B7791F` (text `#8A5A0B`) / `#B42318`, floor tape `#F5C518` with a graphite core. The focus ring is blue in light (yellow is 1.6:1 on white) and yellow in dark. Presentation also turns off every glow and shadow tint: a washed-out projector shows only flat contrast.

## Type

- **Barlow** for text (400/500/600), **Barlow Condensed** 600/700 for numbers that are read across a room. Kept from v1 on purpose: road-sign shapes are the control-room voice too, and the brief asks for confident numerals. All figures tabular (`font-variant-numeric: tabular-nums`), including the hero, so a count-up does not jitter.
- Scale (1.25, 16 px base): 14 (smallest, captions and axis ticks) · 16 · 20 · 25 · 31 · 39 · 49, hero numerals 88–120 px inside the gauge. Nothing important below 14 px.
- Card titles 20 px / 600, sentence case. No all-caps eyebrows, no monospace labels, no "WORD — fragment" labels.

## Spacing, radius, depth

- 4 px grid: 4 · 8 · 12 · 16 · 24 · 32 · 48. Card padding 24, grid gap 16 (20 at ≥ 1440).
- Radius by hierarchy, not one radius everywhere: hero card 16, cards 12, tiles and calendar days 8, chips and inputs 6, status badges 4.
- Depth, from Linear: surfaces step up in small luminance steps (canvas → rail → panel → raised), each card has a 1 px hairline and a 1 px top highlight (`inset 0 1px 0 rgb(255 255 255 / 4%)`). From Stripe: blue-tinted shadow only on floating things (sheet, popover, tooltip): `0 16px 48px rgb(2 8 20 / 55%)`.
- Glow: only two places. The score numeral gets a soft tape-yellow text shadow (`0 0 32px rgb(245 197 24 / 22%)`), and the today tile / today line gets a 2 px tape ring with a faint halo. Off in Presentation and in forced-colours mode.

## Layout

Desktop-first, works at 1280 px (sidebar collapses to icons below 1360 px, or on demand), reflows at 720 px.

```
┌──────────┬───────────────────────────────────────────────────────────────────┐
│ ▌Plan    │ Overview          [Oct][Nov][Dec][Jan draft]  📅 As of 15 Dec  ☀ Presentation│
│ readiness├───────────────────────────────────────────────────────────────────┤
│          │ ┌ hero ───────────────────────────────────────────────────────────┐ │
│ ▌◉ Overview│ │  ╭───╮   December: about 25% of the plan will be built on time. │ │
│  ⚑ Action │ │ │24.6%│  Likely 23–27%: about 6,150 of 24,950 …                 │ │
│  ⚗ What-if│ │  ╰───╯   ████▓▓▓▓░░░░░░░░░░░▒▒▒▒▒▒▒  (the plan bar)            │ │
│  ☰ Inbox  │ └─────────────────────────────────────────────────────────────────┘ │
│  ? How it │ ┌built──┐┌expected┐┌at risk┐┌lost───┐   ← 4 tiles, mini bars add up│
│  ⛁ Data   │ └───────┘└────────┘└───────┘└───────┘                              │
│          │ ┌ Month at a glance (calendar | bars) ┐ ┌ Why it's low ──────────┐ │
│          │ │ Mo Tu We Th Fr Sa Su                 │ │ ▬▬▬▬▬▬▬ 7,990 lost      │ │
│          │ │ ▒▒ ▒▒ ▒▒ ▒▒ ▒▒ ▒▒ ── (past, hatched) │ │   → no action           │ │
│          │ │ ▒▒ ┃▇▇ ▇▇ ▇▇ … (future, solid)      │ │ ▬▬▬ glass 60cm 1,970    │ │
│          │ └──────────────────────────────────────┘ └─────────────────────────┘ │
│  «       │ ┌ What to do first: mini staircase ───── + top 5 steps ──────────┐ │
└──────────┴───────────────────────────────────────────────────────────────────┘
```

- **Sidebar** (232 px, 72 px collapsed): logo strip, six screens as icon + label, the active one marked by a tape-yellow bar *and* `aria-current` *and* bold text. Collapse is a button at the bottom, remembered (try/catch around storage).
- **Top bar** (sticky): the screen's name, the month switch, the as-of date, "Back to today", the theme toggle. On the inbox, the month controls are replaced by "Company export, as of Tue 15 Dec" (as in v1).
- **Content**: a 12-column grid of cards, left-aligned, max 1440 px. Each card has a title, an optional one-line help, and its instrument. Cards are not all equal: the hero spans the row and is taller; supporting cards are quieter.

## Charts (dataviz)

| Screen | Instrument | Form and why |
|---|---|---|
| Overview | **Score gauge** | 240° arc. Track = hairline. The fill (expected blue → nothing else) runs to the score; the **likely range** is a lighter band on the arc from low to high with tick ends; the numeral sits inside. One value, so a dial is honest here; the plan bar under the sentence keeps the four-way split. |
| Overview | **KPI tiles** | Four tiles, each with its share as a mini bar on a 100% track. Tile shares add to 100% because the four parts add to the plan; "Still to build" brackets the middle two. |
| Overview | **Month calendar heatmap** | 7 columns (Mon–Sun), one tile per calendar day. Fill = on-time share (built + expected ÷ planned) on a single-hue sequential ramp; past days hatched and dimmed with a "done" tick, future days solid; today ringed in tape yellow and labelled "Today"; non-build days empty. Each tile prints its share, so colour is never needed to read it. Click or Enter opens that day. Toggle to the **stacked bars** (v1 chart, restyled). |
| Overview | **Why it's low** | Ranked horizontal impact bars in units, in the status colour of the cause (red for days gone, amber for parts), each with its best action under it. |
| Overview / Action plan | **Staircase** | `stepAfter` area with a soft vertical gradient from the accent-blue line down to transparent; a label with the score at every step; step 5 marked with a tape-yellow dot. Mini version on the overview. |
| Action plan | **Act-by timeline** | A strip of dates from today to the last needed-by date; each step a dot on its act-by date, today marked. |
| Drill-down | **Parts strip** | One tile per part, coloured by status (icon + word inside), the part holding the line back larger and ringed. |
| Drill-down | **PO timeline** | Raised → approved → promised → expected (with its likely window as a band), today as a tape marker. |
| Drill-down | **Supplier lateness histogram** | v1's buckets; the usual bucket solid amber, the rest outlined; counts on top. |
| What-if | **Before / after gauges** | Two gauges side by side, the delta animated between them. |
| Inbox | **Stage pipeline** | The 7 stages left to right as connected segments, each with its count and value, each a filter button. A sequence, so it is drawn as one. |

Rules from `dataviz` carried everywhere: 2 px gaps between fills, 4 px rounded data ends, recessive grid (hairline), axis text 14 px steel, a tooltip on every mark, a table view or an on-page text for every chart, and Recharts' accessibility layer off (each chart is a labelled `role="img"` and its numbers are on the page, D-042).

## Motion (framer-motion)

One orchestrated moment per screen, then motion only in answer to an action:

- On load: cards enter in a 40 ms stagger (opacity + 8 px rise, 240 ms), the gauge arc fills and the score counts up together (900 ms, ease-out-expo), KPI mini bars fill after it.
- Drill-down: the sheet slides in from the right (300 ms), each level slides sideways (forward left, back right) as in v1.
- What-if: the delta counts from 0.
- `prefers-reduced-motion`: everything appears in its final state; the sheet fades. No hover motion on cards.

## Words

Unchanged: the glossary in `lib/ui/copy.ts`. New labels: "Month at a glance", "Calendar" / "Bars", "Presentation" (the light theme), "Dark", "Collapse menu". Never on screen: P10/P90, Monte Carlo, survival, binding part, quantile.

## Review of this plan against the brief (what changed from the first draft)

1. **First draft: violet accent** (`#8B7CF6`) as the "signature colour". That is the Linear default and says nothing about a factory. Replaced with v1's floor-tape yellow, which already meant "now" and comes from the shop floor.
2. **First draft: near-black `#0B0B0F` canvas.** That is a generated-dark-UI tell and makes the hatched marks muddy. Replaced with a navy-cast charcoal, and each surface a visible step up.
3. **First draft: white labels in coloured segments.** Failed contrast on the dark green (3.0:1). Labels in marks are canvas-dark in the dark theme.
4. **First draft: cards with one 16 px radius and the same shadow.** The SaaS-card kit. Replaced with a radius hierarchy and shadows only on floating surfaces.
5. **First draft: calendar coloured by status majority.** A tile would read "amber" for a day that is 45% on time and "green" for 55%: a hard edge where the data has none. Replaced by one sequential hue for the on-time share, the share printed in the tile, and past/future told apart by texture and a word, not hue.
