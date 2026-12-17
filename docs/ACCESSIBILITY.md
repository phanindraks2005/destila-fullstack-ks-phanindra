# Accessibility audit: Plan readiness UI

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
