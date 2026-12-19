# Accessibility audit: Plan readiness UI

> Four audits, oldest first. The last one, "UI v3: the readiness ring", describes the current UI; the earlier ones are history.

**Standard:** WCAG 2.1 AA | **Date:** 17 Dec 2026 | **Skill:** design:accessibility-review | **Screens:** overview, drill-down panel, action plan, what-if, how it works, data quality

Method: contrast is computed from the colour tokens in `app/globals.css` (WCAG relative luminance). Keyboard and screen-reader behaviour is checked live in Chromium on the dev server: focus position read after each key press, accessible names read from the DOM, reflow checked at 720 px wide (200% zoom on a 1440 px screen). No real screen reader (NVDA, VoiceOver) was run.

## Summary

**Issues found:** 9 | **Critical:** 2 | **Major:** 4 | **Minor:** 3 | **Fixed:** 9

### Findings

#### Perceivable

| # | Issue | WCAG | Severity | Fix |
|---|---|---|---|---|
| 1 | Input borders (date fields, selects) were 1.8:1 against the card | 1.4.11 Non-text contrast | 🟡 Major | `--input` is now steel-light `#7B8794`: 3.7:1 on card, 3.4:1 on paper |
| 2 | The "today" line on the day chart was floor-tape yellow only, 1.6:1 against white | 1.4.11 | 🟢 Minor | A 1.5 px graphite core line runs inside the yellow band (14.8:1). The yellow stays as the "now" signal, the text label "Today, 15 Dec" stays |
| 3 | Pale bars in the supplier lateness chart were 1.5:1 against white | 1.4.11 | 🟢 Minor | Every bar has a 1.5 px amber outline (3.6:1). Each bar also carries its count as text |

#### Operable

| # | Issue | WCAG | Severity | Fix |
|---|---|---|---|---|
| 4 | Opening the drill-down from the keyboard left focus on the page behind the panel. Base UI moves focus only when its own trigger opens the dialog, and this panel opens from the URL | 2.4.3 Focus order | 🔴 Critical | On open and on every level change (day → order → product → PO), focus moves to the panel's title (`tabIndex=-1`). Escape closes the panel and focus returns to the day the user opened |
| 5 | What-if: "Add this change", "Work out the new score" (disabled while loading) and "Reset" each disabled or removed the button that had focus. Focus fell back to the top of the page | 2.4.3 | 🔴 Critical | After Add, focus moves to "Work out the new score". Remove moves to the next change, or back to the form. Reset moves to the first field. While loading, the button is `aria-disabled` (still focusable) with a guard against repeat clicks. The inline what-if in the drill-down got the same treatment |
| 6 | Recharts 3 puts every chart's SVG in the tab order with `role="application"` and no name. It was a dead tab stop announced as an unnamed application | 2.4.3 / 4.1.2 | 🟡 Major | `accessibilityLayer={false}` on all four charts. Each chart is a labelled `role="img"`, and its numbers are on the page as text or a table: the day table, the step list, the supplier summary sentence, the back-test table |

#### Robust

| # | Issue | WCAG | Severity | Fix |
|---|---|---|---|---|
| 7 | Rows in the drill-down tables were `<tr tabIndex=0 aria-label="Open PL-00516">`. A row is not a control to a screen reader, and the label hid the row's contents behind an internal id | 4.1.2 Name, role, value | 🟡 Major | The first cell of each row is now a real `<button>`, named by its content ("SO-168 Kitchenworks Distributors", "Chimney 90cm BLDC Black"). The whole row stays clickable for the mouse, and `focus-within` highlights it |
| 8 | What-if results and the loading message were in a live region that mounted together with its content, so most screen readers stayed silent | 4.1.3 Status messages | 🟡 Major | A polite live region that is always on the page now reads one sentence: "New score 27.6%, was 24.6%: +724 units on time." It is used on both the What-if screen and the inline what-if |
| 9 | The "What's mine" filter changed the list without saying so | 4.1.3 | 🟢 Minor | Polite announcement: "Showing Kavya Nair's steps: 2 of 10." |

