# Phase 3 report: back-test, calibration, realistic action plan

> **History:** written at the end of Phase 3; test counts and status are from that time.

**Status:** back-test, calibration, the lane-aware "ships now" chase and the greedy action plan are done. No UI. Full method and every table: [03_BACKTEST.md](03_BACKTEST.md) (`npm run backtest` reproduces them).

## What was built

| Piece | Where | What it does |
| --- | --- | --- |
| Execution model | `lib/engine/execution.ts` | Learns, from builds before the as-of date only, the **build lag** (days from "last part usable" to the build) and the **on-time rate** (share of lines built by their date when parts were in time). Priors = October's values when fewer than 10 builds exist. |
| Simulation | `lib/engine/simulate.ts` | A line counts on time only if its parts are usable `lag` days before its date (lag sampled per line and run). In each run, a line whose parts are in time slips whole with probability 1 − rate. Month end uses the lag but not the rate. |
| First-days stock | `lib/engine/asOf.ts` | Before the first snapshot (5 Oct), never-purchased approved-BOM parts count as bulk consumables (D-025). |
| "Ships now" time | `lib/engine/suppliers.ts` | p10 of each supplier's order-to-GRN times (Kaplan-Meier, shrunk to its lane): domestic 4 days, import 7. |
| Action plan | `lib/engine/chase.ts` | `chasePlan`: greedy, 10 steps; each gain is measured after the steps above; cumulative score per step; single gains kept; "raise PO" listed apart as already assumed. `chaseList` (single gains) kept. |
| Back-test harness | `lib/engine/backtest.ts`, `scripts/backtest.ts` | Truth per line (on time, by month end), reliability buckets, P10–P90 coverage (lines, orders, month), duplicates and capacity variants. `npm run backtest` prints every table. |
| API / CLI | `app/api/chase`, `scripts/score.ts` | `/api/chase` returns the plan by default (`mode=single` for the list). `npm run score` prints the plan, and for a past month predicted vs actual. |

## Calibration: chosen on October, tested on November and December

All units-weighted on-time shares. "Before" = Phase 2 (no lag, no slips). "After" = learned lag + on-time rate.

| Back-test | Role | Before | After | Actual | Error before → after | Actual in P10–P90 (after) |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| October, as of 1 Oct | training | 40.9% [36.2–46.1] | 37.5% [32.6–42.6] | 35.5% | +5.4 → **+2.0 pp** | yes (before: no) |
| November, as of 1 Nov | **test** | 39.1% [34.1–44.4] | 35.9% [31.0–40.9] | 34.4% | +4.6 → **+1.4 pp** | yes |
| 1–14 Dec, as of 1 Dec | **test** | 28.4% [23.4–33.7] | 25.7% [21.5–30.8] | 25.0% | +3.5 → **+0.7 pp** | yes |

Also improved, out of sample: line error (Nov 17.3 → 17.2%, Dec 7.9 → 7.1%) and Brier (Nov .0766 → .0725, Dec .0235 → .0221). November by month end: 53.1% → 52.0% predicted, vs 52.8% actual.

**Candidates on October** (full table in 03_BACKTEST.md §2):

| Candidate | October error | Line error | Verdict |
| --- | ---: | ---: | --- |
| None (Phase 2) | +5.4 pp | 18.3% | |
| (a) learned build lag, 1 day | +4.4 pp | 17.7% | Real, learned; not enough alone |
| (b) capacity per family, p50 / p75 of daily output | −7.8 / −1.0 pp | 23.3% / 20.8% | **Rejected:** the factory's best days exceed its biggest plan days. Output is capped by parts, which the engine already models (D-028). |
| (c) flat factor 0.87 on every line | +0.1 pp | 19.1% | **Rejected:** fits the total, but 32% of lines fall outside their own range (D-027) |
| **(a) + (c) as a learned whole-line on-time rate (0.94)** | **+2.0 pp** | 18.0% | **Chosen:** both numbers have a meaning and are learned on any date |
| (a) + (c) with a fixed 3-day lag | 0.0 pp | 16.8% | Best fit, **not chosen**: the data says 1 day, so 3 would be tuning |

**Reliability, after** (predicted vs actual on-time share per bucket, number of lines in brackets; before/after for both test months is in 03_BACKTEST.md §5):

| Predicted | November | 1–14 Dec |
| --- | --- | --- |
| 0–20% | 4% vs 4% (91) | 3% vs 0% (67) |
| 20–40% | 30% vs 21% (44) | 26% vs 36% (11) |
| 40–60% | 50% vs 62% (19) | 57% vs 50% (1) |
| 60–80% | 70% vs 63% (9) | 69% vs 67% (6) |
| 80–100% | 93% vs 93% (45) | 94% vs 95% (16) |

The ends are right, and they hold 65–82% of lines. The middle is noisy, with small samples and no consistent direction. Before calibration the top bucket said 98% and got 93–95%.

