# Approved UI design v3: "readiness ring"

These files are the approved design, made and approved before coding. They are the visual spec for the
UI v3 rebuild. Open them in a code editor: the inline styles are the exact colours, sizes and spacing.
They are written in a design-canvas format (`<x-dc>`, `{{holes}}`, `renderVals()`), so they do not run
on their own; read them as markup + data, do not copy the runtime.

| File | Screen |
| --- | --- |
| Overview-dark.dc.html | Overview, dark theme (default). Ring hover + click-to-filter, trend line, copy brief, calendar hover, needs-attention strip |
| Overview-light.dc.html | The same screen in the light "presentation" theme (exact light colours) |
| Search.dc.html | Ctrl K search palette |
| Suppliers.dc.html | Supplier scorecard page |
| InboxCEO.dc.html | Problems inbox, Overview mode (for the CEO): answer-first headline, stages grouped in 3 phases, customers, owners |
| InboxBuyer.dc.html | Problems inbox, My work mode (for a buyer): headline with who to call first, call-first suppliers, urgent list, link to the score's top action |

All numbers in them are real (as of 15 Dec 2026, from this app's own API), so the built app should show
the same numbers.
