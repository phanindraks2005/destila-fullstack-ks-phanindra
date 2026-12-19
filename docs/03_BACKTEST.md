# Back-test and calibration

**Question:** if the engine had run on 1 November, would it have said what November then did? And if it said 70% for a line, did about 70% get built?

**Answer, in one line:** after calibrating on October only, the engine is **+1.4 pp** off on November (35.9% predicted, 34.4% built on time) and **+0.7 pp** off on 1–14 December (25.7% vs 25.0%). Before calibration it was +4.6 and +3.5 pp too optimistic. The actual month landed inside the P10–P90 range every time.

Every table below comes from one command, with a fixed seed (20261215, 500 runs):

```bash
npm run backtest                 # from the database
npm run backtest -- --source csv # straight from data/
```

It takes about 16-21 s (21 s measured in the final audit, from a fresh database). Tables are numbered as the script prints them.

---

## 1. Method: what "known as of 1 November" means

The engine runs as if it were the **start of the day** on the back-test date D (D-001):

- **It sees** POs created before D, approvals before D, receipts (GRN) and QC checks dated before D, builds dated before D, and the latest inventory snapshot dated D or earlier.
- **It does not see** anything dated D or later. A PO approved on 3 Nov is unapproved on 1 Nov. A PO raised on 5 Nov does not exist. A build on 1 Nov has not happened.
- **It never reads** current-state columns (`po.status`, `received_qty`, …). They describe 15 December, not D. A test adds future rows and checks that the score does not change by one digit.
- **Everything it learns** (supplier delays, approval waits, QC times, split deliveries, the build lag, the on-time rate, the "ships now" times) uses only rows before D.

**Two things it is given that a planner on D might not have had:**
- **The month's final plan** is the target, as the fairness rule requires (D-004). Plan versions have no publish date in the data.
- **Cancelled orders** are left out. The cancellation has no date either. Only one December order (300 units) is affected.

**The truth** (what really happened) uses all builds up to 14 Dec, the last day in the data. Builds are matched to plan lines first-in-first-out (D-005). A line's units count **on time** if built on or before its date.

### 1. What each back-test date cannot see

| Back-test date | POs not yet raised | Known POs not yet approved | Receipts (GRN) not yet | QC checks not yet | Builds not yet | Snapshot rows after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| October (training): as of 2026-10-01 | 802 of 1558 | 58 | 1418 of 2196 | 1419 of 2172 | 325 of 325 | 14512 of 14512 |
| November (test): as of 2026-11-01 | 435 of 1558 | 58 | 820 of 2196 | 826 of 2172 | 239 of 325 | 11128 of 14512 |
| 1-14 December (test): as of 2026-12-01 | 129 of 1558 | 32 | 228 of 2196 | 226 of 2172 | 69 of 325 | 4748 of 14512 |

**1 October is special: no build and no inventory snapshot exists before it.** The first of each is on 5 Oct.
- With no snapshot, the engine first had **zero stock of everything**, including the screws, labels and manuals that nobody ever orders on a PO. It predicted **2.0%** for October against **35.5%** built.
- The fix (D-025): with no snapshot, the 10 approved-BOM parts that are never on any PO are treated as bulk consumables. Every later snapshot holds them in bulk. This rule does nothing from 5 Oct on.
- With no build history, nothing about execution can be learned on 1 Oct. October uses priors. That makes October the training month (below).

### Train and test

| Month | As of | Role | Scored lines |
| --- | --- | --- | --- |
| October | 1 Oct | **Training.** Every candidate was compared here, and the priors were set here. | All 154 lines (17,050 units) |
| November | 1 Nov | **Test.** Run once with the chosen method, no change after. | All 208 lines (21,800 units) |
| December | 1 Dec | **Test.** Run once, no change. | The 101 lines dated 1–14 Dec (10,650 units). Later lines have no outcome yet. |

---

## 2. October: the candidates

The Phase 2 finding: on-time was about 5 pp too optimistic, because a line was assumed built **the same day** its last part passed QC. Three kinds of fix were tried, on October only. For candidates (a) and (b) the values were learned **from October's own builds**, which is the most flattering case.

