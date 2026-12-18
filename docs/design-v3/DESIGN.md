---
version: alpha
name: destila-v3-readiness-ring
description: "The approved UI v3 design for the Plan Readiness app (docs/design-v3/*.dc.html), written down as tokens. A near-black page (#0a0b10) for the plant's control room and a warm paper page (#F5F3EE) for projectors and calls. One accent, lime (#d4ff3a / #4D7C0F), that means only 'good / do this'. Archivo (variable, width axis) for text and narrowed big numbers, JetBrains Mono upper case for labels, dates and IDs. Hairlines, not shadows. The hero is the readiness ring on the page, with no card."

colors:
  # dark (default) -> light ("presentation")
  page: "#0a0b10"            # light #F5F3EE
  strip: "#0f1017"           # light #FBFAF6  needs-attention strip, popovers, sheets
  tile: "#12131b"            # light #ECE8DF  calendar days, inputs
  nav-active: "#161722"      # light #E8E4DA  current screen in the sidebar; ring track
  hairline: "#1d1e29"        # light #DCD7CB  panel borders, rules, bar tracks
  control: "#23242f"         # light #D2CCBE  control borders
  text: "#f3f2f7"            # light #17161B
  text-2: "#a8a1b3"          # light #55505C  secondary text
  text-3: "#8d8698"          # light #655F6F  labels, captions
  leader: "#4a4757"          # light #B5AFA2  ring leader lines (decorative)
  good-lime: "#d4ff3a"       # light #4D7C0F  built on time; "do this"; today
  expected: "#7cb8d6"        # light #2C7AA3
  at-risk: "#e9a23b"         # light #A86A08
  lost: "#c9785f"            # light #A8513A
  urgent-text: "#e08a72"     # light #9E412A  late, urgent
  # light-theme text tones (marks keep the values above; text in a status colour uses these, D-069)
  light-good-text: "#476F0E"
  light-expected-text: "#26698C"
  light-risk-text: "#8A5706"
  light-lost-text: "#A04B35"

typography:
  headline:
    fontFamily: Archivo
    fontSize: 42px
    fontWeight: 800
    fontStretch: 84%
    lineHeight: 1.06
    letterSpacing: -0.01em
  score:
    fontFamily: Archivo
    fontSize: 68px
    fontWeight: 800
    fontStretch: 78%
    lineHeight: 1
    letterSpacing: -0.02em
  segment-units:
    fontFamily: Archivo
    fontSize: 46px
    fontWeight: 800
    fontStretch: 78%
  wordmark:
    fontFamily: Archivo
    fontSize: 19px
    fontWeight: 800
    fontStretch: 88%
  panel-title:
    fontFamily: Archivo
    fontSize: 17px
    fontWeight: 700
  lead:
    fontFamily: Archivo
    fontSize: 17px
    lineHeight: 1.5
  nav:
    fontFamily: Archivo
    fontSize: 15px
  body:
    fontFamily: Archivo
    fontSize: 14px
  label-mono:
    fontFamily: JetBrains Mono
    fontSize: 12px          # 11px for column heads and the legend
    letterSpacing: 0.06em
    textTransform: uppercase
  numbers: "font-variant-numeric: tabular-nums, everywhere"

radii:
  control: 8px
  tile: 8px
  strip: 12px
  panel: 14px

spacing:
  page: "22px 40px"
  sidebar: "216px wide, 26px 14px padding"
  top-bar-height: 38px
  section-gap: 14px
  panel-padding: "16px 22px"
  panel-gap: 20px
  calendar-gap: 6px
  calendar-tile-height: 48px
---

# destila v3: the readiness ring

## Layout

- **Shell:** a 216 px sidebar (ring wordmark, seven screens with lucide icons, collapse at the foot) and a top bar that sits on the page with no band: the as-of date and the month's plan in mono on the left; search, the month switch and the theme button on the right.
- **Overview, top to bottom:** the needs-attention strip (up to four links, two levels); the hero (the ring, 520 x 330 drawn at 94%, on the page with no card, beside the headline, one line of units and rupees, the score trend, and the call to action); then two panels side by side, 1.15 : 1: the month calendar (or a segment's orders) and "Do first".
- Below the first screen, kept from v2: the back-test note, January's "start now" list, every day's numbers as a table, and "Why it's low" with each cause's answer.

## Components

- **Ring:** four arcs in plan order (built, expected, at risk, lost), 20 px stroke on a nav-active track, 3 px gaps. Each arc is labelled directly with a thin leader line, a mono label and "units · %". Hover or focus: the arc goes to 26 px, the others to 25%, and the centre shows that part. Click or Enter lists its orders.
- **Calendar tile:** 48 px tall, radius 8, tile surface; the day number (12 px, text-3) and the on-time share (14 px bold); a 3 px bar, lost colour dimmed for days gone and at-risk colour for days ahead. Today has a 1.5 px lime inset ring. Days with no plan are empty.
- **Do first row:** mono step number, the action (15 px semibold), "owner · urgency" (today lime, late urgent, this week text-2), the gain in mono lime.
- **Needs-attention item:** a filled dot (urgent) or a hollow ring (watch), the count in bold, a mono second line, an arrow.

## Rules

- Lime means only "good / do this". Focus rings are the text colour.
- No shadows, no glows, no gradients, no blur. Depth is a surface step and a 1 px hairline.
- Panels only where grouping helps; the hero has no card.
- Icons are lucide, 17 px in the sidebar, 14-16 px inline. No emoji or text glyphs as icons (arrows are icons too).
- Nothing important below 14 px, except mono labels at 11-12 px with AA contrast.
