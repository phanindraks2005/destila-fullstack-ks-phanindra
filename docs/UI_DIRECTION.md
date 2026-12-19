# UI direction · Plan Readiness

> **History:** this is not the current design. It was replaced by UI v3: see [design-v3/DESIGN.md](design-v3/DESIGN.md) and [UI_V3_REPORT.md](UI_V3_REPORT.md).

Set before any screen was built (Phase 4, `frontend-design` skill), then refined with `ui-ux-pro-max` and `dataviz`.

## Subject, audience, job

- **Subject:** a kitchen-appliance factory (chimneys, hobs, cooktops) and its month's production plan.
- **Audience:** the plant head first, then the purchase head and the three buyers. They see it on a projector in the morning review or on a video call, not at a desk.
- **Primary job of every screen:** answer one question in ten seconds. Home: "how much of this month's plan will we build on time?". Action plan: "what do we do first, and who does it?".

## Concept: the shop-floor planning board

Factories already have a visual language that people trust: the **production board** by the line, **floor-marking tape**, and **andon lamps** (green / amber / red). The UI borrows that language instead of a SaaS dashboard kit:

- one big number, like the board's "today's output",
- yellow floor tape marks **now** (today's line on the day chart, the step you are on in the plan),
- status is a lamp **plus a word plus an icon**, never colour alone.

## Palette (light theme by default; works on a washed-out projector)

| Name | Hex | Role |
| --- | --- | --- |
| Paper | `#F7F8F6` | page background, a cool white (not cream) |
| Graphite | `#1F2933` | text, the headline number (13.9:1 on paper, 14.8:1 on white) |
| Steel | `#52606D` | secondary text (6.1:1 on paper) |
| Floor-tape yellow | `#F5C518` | **only** "today / now" markers and the current step; always with Graphite text on it (9.1:1). As a line it has a graphite core (alone it is 1.6:1 on white) |
| Built green | `#1E7B4F` | built on time (5.3:1 on white, text-safe) |
| Expected blue | `#2563A8` | expected from now on, links, focus ring (6.1:1, text-safe) |
| Risk amber | `#B7791F` marks, `#8A5A0B` text | at risk / late. The mark colour is 3.6:1 (marks only, always hatched); amber text uses the darker `#8A5A0B` (5.9:1) |
| Lost red | `#B42318` | already lost (6.6:1, text-safe), always hatched |
| Rule | `#D9DEE3` | hairlines and planned-but-not-expected (ghost bars) |

Colour is never the only signal: every status has an icon and a word; charts also differ by fill (solid vs hatched vs outline).

The first draft used blue `#2F5D8A` and amber `#A15C07`. The `dataviz` validator failed them (the blue was under the chroma floor next to the green; amber text at the lightness the chart needed was 2.9:1). The table above is the final, validated palette (all six checks pass). Contrast for every pair is in [ACCESSIBILITY.md](ACCESSIBILITY.md).

## Type

- **Barlow** (body and UI, 400/500/600). Its shapes come from road signs and were drawn to be read from a distance, which is how a projector is read. Tabular figures for every number.
- **Barlow Condensed** (600/700) for the headline numbers only. Condensed lets a 25% read at 160px without pushing the sentence off the screen.
- Scale (1.25, base 16px): 14 (minimum, small print) · 16 · 20 · 25 · 31 · 39 · and the headline number at 128-176px. Nothing important below 14px.
- Sentence case everywhere. No all-caps labels, no eyebrow labels above headings, no monospace labels.

## Layout

Desktop-first, works at 1280px. Left-aligned, one column of reading with charts at full width.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Plan readiness   Overview  Action plan  What-if  How it works  Data      │
│                                   [Oct][Nov][Dec][Jan draft]  As of 15 Dec│
├──────────────────────────────────────────────────────────────────────────┤
│  24.6%      December: about a quarter of the plan will be built on time. │
│  (huge)     Likely between 23% and 27% · 6,150 of 24,950 units · ₹ at risk│
│  ████████████░░░░░░░░░░░░░░░░░░░▒▒▒▒▒▒▒▒▒  built | expected | at risk | lost│
├──────────────────────────────────────────────────────────────────────────┤
│ Why it's low                           │ Spread over the month             │
│ 1 Toughened glass from Sunrise ...     │ ▮▮ ▮▮ ▮▮ ┃▯▯ ▯▯ ▯▯   (today = tape)│
│ 2 ...                                  │                                   │
└──────────────────────────────────────────────────────────────────────────┘
Drill-down opens as a wide side panel from the right (day > order > product > part > PO),
with a breadcrumb at its top; every level is in the URL, so Back closes one level.
```

- **No card grid.** Sections are bands separated by space and one hairline rule; a panel only where something really is a separate surface (the drill-down, a dialog).
- Radius by hierarchy: 4px for chips and inputs, 10px for the drill-down panel. Not one radius on everything.
- The headline band is the one bold moment. Everything around it is quiet.

## Motion

- One orchestrated moment per screen: the headline number counts up and the plan bar fills, once, on load.
- Motion that answers an action: the drill-down panel slides in from the right and each level slides sideways (forward = left, back = right); the action plan staircase steps up when you hover a step.
- `prefers-reduced-motion`: numbers appear at their final value, panels fade instead of slide.

## Words (with `design:ux-copy`)

- Say what a plant head says: "likely range", "the part holding it back", "already lost", "still possible", "chase", "approve".
- Never on screen: P10/P90, Monte Carlo, survival, binding part, shrinkage, copula, FIFO, quantile.
- Every number has its unit: units, ₹ crore / lakh, days, dates as "22 Dec".

## Review against the brief (what was changed from the first draft)

1. First draft used a navy primary and Inter: the generic dashboard default. Replaced by graphite + floor-tape yellow and Barlow, which come from the factory itself. `ui-ux-pro-max` later suggested navy `#1E40AF` with Fira Sans / Fira Code; rejected for the same reason (D-033).
2. First draft had four KPI cards under the headline. Replaced by one stacked "plan bar" whose four parts add up to the plan: the totals are visible, not stated.
3. First draft numbered the "why it's low" reasons as 01/02/03. Kept numbers only on the action plan, which really is a sequence; reasons are ranked by units, so they use a units bar instead.