**Measures** (lower error, line error and Brier are better):
- **Error:** predicted minus actual on-time share for the month.
- **Line error (MAE):** the average gap between a line's predicted and actual on-time share.
- **Brier:** the squared version, units-weighted.
- **Inside own P10–P90:** how often a line's actual units fell inside its own range. About 80% would be ideal; much higher means the ranges are wide, much lower means they are overconfident.

### 2. October: calibration candidates (training month only)

Learned from October's own 86 builds: build lag median 1 day (values: 1; 22 builds where parts were late), on-time rate when parts were in time 94.3% (64 builds).

Actual October: 35.5% on time per plan line, 48.7% by month end.

| Candidate | Predicted on time | Error | By month end (error) | Line error (MAE) | Brier | Lines inside own P10–P90 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| none (Phase 2: parts are the only limit) | 40.9% | +5.4 pp | 51.9% (+3.2 pp) | 18.3% | 0.0809 | 93% |
| (a) build lag 1 day (= October learned) | 39.9% | +4.4 pp | 50.7% (+2.0 pp) | 17.7% | 0.0802 | 92% |
| (a) build lag 2 days | 38.8% | +3.3 pp | 49.7% (+1.0 pp) | 17.0% | 0.0792 | 91% |
| (a) build lag 3 days | 37.7% | +2.2 pp | 48.5% (-0.2 pp) | 16.4% | 0.0776 | 90% |
| (b) capacity = p50 of daily output (IC 100, HB 150, CH 170) | 27.7% | -7.8 pp | 51.9% (+3.2 pp) | 23.3% | 0.1141 | 79% |
| (b) capacity = p75 of daily output (IC 120, HB 240, CH 250) | 34.4% | -1.0 pp | 51.9% (+3.2 pp) | 20.8% | 0.0940 | 86% |
| (b) capacity = p90 of daily output (IC 200, HB 290, CH 380) | 38.5% | +3.0 pp | 51.9% (+3.2 pp) | 19.5% | 0.0862 | 90% |
| (b) capacity = p100 of daily output (IC 200, HB 600, CH 1190) | 40.9% | +5.4 pp | 51.9% (+3.2 pp) | 18.3% | 0.0811 | 93% |
| (c) factor 0.87, every line scaled | 35.6% | +0.1 pp | 51.9% (+3.2 pp) | 19.1% | 0.0784 | 68% |
| (c) factor 0.94, every line scaled | 38.5% | +3.0 pp | 51.9% (+3.2 pp) | 18.6% | 0.0784 | 67% |
| (c) rate 0.87, whole line slips | 35.6% | +0.1 pp | 51.9% (+3.2 pp) | 19.1% | 0.0786 | 98% |
| (c) rate 0.94, whole line slips | 38.5% | +3.0 pp | 51.9% (+3.2 pp) | 18.6% | 0.0787 | 93% |
| **(a)+(c) learned: lag 1 day + rate 0.94, line slips (chosen)** | 37.5% | +2.0 pp | 50.7% (+2.0 pp) | 18.0% | 0.0785 | 92% |
| (a)+(c) lag 3 days + rate 0.94 (best fit, not learned) | 35.5% | +0.0 pp | 48.5% (-0.2 pp) | 16.8% | 0.0765 | 90% |

### What each candidate means and why it won or lost

**(a) Build lag.** The days between the last part passing QC and the build. It is measured on builds whose parts were late, because the factory built those as soon as it could.
- In October that was 1 day for all 22 such builds. Over all history to 15 Dec: 1 day × 87, 2 × 55, 3 × 8, never 0.
- It improves every measure. On its own it still leaves +4.4 pp.
- A fixed 3 days fits best, but the data never says 3 days typically. Choosing it would be fitting, not learning (D-026).

**(b) Daily capacity per product family**, scheduled in plan order. **Rejected (D-028).**
- At the typical day's output it is far too pessimistic (−7.8 pp).
- At the quantile that fits the total (p75), the per-line error is the worst of all (20.8%). It pushes the wrong lines late.
- The factory's best days (1,190 chimneys, 1,490 units in total) are above its biggest plan days (1,100). Low output on most days is a parts problem, which the engine already models. A cap counts it twice.