### Colour contrast check (after fixes)

| Element | Foreground | Background | Ratio | Required | Pass? |
|---|---|---|---:|---:|---|
| Body text | #1F2933 | #F7F8F6 paper | 13.85 | 4.5 | ✅ |
| Body text on card | #1F2933 | #FFFFFF | 14.76 | 4.5 | ✅ |
| Secondary text on paper | #52606D | #F7F8F6 | 6.06 | 4.5 | ✅ |
| Secondary text on card | #52606D | #FFFFFF | 6.46 | 4.5 | ✅ |
| Secondary text on muted (neutral badge, "Done" area) | #52606D | #E9ECEF | 5.44 | 4.5 | ✅ |
| Good text / badge | #1E7B4F | #FFFFFF / #E3F1EA | 5.25 / 4.51 | 4.5 | ✅ |
| Info text, links / badge | #2563A8 | #FFFFFF / #E4EDF7 | 6.12 / 5.18 | 4.5 | ✅ |
| Warn text / badge | #8A5A0B | #FFFFFF / #FBF0DC | 5.92 / 5.24 | 4.5 | ✅ |
| Bad text / badge, callout | #B42318 | #FFFFFF / #FBE7E5 | 6.57 / 5.53 | 4.5 | ✅ |
| "Now" badge | #1F2933 | #F5C518 tape | 9.05 | 4.5 | ✅ |
| Highlighted step row | #1F2933 | #FDF3C4 | 13.20 | 4.5 | ✅ |
| Primary button | #FFFFFF | #1F2933 | 14.76 | 4.5 | ✅ |
| % label on built / expected / lost segment | #FFFFFF | #1E7B4F / #2563A8 / #B42318 | 5.25 / 6.12 / 6.57 | 4.5 | ✅ |
| % label on hatched segments | graphite on a white chip | | 14.76 | 4.5 | ✅ |
| Mark: built / expected / at risk / lost | segment colour | #FFFFFF | 5.25 / 6.12 / 3.64 / 6.57 | 3 | ✅ |
| Focus ring | #2563A8 | card / paper | 6.12 / 5.75 | 3 | ✅ |
| Input border | #7B8794 | card / paper | 3.66 / 3.44 | 3 | ✅ (was 1.84 ❌) |
| Today line core | #1F2933 | #FFFFFF | 14.76 | 3 | ✅ (yellow alone 1.63 ❌) |
| Supplier bar outline | #B7791F | #FFFFFF | 3.64 | 3 | ✅ (pale fill alone 1.50 ❌) |

Colour is never the only signal:
- At-risk and lost are hatched as well as coloured.
- Every status badge has an icon and a word.
- The darker supplier bar is also named in the caption.
- The chart palette passes the dataviz validator's colour-vision checks (D-034).

### Keyboard navigation (after fixes)

| Element | Tab order | Enter/Space | Escape | Arrow keys |
|---|---|---|---|---|
| Skip link | First | Jumps to `main` | | |
| Screen nav, month buttons (`aria-pressed`), As of date | Header, left to right | Follow / switch month | | Date field: native |
| "Why it's low" reasons, first actions | After the headline | Open the drill-down at that level | | |
| Day chart | Not a tab stop (mouse only) | | | |
| "Show the numbers by day" (`<details>`) | After the chart | Opens the day table, one button per day | | |
| Drill-down panel | Focus moves to its title; Tab cycles inside (modal) | Breadcrumb links go up a level; row buttons go down | Closes; focus returns to the opener | |
| Parts table → PO link | Inside the panel | Opens the PO level | Closes | |
| Inline what-if | Inside the product and PO levels | Works out the score; focus stays on the button | Closes the panel | Select: native |
| Action plan "What's mine" | Above the steps | Filters; `aria-pressed` and an announcement | | |
| Action plan steps | In order | Each step opens its PO in the drill-down | | |
| What-if form | Top to bottom | Add, Work out, Remove, Reset; focus is kept (finding 5) | | Selects and date: native |