**Coverage, after:**
- Plan lines inside their own P10–P90: 92% / 96% / 91% (Oct / Nov / Dec). Wide, because lines are all-or-nothing.
- Orders inside: 79% / 89% / 89%.
- The month was inside its range all three times.

**Duplicates (November):**

| | Rate learned | Predicted | Actual | Error | Month end: predicted vs actual |
| --- | ---: | ---: | ---: | ---: | --- |
| Counted (default) | 94.3% | 35.9% | 34.4% | +1.4 pp | 52.0% vs 52.8% |
| Removed | 86.2% | 32.8% | 32.6% | +0.2 pp | 52.0% vs **44.5%** |

On time is fine either way. By month end, removing them leaves parts consumed with no build (7.5 pp gap), which supports D-002: they are real builds.

## December, as of 15 Dec 2026

| | Phase 2 | **Phase 3** |
| --- | ---: | ---: |
| Readiness (units, on time) | 26.2% [24.6–28.4] | **24.6% [23.1–26.6]**: 6,150 of 24,950 units |
| Readiness (value) | 26.7% | **25.1%** |
| Execution used | none | lag 1 day typically (values 1–3, learned from 150 builds), on-time rate 93.1% (175 builds) |

### The action plan (default)

Do the actions in order. Each gain is measured with the actions above it already done (same random futures), so the column adds up exactly.

| # | Action | Owner | Gain (alone) | Score after 1..n | Needed by | Act by |
| --- | --- | --- | ---: | ---: | --- | --- |
| | **Today** | | | **24.6%** | | |
| 1 | Chase Sunrise Glass Works, PO-4827 (toughened glass 75cm silver) | Rohan Mehta, Buyer | +682 (682) | 27.4% | 22 Dec | today |
| 2 | Chase Shenzhen Brightway PCB, PO-4919 (BLDC control board) | Rohan Mehta, Buyer | +389 (389) | 28.9% | 22 Dec | today |
| 3 | Chase Patel Precision Parts, PO-4804 (motor bracket 90) | Arjun Bhatia, Buyer | +244 (244) | 29.9% | 18 Dec | today |
| 4 | Chase Hanbit Controls, PO-4931 (touch panel) | Arjun Bhatia, Buyer | +92 (92) | 30.3% | 26 Dec | 16 Dec |
| 5 | Chase Shakti Sheet Metal, PO-4855 (chimney body 90cm silver) | Kavya Nair, Buyer | +143 (**27**) | 30.9% | 26 Dec | 20 Dec |
| 6 | Chase Sunrise Glass Works, PO-4832 (toughened glass 75cm silver) | Rohan Mehta, Buyer | +66 (66) | 31.1% | 30 Dec | 23 Dec |
| 7 | Approve PO-5247 (Kiran Electricals, AC motor 1100) | Manish Gupta, Purchase head | +54 (54) | 31.3% | 28 Dec | today |
| 8 | Approve PO-5173 (Eastline Glass, toughened glass 60cm black) | Manish Gupta, Purchase head | +52 (**22**) | 31.6% | 23 Dec | today |
| 9 | Chase Shakti Sheet Metal, PO-4900 (chimney body 75cm black) | Kavya Nair, Buyer | +48 (**6**) | 31.8% | 29 Dec | 23 Dec |
| 10 | Chase Neelkanth Foam, PO-5171 (EPS foam set 75cm) | Rohan Mehta, Buyer | +28 (28) | 31.9% | 26 Dec | 20 Dec |

**Do actions 1–5 → December goes from 24.6% to 30.9%. Do all 10 → 31.9%** (+1,800 units, +₹1.89 cr).

- **Steps 5, 8 and 9 are worth much more inside the plan than alone.** They are the second part blocking the same lines: chasing the chimney body is worth 27 units alone, but 143 once the glass and brackets are coming.
- **"Already assumed in the score"** (raise these POs today, or lose the units): touch panel for SO-173 (19 units), gas valve for SO-162 (19), EPS foam for SO-162 (9), motor bracket 75 for SO-172 (6), EPS 90 for SO-174 (4).