**(c) Execution factor.** Two readings were tried:
- **Scale every line by f:** fits the total at f = 0.87, but 32% of lines then fall outside their own range. A line that is really "all or nothing" is predicted at 87% in every run. **Rejected.**
- **On-time rate:** in each run a line makes its date with probability f, or slips whole. This matches the data: 135 of 154 October lines were built 0% or 100% on time. And f has a meaning: when parts are there in time, 94% of lines are built by their date (October, 64 builds). Learned, not fitted.

**Chosen: (a) + (c) learned, both from data before the as-of date** (D-026, D-027).
- The lag is sampled from past lags. The on-time rate applies to lines whose parts were in time.
- Both need ≥ 10 past builds. Otherwise the priors are 1 day and 0.94: October's values, so October is in-sample (D-031).
- It does not hit October exactly (+2.0 pp). That was the point: **the best fit on the training month was not chosen, the learned one was.**
- A slipped line still counts by month end. Slips in the data are 1–2 days, so month end changes only through the lag (D-032).

### 3. Execution model used on each date (learned only from builds before it)

| Date | Past builds | Build lag (days × builds) | On-time rate when parts in time |
| --- | ---: | ---: | ---: |
| October (training): 2026-10-01 | 0 | 1 d (October prior) | 94.0% (October prior) |
| November (test): 2026-11-01 | 86 | 1 d × 22 | 94.3% (64 builds) |
| 1-14 December (test): 2026-12-01 | 256 | 1 d × 66, 2 d × 37, 3 d × 8 | 94.6% (145 builds) |
| 15 December (today): 2026-12-15 | 325 | 1 d × 87, 2 d × 55, 3 d × 8 | 93.1% (175 builds) |

---

## 3. Results: before vs after calibration

"Before" = Phase 2 (no lag, no slips). "After" = the chosen method, learned on each date. Nothing was changed after the October choice.

### 4. Before vs after calibration

|  | Predicted on time | P10 – P90 | Actual on time | Error | Actual inside range? | By month end: predicted vs actual | Line error (MAE) | Brier | Lines inside own range |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| October (training), before (17,050 units) | 40.9% | 36.2% – 46.1% | 35.5% | +5.4 pp | **no** | 51.9% vs 48.7% | 18.3% | 0.0809 | 93% |
| October (training), **after** | 37.5% | 32.6% – 42.6% | 35.5% | +2.0 pp | yes | 50.7% vs 48.7% | 18.0% | 0.0785 | 92% |
| November (test), before (21,800 units) | 39.1% | 34.1% – 44.4% | 34.4% | +4.6 pp | yes | 53.1% vs 52.8% | 17.3% | 0.0766 | 96% |
| November (test), **after** | 35.9% | 31.0% – 40.9% | 34.4% | +1.4 pp | yes | 52.0% vs 52.8% | 17.2% | 0.0725 | 96% |
| 1-14 December (test), before (10,650 units) | 28.4% | 23.4% – 33.7% | 25.0% | +3.5 pp | yes | n/a (month not over) | 7.9% | 0.0235 | 91% |
| 1-14 December (test), **after** | 25.7% | 21.5% – 30.8% | 25.0% | +0.7 pp | yes | n/a (month not over) | 7.1% | 0.0221 | 91% |

**Reading it:**
- **On time:** the error falls by 3.2 pp in November and 2.8 pp in December, out of sample. Line error and Brier improve too.
- **By month end:** November moves from +0.3 to −0.8 pp. That is slightly worse in size, but it was already close, and the lag (the only part that touches it) is real.
- **December's line error is small** (7.1%) because most 1–14 Dec lines are certain one way or the other on 1 Dec: either built from stock or waiting on a PO far overdue.

### 5. Reliability: "if we said 70%, did about 70% get built?"

Plan lines are grouped by their predicted on-time share. For each group: the units-weighted predicted share vs the share actually built on time.

**November (test)**

| Predicted on-time share | Before: lines | Before: predicted | Before: actual | After: lines | After: predicted | After: actual |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0-20% | 83 | 4% | 1% | 91 | 4% | 4% |
| 20-40% | 45 | 30% | 18% | 44 | 30% | 21% |
| 40-60% | 22 | 49% | 59% | 19 | 50% | 62% |
| 60-80% | 11 | 69% | 53% | 9 | 70% | 63% |
| 80-100% | 47 | 98% | 93% | 45 | 93% | 93% |

**1-14 December (test)**