The browser's Back closes one drill level, because the level is in the URL (D-037). This is tested in `e2e/drill.spec.ts`.

### Screen reader (names and roles read from the DOM)

| Element | Announced as | Issue |
|---|---|---|
| Headline number | "24.6%" plus heading "December: about 25% of the plan will be built on time." | None. The count-up animation is `aria-hidden`; the final value is in an sr-only span |
| Plan bar | img "24,950 planned units: built on time 2,660, expected on time 3,490, at risk 10,810, already lost 7,990." and a list "What the bar shows" | None |
| Day chart | img "Bar chart of 26 build days. The same numbers, with a button to open each day, are under "Show the numbers by day" below the chart." | None |
| Drill-down | dialog named by its title ("Tue 22 Dec"); navigation "Where you are" with `aria-current="location"` | None |
| Status badges | Icon `aria-hidden`, then the word ("Late", "In stock") | None |

### Known limits, not fixed

- **Day chart bars and plan-bar tooltips:** mouse only. The same numbers and actions are one disclosure away (day table) or always on screen (the legend carries every value), so nothing is mouse-only in substance.
- **Target size:** a few icon buttons (the × to remove a what-if change) are 28 px. WCAG 2.1 AA has no target-size rule; 2.5.5 is AAA. They are well spaced.
- **No real screen-reader pass:** NVDA or VoiceOver was not run. The names, roles and live regions above were read from the DOM.

### Priority fixes (all done)

1. **Focus into and through the drill-down** (finding 4). It blocked keyboard and screen-reader users from the main feature.
2. **Focus kept in the what-if forms** (finding 5). Every action sent keyboard users back to the top of the page.
3. **Real buttons in drill-down rows** and **live what-if results** (findings 7, 8). Screen readers could not tell rows were clickable or hear the result.
4. **Non-text contrast** for inputs, the today line and the supplier bars (findings 1–3).

## Phase 5: problems inbox and review fixes

**Standard:** WCAG 2.1 AA | **Date:** 2026-12-17 | **Scope:** `/inbox` (Overview and My work), the Part A changes (cause answers in "Why it's low", "Show more", the headline cards, "Not ordered" in the drill-down, the pointed part row, action-plan gains).

### How it was checked

- **axe-core** (wcag2a, wcag2aa, wcag21aa) on six views at 1440 px and 720 px wide: inbox overview, inbox My work, inbox with a search, month overview, action plan, drill-down PL-00819. **No violations** after the fixes below, and no sideways page scroll at 720 px.
- **Keyboard only**, through Playwright: the mode toggle, every filter menu, chips, the tree, My work's show-more buttons.
- Contrast computed from the tokens in `app/globals.css`.

### Findings (all fixed)

| # | Issue | WCAG | Severity | Fix |
|---|---|---|---|---|
| 1 | At 720 px the tree table (751 px) was cut off with no way to scroll to the last columns | 1.4.10 Reflow | Major | The tree and the urgent list scroll sideways inside their own box below `xl`; the page itself never scrolls sideways |
| 2 | "See step N in the action plan" had an `aria-label` that did not contain the visible words | 2.5.3 Label in name | Minor | The visible words are the name |
| 3 | Tree levels (customer > order > product) were shown by indent only | 1.3.1 Info and relationships | Major | Each group button starts with a screen-reader-only "Customer: ", "Order: " or "Product: " |
| 4 | After a filter chip was removed, focus fell back to the page | 2.4.3 Focus order (D-042) | Major | Focus moves to the next chip, else to the search box |
| 5 | Unselected bars were dimmed with opacity once a filter was on, which took their text below 4.5:1 | 1.4.3 Contrast | Major | No dimming. A selected bar turns blue **and** shows a tick |
| 6 | Bars in one list had different track widths (a long number line squeezed its own row), so ₹9.36 crore was drawn shorter than ₹6.93 crore | 1.3.1 (misleading graphic) | Major | All rows of a list share one grid (CSS subgrid) |