**What changed from Phase 2's list:**
- **Eastline Glass PO-4858 (old #2, +616 units) is gone.** It is an import needed 17 Dec, and its suppliers' fastest real delivery is 7 days.
- Patel PO-4804 drops from +566 to +244. Its fastest real delivery (4 days) barely meets 18 Dec.
- "Act by" is now today for the top 3, because each supplier needs its own lead time, not 2 days.

## Tests

`npm test`: **72 passed** (7 files; was 55).

- **New, `tests/engine/calibration.test.ts` (9):**
  - build lag: parts usable on the build date are late with a 1-day lag and on time with none; a late build still counts by month end;
  - on-time rate: a line slips whole (P10 = 0, P90 = all, expected ≈ rate × units, month end unchanged); the rejected "scale" mode trims every run;
  - learning: lag 2 and rate 0.8 recovered exactly from a made-up history; only builds before the date are used, with the priors when there are fewer than 10;
  - first-days stock: never-purchased parts count as consumables with no snapshot, and the snapshot decides once one exists.
- **New, `tests/engine/chasePlan.test.ts` (6):**
  - "ships now" is learned per supplier and is slower for imports;
  - an overdue PO lands at today + fast lead, and a PO not yet due keeps its promise;
  - the import PO cannot make the date, so it is not an action.
  - Greedy plan:
    - it starts from today's score;
    - the second action's gain is measured after the first (it is larger than its gain alone);
    - cumulative = start + the gains above, exactly, and equals a full re-run with all steps applied.
- **Golden (6, was 4):**
  - December ≈ 24.6%;
  - back-test numbers reproducible with the fixed seed (Oct 37.5%, Nov 35.9%, Dec-1 25.7%, Nov before 39.1%, actuals 6,050 / 7,510);
  - December's plan adds up exactly.
- **Phase 2 fixture tests** now pin `buildLagDays: 0, executionFactor: 1`. They test the parts logic exactly; execution is tested separately.

Also run:
- `npm run typecheck` ✓, `npm run lint` ✓.
- `npm run build` ✓ with `DATABASE_URL` unset.
- Live API on the production build:
  - `/api/chase` returns the plan, and the cumulative score matches the CLI;
  - `mode=single` returns the list, and a bad `mode` returns 400;
  - `/api/score` reports the execution model.

## Timings

Real data, 15 Dec, this laptop:

| Step | Time |
| --- | ---: |
| Snapshot + learning (now incl. execution) | 70–140 ms |
| Simulation, 500 runs | 0.9–1.4 s |
| **Action plan, 10 steps** (68 one-order re-runs; only orders changed by the last step are re-run, others cached) | **1.3–2.5 s** |
| Single-action list (≤ 60 re-runs) | 1.3–1.5 s |
| `npm run backtest` (every table, from scratch) | 16 s |
| `npm test` | 8 s |

## Pushed back on the brief or the data

1. **October cannot be a clean training month for learned values.** No builds and no stock count exist before 5 Oct. So nothing about execution can be learned on 1 Oct, and the engine first scored October at 2%. Fixed the stock (D-025). The execution priors are October's own learned values, so October is in-sample by construction. November and 1–14 Dec are the real tests (D-031).
2. **The best fit on October was not chosen.** A fixed 3-day lag fits October exactly, but the data says 1 day. The learned version leaves +2.0 pp on October and does better out of sample.
3. **"Imports cannot arrive soon" is only partly true.** 10% of import orders reach GRN within 6 days of the order, so these suppliers ship from stock. The learned import time is 7 days, not weeks (D-029).
4. **Capacity is not the bottleneck.** The brief suggested a daily capacity per family. The data shows peak output above peak plan, and capacity at any quantile makes per-line accuracy worse (D-028).
5. **The middle reliability buckets were not "fixed".** They are noisy, with no consistent direction across months and 1–44 lines each. A fix would overfit.

## Decisions made for you

All in [DECISIONS.md](DECISIONS.md). New this phase:

- **D-025:** before the first stock count, never-purchased parts count as bulk consumables.
- **D-026:** learned build lag, sampled per line; fixed 3 days rejected as tuning.
- **D-027:** learned on-time rate, applied as a whole-line slip. **Supersedes D-022** (fixed 1.0 factor). Flat scaling rejected.
- **D-028:** daily capacity per family rejected, with numbers.
- **D-029:** "chase" = supplier ships now, at its own p10 order-to-GRN time (domestic 4, import 7 days). **Supersedes the 2-day rule in D-019.**
- **D-030:** greedy additive action plan as the default; "raise PO" listed apart as already assumed. **Supersedes D-019's single-gain default.**
- **D-031:** train on October, test on November and 1–14 Dec; priors = October's values.
- **D-032:** the on-time rate does not touch the month-end measure.

New parameters (all in [01_PARAMETERS.md](01_PARAMETERS.md)): `buildLagDays` ("learned"), `buildLagPriorDays` (1), `executionFactor` (now "learned"), `executionFactorPrior` (0.94), `slipMode` ("line"), `capacityQuantile` (null, back-test only), `chaseArrivalQuantile` (0.1, replaces `chasedArrivalDays`), `chasePlanSteps` (10).

## Known limits

- **Only about 1.5 test months.** A +1.4 pp November error is within one month's noise (its range is ±5 pp). What is shown is that a consistent optimistic bias is gone.
- **The lag and rate are factory-wide,** not per product family. There is too little history per family before November.
- **"Ships now" assumes the supplier has the goods.** Nothing in the data records what a chase achieved.
- **Capacity is in the back-test harness only.** It is not in what-if or the plan.
- **Plan versions and cancellations have no dates,** so they are taken as known on every back-test date.
- **Free stock is still copied per order** (D-014). It never binds in this data.

**Stopped here. No UI started.**