| Predicted on-time share | Before: lines | Before: predicted | Before: actual | After: lines | After: predicted | After: actual |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0-20% | 62 | 2% | 0% | 67 | 3% | 0% |
| 20-40% | 16 | 28% | 23% | 11 | 26% | 36% |
| 40-60% | 0 | – | – | 1 | 57% | 50% |
| 60-80% | 6 | 73% | 62% | 6 | 69% | 67% |
| 80-100% | 17 | 98% | 95% | 16 | 94% | 95% |

**October (training)**

| Predicted on-time share | Lines | Predicted | Actual |
| --- | ---: | ---: | ---: |
| 0-20% | 77 | 7% | 9% |
| 20-40% | 21 | 30% | 18% |
| 40-60% | 16 | 51% | 47% |
| 60-80% | 7 | 68% | 31% |
| 80-100% | 33 | 93% | 95% |

**What it says:**
- **The ends are right.** "Almost surely not" lines (0–20%) and "almost surely yes" lines (80–100%) behave as predicted in every month. Together they are 65–82% of lines.
  - Calibration fixed the top bucket: before, it said 98% and got 93–95%. Now it says 93–94% and gets 93–95%.
- **The middle is noisy, and the sample is small.** In November, 20–40% lines came in at 21% (too high), while 40–60% lines came in at 62% (too low). Both are near-coin-flip lines, 19–44 lines per bucket. No consistent direction across the three months, so nothing was changed for it.
- **October 60–80% (7 lines: 68% vs 31%)** is the weakest cell. These are lines whose parts were expected just in time when October had no build history.

### 6. How often the actual fell inside the P10–P90 range (after calibration)

A P10–P90 range should hold the truth about 80% of the time.

| Back-test | Plan lines inside | …of lines with a real range (P10 < P90) | Orders inside | …of orders with a real range | Month inside |
| --- | ---: | ---: | ---: | ---: | ---: |
| October (training) | 141 of 154 (92%) | 72 of 78 (92%) | 19 of 24 (79%) | 17 of 21 (81%) | yes |
| November (test) | 199 of 208 (96%) | 92 of 96 (96%) | 25 of 28 (89%) | 20 of 23 (87%) | yes |
| 1-14 December (test) | 92 of 101 (91%) | 19 of 20 (95%) | 16 of 18 (89%) | 6 of 6 (100%) | yes |

- **Lines: 91–96% inside, a little more than 80%.** Line ranges are wide because a line is mostly all-or-nothing, so its range is often "0 to all". That is honest, not a flaw.
- **Orders: 79–89% inside**, about where it should be.
- **The month was inside every time after calibration.** Before, October was outside (actual 35.5% below 36.2%).
- Three months are too few to judge month-level coverage.

---

## 4. Three ways to count "built"

The 56% / 67% figures quoted for November and the score's 34% are not in conflict. They count different things.

### 7. Three ways to count "built" (full months)

| Month | Final plan | 1. On time, per plan line (the score) | 2. By month end, this month's lines | 3a. All builds dated in month, as filed | 3b. … without suspected duplicates |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2026-10 | 17,050 | 6,050 (35.5%) | 8,300 (48.7%) | 8,300 (48.7%) | 7,800 (45.7%) |
| 2026-11 | 21,800 | 7,510 (34.4%) | 11,520 (52.8%) | 14,670 (67.3%) | 12,210 (56.0%) |

In plain words:
1. **On time, per plan line:** of the units planned for each day, how many were built on or before that day. This is **the score**.
2. **By month end:** of this month's planned units, how many were built before the month was out, late or not.
3. **All builds dated in the month,** whatever they were for. In November, 3,150 of the units built (14,670 − 11,520) went to **other months' lines**: October's backlog, or December lines built early.
   - 67.3% counts every build row.
   - 56.0% drops the 44 rows that repeat an earlier row.

**Why the score uses on time:**
- A plan is a promise for a date: customers, trucks and the next month's plan depend on it.
- (2) hides lateness: a line due 3 Nov and built 29 Nov counts as fine.
- (3) rewards slipping: work from last month makes this month look better, and moving a hard build out of the month would *raise* it, which the brief forbids.

The engine predicts (1) and (2). Both are back-tested above.

---

## 5. The 44 suspected duplicate builds