### Contrast (inbox additions)

| Element | Foreground | Background | Ratio | Required | Pass |
|---|---|---|---|---|---|
| Critical badge text | #B42318 | #FBE7E5 | 5.53:1 | 4.5:1 | ✅ |
| Warning badge text | #8A5A0B | #FBF0DC | 5.24:1 | 4.5:1 | ✅ |
| Watch badge text | #2563A8 | #E4EDF7 | 5.18:1 | 4.5:1 | ✅ |
| Links ("This part in our score") | #2563A8 | #FFFFFF | 6.12:1 | 4.5:1 | ✅ |
| Warning bar (hatched amber) | #B7791F | #F7F8F6 | 3.3:1 | 3:1 | ✅ |
| Detail text (muted) | #52606D | #F7F8F6 | above 5:1 | 4.5:1 | ✅ |

Severity is never colour alone: each badge is icon + word + colour (octagon Critical, triangle Warning, eye Watch), and the Warning bar is hatched. A grey Watch failed the palette check against amber for colour-blind readers, so Watch is blue.

### Keyboard (inbox)

| Element | Tab | Enter / Space | Escape | Arrows |
|---|---|---|---|---|
| View toggle (Overview, My work) | Yes | Switches mode; the URL changes | n/a | n/a |
| Bar rows (customer, owner, stage, severity) | Yes, one stop each | Toggle the filter (`aria-pressed`) | n/a | n/a |
| Filter menus | Trigger: "Owner filter, 1 chosen" | Opens it; focus on the first checkbox; Space ticks | Closes it; focus back on the trigger | n/a |
| Chips | Yes | Removes the filter; focus to the next chip or the search box | n/a | n/a |
| Tree group rows | Yes | Expand or collapse (`aria-expanded`) | n/a | Right opens, Left closes, Up and Down move between rows |
| Show more / Show all | Yes | Shows the rest (`aria-expanded`) | n/a | n/a |

The focus ring is a solid 3 px blue outline everywhere.

### Screen reader (read from the DOM)

| Element | Announced as |
|---|---|
| Big number | the number, then the heading "Products worth ₹34.8 crore are waiting on 518 part problems." |
| Bar row | button, pressed or not: "Kitchenworks Distributors: ₹9.36 crore + 1 unknown at risk, 120 problems. Filter the list." |
| Live count | "Showing 137 of 518 problems" (polite live region) |
| Active filters | list "Active filters", buttons "Remove filter Owner: Rohan Mehta" |
| Cause answer | the plan step in words, then the link "See step 1 in the action plan" |
| Value counted on the product | part rows read "counted on the product" instead of a dot |

### Known limits

- No real NVDA or VoiceOver pass (same as Phase 4).
- The tree uses a table with buttons in its first column, not the ARIA `treegrid` pattern: arrows move between rows, but there is no cell-by-cell navigation. Every value is in an ordinary table cell, so table navigation in a screen reader still works.

## UI v2: dark command centre (branch `ui-v2`)

**Standard:** WCAG 2.1 AA | **Date:** 18 Dec 2026 | **Themes:** dark (default) and Presentation (light)

### How it was checked

- **axe-core** (the copy already in `node_modules`, injected by Playwright) on all nine views, both themes, tags `wcag2a wcag2aa wcag21a wcag21aa`: overview, drill-down (line), drill-down (PO), action plan, what-if, how it works, data quality, inbox, My work.
- **Contrast** computed from the tokens in `app/globals.css` (table below), not eyeballed.
- **Keyboard:** Tab from the top of the overview in both themes, reading the focused element and its computed outline at each stop; the theme toggle pressed with Enter.
- The e2e suite (drill focus, Escape, Back, inbox keyboard) runs unchanged.

