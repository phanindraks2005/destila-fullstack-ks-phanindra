# Phase 2 report: score engine

> **History:** written at the end of Phase 2; test counts and status are from that time.

**Status:** engine, chase list, what-if, API, CLI and tests are done. No screens (Phase 3+). Nothing has been tuned.

## What was built

| Piece | Where | What it does |
| --- | --- | --- |
| As-of snapshot | `lib/engine/asOf.ts` | The world as known at the start of a date: operative plan, builds matched to plan lines (FIFO), open PO lines, receipts waiting for QC, stock (ledger + snapshot surplus), gaps with no PO |
| Supplier behaviour | `lib/engine/suppliers.ts` | Learned delays and lead times (Kaplan-Meier with open POs censored, shrunk toward the lane), approval waits per buyer, QC wait, rejected share, split deliveries, same-PO correlation |
| Simulation | `lib/engine/simulate.ts` | 500 seeded runs per order: one sampled arrival per PO line (correlated within a PO), conditioned on its age; then QC and rejections; allocation in build-date order; buildable = min over BOM parts |
| Roll-up | `lib/engine/aggregate.ts` | Plan line → product → order → day → month, plus order / product / customer views; exact sums, ranges from summed runs |
| Reasons | `lib/engine/explain.ts` | Plain-English reason per line and part |
| Chase list | `lib/engine/chase.ts` | Candidate actions re-simulated for marginal gain (units and ₹), with owner, needed-by, act-by and reason |
| What-if | `lib/engine/whatIf.ts` | Part arrives on a date, PO promise moves, PO approved, QC cleared, BOM approved → new score and delta |
| API | `app/api/{score,plan-line/[id],chase,what-if}` | Typed, zod-validated, dynamic (`connection()`), cached per as-of date and month; 400 / 404 / 503 with plain messages |
| CLI | `scripts/score.ts` | `npm run score -- --asOf 2026-12-15 --month 2026-12` (`--source csv` runs without a database) |
| Data change | migration `0001`, `lib/data/clean.ts` | Repeated build rows kept and marked `suspected_duplicate` (D-002) |

## December, as of 15 Dec 2026

`npm run score -- --asOf 2026-12-15 --month 2026-12`

| | |
| --- | --- |
| Plan | `2026-12 final`: 25,250 units, of which 300 (3 lines, cancelled order) are excluded |
| **Readiness (units, on time)** | **26.2%**: 6,537 of 24,950 units. **P10–P90 24.6%–28.4%** |
| Readiness (value) | **26.7%**: ₹6.08 cr of ₹22.80 cr (+800 units of SO-128 CH-60-BB with unknown value) |
| Already built on time | 2,660 units |
| Expected by month end (on time or late) | 9,756 units (39.1%) |

**Why it is low:**
- **The first half is already lost.** 10,650 units were planned before 15 Dec. 2,660 were built on time, 630 late, and **7,360 are still unbuilt** (score 0 now).
- **Old backlog comes first.** 13,370 units of October and November lines are still open, and they take parts first.
- **Glass, BLDC motors and PCBs are late.** Of the 14,300 units still to come, 3,877 are expected on time (27%). The parts that most often stop them:
  - toughened glass 60cm black (2,049 units lost);
  - toughened glass 75cm silver (1,722);
  - BLDC motor (1,315);
  - induction glass top (945);
  - motor bracket 90 (816);
  - BLDC control board (773).
- **These are import or slow suppliers with very old POs.** Eastline Glass is a median 23 days late and Sunrise Glass 16. The top POs are 50–70 days past their promise.

### Top 10 chase actions

Gain = extra units built on time in December if the action is done, from a re-run with the same random futures.