44 production rows repeat an earlier row (same day, order, product, quantity). D-002 counts them as real builds, because the stock ledger matches the inventory snapshots 99.7% with them and 93.8% without. If they were double entries, November changes as follows.

### 8. November with and without the 44 suspected duplicate builds

|  | Learned on-time rate | Predicted on time | Actual on time | Error | By month end: predicted vs actual |
| --- | ---: | ---: | ---: | ---: | ---: |
| Duplicates counted (default), after | 94.3% | 35.9% | 34.4% | +1.4 pp | 52.0% vs 52.8% |
| Duplicates removed, before | 100.0% | 39.1% | 32.6% | +6.4 pp | 53.1% vs 44.5% |
| Duplicates removed, after | 86.2% | 32.8% | 32.6% | +0.2 pp | 52.0% vs 44.5% |

- **On time:** the calibration holds either way (+1.4 or +0.2 pp). Without the duplicates fewer October builds were on time, so the learned rate drops to 86%, and it tracks that.
- **By month end:** without the duplicates the engine is **7.5 pp too optimistic**, against −0.8 pp with them. Parts were there for 52% and consumed, as the stock shows. So either the builds happened, or the parts vanished. This is more evidence that the "duplicates" are real builds (D-002).

---

## 6. December as of today

### 9. December as of 15 Dec, and "ships now" times

|  | Score | P10 – P90 | Expected units | Value score |
| --- | ---: | ---: | ---: | ---: |
| Before calibration (Phase 2) | 26.2% | 24.6% – 28.4% | 6,537 | 26.7% |
| **After calibration** | 24.6% | 23.1% – 26.6% | 6,150 | 25.1% |

| Lane | If the supplier ships now: days to GRN (p10 of its order-to-GRN times) |
| --- | ---: |
| Domestic | 4 |
| Import | 7 |

The "ships now" times drive the chase plan (D-029). There is no dispatch date in the data. A supplier's fastest 10% of past orders, from order to GRN, is the best evidence of how fast it can deliver when the goods are ready. Raw p10: domestic 3 days, import 6. The learned values are 1 day higher, because still-open orders count as "not yet" (Kaplan-Meier). Per supplier they are shrunk toward the lane. The action plan for 15 Dec is in [PHASE_3_REPORT.md](PHASE_3_REPORT.md) and in `npm run score`.

---

## 7. What the back-test taught us, and what changed

| Finding | Change |
| --- | --- |
| On 1 Oct there is no snapshot, so the engine thought nothing was in stock (2.0% vs 35.5%). | Never-purchased approved-BOM parts count as bulk consumables until the first snapshot (D-025). |
| Lines are not built the day parts pass QC. The factory takes 1–3 days, 1 typically. | Learned build lag, sampled per line (D-026). |
| Even with parts in time, about 6% of lines miss their date, and they miss it whole. | Learned on-time rate, applied as a whole-line slip (D-027, supersedes D-022). |
| Daily output is not capped. Peak days exceed peak plan days. | No capacity model (D-028). |
| Slips are 1–2 days, so they stay in the month. | The rate touches on-time only (D-032). |
| The duplicates make month end fit (−0.8 vs −7.5 pp). | D-002 confirmed; default unchanged. |
| "2 days" for a chased import is not real. | Chase = ships now, at the supplier's own fast lead time (D-029). |

## 8. Limits, honestly

- **October is in-sample.** No builds exist before 5 Oct, so its priors are its own values. Only November and 1–14 Dec are true tests: about 1.5 months, 309 lines.
- **One November is one draw.** +1.4 pp is inside the noise of a single month: the P10–P90 range is ±5 pp. The calibration removed a consistent bias seen in three back-tests. It does not prove the engine is accurate to 1 pp.
- **The middle buckets are noisy** (20–60% predicted). They are near-coin-flip lines, and there are too few of them to fix without overfitting.
- **The build lag and on-time rate are factory-wide.** Per family there are only about 20 builds each before November.
- **December's test stops at 14 Dec,** the last day with outcomes, and covers only lines dated before 15 Dec.
- **"Ships now" is a best realistic case, not a promise.** The engine assumes the supplier has the goods. Nothing in the data records what a chase call achieved.
- **The plan and cancellations are taken as known** on every back-test date. The data has no publish or cancel dates.