### Findings

| # | Issue | WCAG | Severity | Fix |
|---|---|---|---|---|
| 1 | Calendar days, the inbox pipeline, owner cards, inbox bars and "Why it's low" causes were named by an `aria-label` that did not contain their visible text (the inbox bars had this in v1 too) | 2.5.3 Label in name | 🟡 Major | Each name now repeats the visible text in the order it is shown, then adds words ("Received, short: 181 problems, 75 products. Filter the list."). Calendar names start with the visible "15 Today 52%" |
| 2 | axe read adjacent spans as one word ("1" + "33%" as "133%", "approved" + "28") | 2.5.3 | 🟢 Minor | A space between the spans (no visual change in a flex or grid box) |
| 3 | Most controls drew the focus outline at 50% (shadcn default `outline-ring/50`): blue at half strength is 2.2:1 on white | 1.4.11 / 2.4.7 | 🟡 Major | Full-strength outline: tape 10.5:1 on dark cards, blue 6.1:1 on white |
| 4 | Owner initials were text inside the button, so "KN" became part of its name | 2.5.3 | 🟢 Minor | Initials are drawn with CSS (`content: attr(data-initials)`) on an `aria-hidden` circle |
| 5 | "Today" chip on the calendar was 12 px | project rule (nothing important below 14 px) | 🟢 Minor | 14 px |

After the fixes: **0 axe violations on all nine views in both themes.**

### Colour contrast: dark theme (new)

| Element | Foreground | Background | Ratio | Required | Pass? |
|---|---|---|---:|---:|---|
| Body text | #E6ECF2 | canvas #0D131A / card #151C25 / raised #1B2430 | 15.68 / 14.41 / 13.15 | 4.5 | ✅ |
| Secondary text | #9BA9B7 | canvas / card / raised | 7.78 / 7.15 / 6.52 | 4.5 | ✅ |
| Good text / badge | #4CC488 | card / #17322A | 7.80 / 6.26 | 4.5 | ✅ |
| Info text, links / badge | #7DB2F2 | card / #18283D | 7.78 / 6.75 | 4.5 | ✅ |
| Warn text / badge | #E8AC4E | card / #33291A | 8.53 / 7.09 | 4.5 | ✅ |
| Bad text / badge | #F27A82 | card / #3A1E24 | 6.44 / 5.67 | 4.5 | ✅ |
| Text on floor tape (logo, "Today", step 1) | #0D131A | #F5C518 | 11.45 | 4.5 | ✅ |
| Primary button | #0D131A | #E6ECF2 | 15.68 | 4.5 | ✅ |
| % label inside built / expected / lost segment | #0D131A | #2EA86A / #4F93E6 / #E8505A | 6.15 / 5.91 / 5.09 | 4.5 | ✅ (white on green would be 3.0 ❌) |
| Mark: built / expected / at risk / lost | segment colour | card | 5.65 / 5.43 / 6.17 / 4.68 | 3 | ✅ |
| Focus outline (tape) | #F5C518 | canvas / card | 11.45 / 10.52 | 3 | ✅ |
| Input border | #66768A | card / canvas | 3.69 / 4.02 | 3 | ✅ |
| Calendar text on heat steps 0-3 | #E6ECF2 | #1B2735 … #2C5C93 | 12.71 … 5.77 | 4.5 | ✅ |
| Calendar text on heat steps 4-5 | #0D131A | #5A97DE / #8BBBF0 | 6.15 / 9.30 | 4.5 | ✅ |
| Past day percentage | #9BA9B7 | raised #1B2430 | 6.52 | 4.5 | ✅ |

### Colour contrast: Presentation theme

The Presentation theme is the v1 palette, so every v1 row above still holds. New in v2:

| Element | Foreground | Background | Ratio | Required | Pass? |
|---|---|---|---:|---:|---|
| Calendar text on heat steps 0-3 | #1F2933 | #EEF3F9 … #86A9D8 | 13.23 … 6.10 | 4.5 | ✅ |
| Calendar text on heat steps 4-5 | #FFFFFF | #3D72B5 / #1F538F | 4.92 / 7.80 | 4.5 | ✅ |
| Focus outline (full strength) | #2563A8 | card / paper | 6.12 / 5.75 | 3 | ✅ (2.2 at 50% ❌, fixed) |
| Theme button, pressed | #FFFFFF | #1F2933 | 14.76 | 4.5 | ✅ |

Colour is still never the only signal: at risk and lost stay hatched in both themes (the hatch gaps take the card colour), status badges keep icon + word, calendar days that are done carry a tick and a flat surface (not just a colour), today has a ring and the word "Today", the holding-back part in the parts strip has a red border, a wider tile and the words "Holding it back", and selected inbox filters show a tick.

### Keyboard (v2 frame)

| Element | Tab order | Enter / Space | Escape | Notes |
|---|---|---|---|---|
| Skip link | 1 | jumps to `#main` | | visible on focus |
| Sidebar: logo, 6 screens, collapse | 2-9 | navigate / collapse (`aria-expanded`) | | active screen has `aria-current="page"`; collapsed labels stay as screen-reader text and `title` |
| Top bar: month buttons, as-of date, Back to today, theme | 10-18 | `aria-pressed` buttons; theme toggles and is announced as "Presentation theme (light, for projectors)", pressed or not | | focus stays on the toggle after it switches |
| Calendar / Bars toggle | next | `aria-pressed` | | |
| Calendar days | one stop per build day | opens the day in the drill-down | sheet: Escape closes and focus returns (unchanged, D-042) | non-build days are `aria-hidden` |
| Pipeline, owner cards, bars | one stop each | toggle the filter (`aria-pressed`) | | |