| # | Action | Owner | Gain | Needed by | Act by |
| --- | --- | --- | ---: | --- | --- |
| 1 | Chase Sunrise Glass Works for PO-4827 (toughened glass 75cm silver, 69 days overdue) | Rohan Mehta, Buyer | +737 units, ₹0.63 cr | 22 Dec | 20 Dec |
| 2 | Chase Eastline Glass Co. for PO-4858 (induction glass top + glass 60cm black, 61–65 days overdue) | Rohan Mehta, Buyer | +616, ₹0.51 cr | 17 Dec | **today** |
| 3 | Chase Patel Precision Parts for PO-4804 (motor bracket 90, 64 days overdue) | Arjun Bhatia, Buyer | +566, ₹0.73 cr | 18 Dec | 16 Dec |
| 4 | Chase Shenzhen Brightway PCB for PO-4919 (BLDC control board, 54 days overdue) | Rohan Mehta, Buyer | +486, ₹0.54 cr | 22 Dec | 20 Dec |
| 5 | Chase Hanbit Controls for PO-4931 (touch panel, 48 days overdue; 170 pcs on no PO) | Arjun Bhatia, Buyer | +104, ₹0.15 cr | 26 Dec | 24 Dec |
| 6 | Chase Shakti Sheet Metal for PO-4853 (chimney body 60cm black, 252 of 630 still to come) | Kavya Nair, Buyer | +98, ₹0.06 cr | 19 Dec | 17 Dec |
| 7 | Chase Kaveri Gas Valves for PO-5531 (gas valve with FFD, 6 days overdue) | Kavya Nair, Buyer | +79, ₹0.09 cr | 15 Dec | **today (late)** |
| 8 | Chase Sunrise Glass Works for PO-4832 (toughened glass 75cm silver, 63 days overdue) | Rohan Mehta, Buyer | +74, ₹0.09 cr | 30 Dec | 28 Dec |
| 9 | Approve PO-5247 (Kiran Electricals, AC motor 1100, waiting 33 days) | Manish Gupta, Purchase head | +72, ₹0.07 cr | 28 Dec | **today** |
| 10 | Approve PO-4785 (Pearl River Motor Works, BLDC motor 1350, waiting 73 days) | Manish Gupta, Purchase head | +33, ₹0.04 cr | 16 Dec | **today (late)** |

39 actions have a gain: 23 chase supplier, 5 approve PO, 11 order missing qty. None for QC or BOM: the 24 receipts in QC clear in about 2 days anyway, and no December product has a pending BOM.

**Read gains with two caveats:**
- **"Chase supplier" is an upper bound.** It assumes the PO lands in 2 days (D-019).
- **Gains do not add up.** Two actions on one order can claim the same units.

## Back-test: November, scored as of 1 Nov, against what happened

`npm run score -- --asOf 2026-11-01 --month 2026-11`. Not tuned, as asked.

| Measure | Predicted on 1 Nov | Actual | Gap |
| --- | ---: | ---: | ---: |
| **On time vs plan lines** (the score) | **39.1%**: 8,516 units, P10–P90 34.1%–44.4% | **34.4%**: 7,510 units | **predicted 4.7 pp too high**; actual sits just above P10 |
| Built within November for November plan lines | 53.1%: 11,586 | 52.8%: 11,520 | +0.3 pp |
| All builds dated in November, any plan line | n/a | 14,670 = 67.3% as filed; 12,210 = 56.0% without suspected duplicates | different measure |

**Why 56% (the brief's figure) and 34.4% are both "true":**
- 12,210 / 21,800 = 56.0% counts every build dated in November, with the 44 repeats removed.
- The score counts only units built on or before **their own plan line's date**, matched first-in-first-out.
- Many November builds filled **October backlog** or were built after their line's date. They are real output but not November-on-time.
- Without the suspected duplicates, actual on time is 7,110 (32.6%) and month-end 9,710 (44.5%). The prediction does not change (no November builds were known on 1 Nov).

**Reading the gap honestly:**
- **Parts timing is right.** "By month end" is within 0.3 pp, so the engine knows when parts arrive and what can be built in the month.
- **On-time is too optimistic.** It is high by 4.7 pp because the engine assumes a line is built **the day its parts are there**. Lines get built days later (labour, line capacity, sequence).
- **Phase 3 fix:** this is what `executionFactor` (or a "build lag" in days) is for. Calibrating it on October and November should close most of the gap. Nothing was changed here.
- **Supplier tails are calibrated.** For POs 30+ days late on 1 Nov, the model expected 43.7 of 60 to arrive within 30 days and 34 did (slightly optimistic). For 0–15 days late it expected 88.3 of 116 and 87 did (D-008).

## Tests

`npm test`: **55 passed** (5 files).

- **Phase 1 (31):** cleaning rules, parsing, the cleaning pipeline, and golden counts on the real data.
- **Engine fixtures (20), `tests/engine/engine.test.ts`:**
  - min over parts; allocation order and backlog-first; BOM block and unblock;
  - same-truck correlation (copula and engine level); survival conditioning and censoring;
  - as-of filtering (future rows change nothing, to the last digit);
  - totals add up at every level and in every view; unknown value; fairness rule; cancelled orders;
  - determinism; chase gain equals what-if delta (common random numbers); part-arrives what-if; pending BOM → approve BOM.
- **Golden real data (4), `tests/engine/golden.test.ts`:** December plan totals, score ≈ 26.2%, the tree adds up, November after the fact = 7,510 on time, a chase list with owners. Skipped when `data/` is absent.

Also run:
- `npm run typecheck` ✓ and `npm run lint` ✓.
- `npm run build` ✓ **with `DATABASE_URL` unset**: all 4 API routes are dynamic (ƒ), and the build never touches the database.
- The live API on the production build:
  - all 4 routes return 200;
  - bad dates return 400 (e.g. `2026-13-01`);
  - an unknown plan line and a month with no plan return 404;
  - the day totals add up to the month total exactly.

## Performance

On this laptop (Node 24, Windows), real data, December:

| Step | Time |
| --- | ---: |
| Snapshot + learning | 50–80 ms |
| Simulation, 500 runs, all 30 orders | 0.9–1.4 s (**≈ 2–3 ms per run**) |
| Chase list (≤ 60 candidates, each re-running one order) | 1.3–2 s |
| API, first request / cached | ≈ 2.4 s / ≈ 0.1 s |

Times roughly double when the machine is busy (seen: 3.2 s simulate).

## Pushed back on the brief or the data

1. **"One arrival date per PO" is not what happens.** Only 16 of 397 multi-line POs had all lines arrive on one day. Used a learned correlation (0.20) instead (D-009).
2. **The 44 "duplicate" builds are real.** The stock ledger matches snapshots 99.7% with them and 93.8% without. Phase 1 removed them; now they are kept and marked, and November built is 14,670 (D-002).
3. **Delays from delivered POs only are biased early.** December POs look 3 days late only because the late ones have not arrived. Survival analysis with open POs fixes that (D-006).
4. **The inventory snapshots have holes.** 789 order/part rows are missing. Stock is rebuilt from receipts and builds, which matches 99.7% (D-003).
5. **Most "no PO" gaps are short orders, not missing POs.** Of 354 gaps, 15 were never ordered and 339 were ordered short or lost to rejections. Many were ordered at exactly 80% of need. The reasons and chase titles now say which (D-013).

## Decisions made for you

All in [DECISIONS.md](DECISIONS.md). New this phase:

- **D-001 to D-005:** what is known when, data and plan. As-of = start of day (D-001); repeated builds count (D-002); stock = ledger + snapshot surplus (D-003); fairness / operative plan (D-004); builds fill plan lines FIFO (D-005).
- **D-006 to D-013:** supply. Survival-analysis delays (D-006); shrinkage k = 20 (D-007); PO-age conditioning (D-008); same-PO correlation instead of same truck (D-009); split deliveries (D-010); approval waits (D-011); QC wait and rejects (D-012); missing POs raised today (D-013).
- **D-014 to D-018:** simulation and roll-up. Per-order simulation with free stock copied (D-014); backlog first, two passes (D-015); 500 runs, seed, common random numbers (D-016); cancelled and unknown value (D-017); totals are sums (D-018).
- **D-019 to D-024:** actions and plumbing. Chase list by marginal gain (D-019); owners (D-020); caching and dynamic routes (D-021); execution factor hook at 1.0 (D-022); a line is closed after 2 deliveries (D-023); `zod` and `server-only` added (D-024).

## Known limits (for Phase 3)

- On-time is 4.7 pp optimistic on November (see back-test). Calibrate `executionFactor` or a build lag.
- "Chase supplier" gains are upper bounds, and chase gains are not additive.
- Free stock is copied per order. That is fine while it never binds; it would need a shared pool if it did.
- Repeated builds are counted by default. If the factory says they were double entries, set `countSuspectedDuplicateBuilds: false`.
- The cache must be cleared (server restart) after a re-seed.

**Stopped here. No UI started.**