Every stop showed a 3 px outline in both themes (the native date-picker button inside the date input keeps the browser's own focus style).

### Reduced motion

`prefers-reduced-motion: reduce` turns off the card entrance (CSS), the gauge fill and the count-ups (framer-motion's `useReducedMotion`: numbers render final), and the calendar tile lift on hover. Recharts keeps `isAnimationActive="auto"`. The e2e screenshots run with reduced motion, so they show final numbers.

### Known limits

- The gauge, staircase and pipeline bars are drawings: each has one sentence for screen readers (`role="img"` with the numbers), and the same numbers are on the page as text.
- Not tested with a real screen reader in this pass; names and roles were read from the DOM and the axe tree.

## UI v3: the readiness ring (branch `ui-v3`)

WCAG 2.1 AA, checked 18 Dec 2026 on the Overview, the shell and the Suppliers placeholder, in both themes, at 1440 × 900, 1280 × 800 and 720 px wide (200% zoom).

### How it was checked

- **axe-core** (`e2e/a11y.spec.ts`, tags wcag2a/aa/21a/21aa): the Overview with the calendar, with an arc hovered and with an arc's order list open, plus the nine other views, each in dark and Presentation. **0 violations** in all 20 runs.
- **Keyboard** by hand and in `e2e/overview-v3.spec.ts`.
- **Contrast** computed from the tokens (WCAG formula), below.
- **Reflow:** at 720 px wide the page is one column with no sideways scroll; the sidebar shows icons only; each link keeps its name for screen readers (hidden text) and shows it on hover (`title`).

### Findings and fixes

| # | Issue | Criterion | Fix |
|---|---|---|---|
| 1 | Approved light lime, blue and amber fail as small text (4.50 / 4.28 / 4.00:1 on the page, 4.08 lime on a tile) | 1.4.3 | Text in a status colour uses a darker step of the same hue (≥ 4.8:1 on every light surface); marks keep the approved colours (D-069) |
| 2 | Calendar day number on a hovered tile, light: 4.28:1 | 1.4.3 | Hover is the nav colour in light (4.84:1) |
| 3 | Ring labels faded to 40% when an arc was chosen | 1.4.3 | Labels stay at full strength; only the arcs fade |
| 4 | "Expected" swatch text on How it works, light: 4.3:1 | 1.4.3 | The swatch uses the info token |
| 5 | Attention links' two lines had no space between them in the text | 4.1.2 (name) | `{" "}` between the lines; names now read "Urgent: 4 POs not approved oldest PO-4750 · 76 days" |

### Colour contrast (v3 tokens)

| Pair | Dark | Light | Needs |
|---|---|---|---|
| Text on page / tile | 17.65 / 16.62 | 16.23 / 14.72 | 4.5 |
| Text-2 on page / strip | 7.88 / 7.60 | 7.04 / 7.48 | 4.5 |
| Text-3 on page / strip / tile | 5.61 / 5.42 / 5.28 | 5.54 / 5.88 / 5.02 | 4.5 |
| Text-3 on a hovered tile | 4.72 (hairline) | 4.84 (nav) | 4.5 |
| Lime on page / tile | 17.00 / 16.01 | 5.34 / 4.84 (text step #476F0E) | 4.5 |
| Expected, at risk, lost as text on page | 9.07, 9.08, 5.93 | 5.44, 5.49, 5.33 (text steps) | 4.5 |
| Late / urgent text on page / strip | 7.53 / 7.27 | 5.84 / 6.20 | 4.5 |
| Arcs and bars (marks) on page: expected, at risk, lost, lime | 9.07, 9.08, 5.93, 17.00 | 4.28, 4.00, 4.85, 4.50 | 3 |
| Focus ring (text colour) on page | 17.65 | 16.23 | 3 |

Control borders (#23242f dark 1.28:1, #D2CCBE light 1.44:1) and leader lines (2.18 / 1.97) are below 3:1 by design. They are not the only way to find a control: every control has an icon and a word, and the leader lines only join a label to its arc (the label names the part on its own). Recorded, not hidden.

**Colour-blind check** (dataviz validator, approved palette): dark at-risk/lost ΔE 13.6 for normal vision (floor 15) and 12.9 under CVD; light at-risk/lost 8.0 normal, 5.7 deutan. Colour never carries this alone: each arc is named on the ring, always in plan order with 3 px gaps; the calendar's two bars differ by position (days gone, days ahead) and are named in the legend; urgent and watch in the strip are a filled dot and a hollow ring, and the screen-reader text says "Urgent:" or "Watch:".

### Keyboard (v3 Overview)

| Element | Tab | Enter / Space | Escape |
|---|---|---|---|
| Sidebar links, collapse | in reading order | go / collapse ("Collapse menu", "Expand menu") | |
| As-of date | after the menu | opens the date popover; focus moves in | closes it, focus returns |
| Search | after the date | disabled for now; the tooltip says search comes in the next update | |
| Month switch, theme | after search | switch month (`aria-pressed`) / theme (name says which theme it switches to) | |
| Needs attention | four links | open the page that fixes each | |
| Ring arcs | four stops in plan order | list the arc's biggest orders; focus moves to "Back to calendar" | closes the list, focus back on the arc |
| Calendar days | one stop per build day | opens the day's drill-down (v2 sheet, focus kept inside) | closes the sheet, focus back on the day |
| Do first | five links | open that step of the action plan | |

Focus on an arc is shown by the arc itself: it thickens from 20 to 26 px and the other three fade to 25%, and the centre switches to that part. Other controls use a 2 px outline in the text colour.

### Reduced motion

The arcs' thickening and fading are colour and width transitions that are switched off under `prefers-reduced-motion`; nothing on the v3 Overview moves on its own.

### Known limits

- Do first's links are 21 px tall (WCAG 2.2's 24 px target, not part of 2.1 AA); each row is 56 px with the owner line, so they are well spaced.
- Screen-reader output was read from the accessibility tree, not tested with NVDA or VoiceOver.
