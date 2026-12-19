# 01 · Engine parameters

Every number the score engine uses: what it is, why it exists, how it is set, and which data it comes from.
Defaults live in [`lib/engine/params.ts`](../lib/engine/params.ts). Phase 3 calibrated the execution model on October only (the training month) and tested it on November and 1–14 December: see [03_BACKTEST.md](03_BACKTEST.md).
Numbers below are as of **15 Dec 2026** unless a date is given. Decisions behind them: [DECISIONS.md](DECISIONS.md).

## The score

**Plan Readiness Score** = expected units of the month's **final** plan built on or before their planned build date ÷ planned units.

- **Value score:** the same, with each unit weighted by its order's `unit_price`. Units of order lines with no price (SO-128 / CH-60-BB, 800 units) count in the unit score and show as "value unknown".
- **Range:** P10 to P90 over the simulation runs.
- **Also reported:** expected units built **by month end** (on time or late), which is what the November back-test compares with.

## Knobs (set in `EngineParams`)

| Parameter | Default | What it does | Why this value | Data behind it |
| --- | --- | --- | --- | --- |
| `runs` | **500** | Monte Carlo runs per score. | Running seeds 20261215, 1 and 2 gives 24.65%, 24.74% and 24.73% (re-measured in the final audit, D-079; Phase 2 gave 26.20 / 26.26 / 26.20% before calibration), so sampling noise is about 0.1 pp. That is over thirty times smaller than the P10–P90 width (3.5 pp). 1,000 runs doubles the time for no visible change. | Timing: 100 runs 0.24 s, 500 runs 0.9 s, 1,000 runs 2.2 s. |
| `seed` | **20261215** | Base of every random stream. | Same data + same seed = the same answer to the last digit (tested). | n/a |
| `shrinkK` | **20** | How far a supplier's own history is trusted vs its lane (Domestic / Import). Weight on its own data = n / (n + 20). | A supplier with 10 deliveries is ⅓ itself; one with 160 is 89% itself. 7 of 32 suppliers have no delivered history at all and use the lane. | 2 to 185 deliveries per supplier. Sensitivity (final audit, D-079): k = 5 → 24.54%, k = 20 → 24.65%, k = 80 → 24.93%. |
| `tailMeanDays` | **14** | Mean of the exponential tail used when a PO is already later than anything in that supplier's history. | Without a tail, a PO later than the worst case ever seen would have nowhere to go. 14 days is about the gap between the lane p50 and p90. | Domestic delay p50 8 / p90 32 days; Import p50 15 / p90 42 (delivered lines only). |
| `samePoCorrelation` | **"learned"** | Correlation between the delays of two lines on the same PO (Gaussian copula). | The data does not support "one truck per PO" (see D-009). Learned value: **0.20** on 15 Dec, **0.26** on 1 Nov. | 16 of 397 multi-line POs had all first deliveries on one day. Sensitivity (final audit, D-079): ρ = 0 → 24.70%, ρ = 0.5 → 24.68% (default 24.65%). |
| `buildLagDays` | **"learned"** | Days between the last part becoming usable (QC passed) and the build. A line counts as on time only if its parts are usable `lag` days before its date. Sampled per line and run from the learned values. | Phase 2 assumed a build the same day parts pass QC, and was 4.6–5.4 pp optimistic. It is learned from builds before the as-of date where parts were late (the line built as soon as it could). | 1 day × 87, 2 days × 55, 3 days × 8 (325 builds to 15 Dec). October alone: 1 day × 22. D-026. |
| `buildLagPriorDays` | **1** | The lag used when fewer than 10 builds exist before the date (no builds before 5 Oct). | October's learned value (training month). | D-026, D-031. |
| `executionFactor` | **"learned"** | On-time rate: when parts are there in time, the share of lines built by their date. Applied to simulated (not already built) lines. A line that slips still counts by month end. | Learned from past builds whose parts were usable at least `lag` days before the line's date. **Changed in Phase 3** (D-027 supersedes D-022): from a fixed 1.0 multiplier to a learned rate. | 94.3% from October, 94.6% to 1 Dec, 93.1% to 15 Dec (175 builds). |
| `executionFactorPrior` | **0.94** | The rate used when there is too little build history. | October's learned value. | D-027, D-031. |
| `slipMode` | **"line"** | How the rate is applied. "line": in each run a line makes its date with probability = rate, or slips whole. "scale": every line × rate. | Real plan lines are mostly all-or-nothing on time: 135 of 154 in October (88%), 186 of 208 in November (89%). "scale" fits the October total equally well but puts 32% of lines outside their own range. | October: line-level coverage 93% (line) vs 67% (scale). D-027. |
| `capacityQuantile` | **null (off)** | Back-test candidate only: cap simulated units per product family per day at this quantile of past daily output. | Rejected on October: at the typical day (p50) it predicts 27.7% vs 35.5% actual. The quantile that fits the total (p75) has the worst line error (20.8% vs 18.3% with no fix). Peak output (CH 1,190/day) exceeds peak plan days. | D-028. Not wired into the engine's chase/what-if. |
| `countSuspectedDuplicateBuilds` | **true** | Count production rows that repeat an earlier row exactly. | The stock ledger matches snapshots 99.7% with them and 93.8% without (D-002). | 44 rows, 2,460 units in November. |
| `assumeMissingPoRaisedToday` | **true** | Parts still needed but not on any PO are assumed ordered today, from the part's usual supplier, at its usual lead time. | Neutral and "best realistic" view: buyers do raise POs. The chase list shows what is lost if they don't. | 354 order/part gaps (D-013). Setting `false` moves December from 24.65% to 24.43% (final audit, D-079; Phase 2: 26.2% → 25.9%). |
| `chaseArrivalQuantile` | **0.1** | "Chase supplier" means the supplier ships now. The PO reaches GRN on max(promised, today + this quantile of the supplier's order-to-GRN times, shrunk toward its lane), then goes through QC. **Replaces `chasedArrivalDays` = 2** (D-029 supersedes part of D-019). | No dispatch dates exist in the data. The fastest 10% of a supplier's past orders is the best evidence of how fast it can deliver when goods are ready. It is learned per date, so it works for any as-of. | 15 Dec: domestic lane 4 days, import lane 7 days (raw p10 of order-to-GRN: 3 and 6; Kaplan-Meier with open POs pushes it up 1 day). |
| `chasePlanSteps` | **10** | Steps in the greedy action plan. | The brief asks for a top 10. On 15 Dec the 10th step adds 28 units (0.1 pp). | D-030. |
| `maxChaseCandidates` | **60** | The most candidate actions re-simulated per step of the plan (and for the single-action list). | Each re-run (one order, 500 runs) costs about 20–40 ms. Candidates are pre-ranked by units lost × share of runs the part was to blame, so a cut drops only weak ones. | On 15 Dec the cap does not bite. The 10-step plan does 68 re-runs in 1.3–2.5 s, because only candidates touching an order changed by the last step are re-run. |

## Learned from the data (not knobs)

All of these come from data known **before** the as-of date only (`lib/engine/suppliers.ts`). Open items count as "still waiting" (censored), not ignored.

| What | How | December values (as of 15 Dec) |
| --- | --- | --- |
| **Supplier delay** = first GRN date − promised date | Kaplan-Meier per supplier, shrunk toward its lane. Open approved lines count as "at least this late". | e.g. Eastline Glass p50 23 days late, Sunrise Glass 16, Shakti Sheet Metal 8, Ganga Wires 7. |
| **Lead time** = first GRN − PO created | The same method. Used only for parts with no PO ("if raised today"). | Domestic p50 11–20 days, Import 16–26 days. |
| **Approval wait** per buyer = approved − created | Kaplan-Meier per buyer, shrunk toward all buyers. Unapproved POs are censored. | All 3 buyers: p50 1 day, p90 17–18 days. |
| **QC wait** = checked − GRN | Kaplan-Meier over all receipts. | p50 2 days, p90 3 days. |
| **Rejected share** per delivery | The supplier's own history mixed with its lane, weight n / (n + 20). | 14% of receipts have rejections. |
| **Split delivery** | Share of delivered lines whose first delivery was short; first-delivery fraction; gap to the balance (censored if the balance is still open). | 26% of lines split; the first delivery is a median 60% of qty; balance gap p50 13 days, p90 47. |
| **Usual supplier / buyer of a part** | The most recent PO's supplier; the buyer with the most POs for that part. | Each part has exactly one supplier in the data. |
| **Build lag and on-time rate** (Phase 3) | From each past build: the day its parts passed QC (cumulative QC-passed vs cumulative use, per order) and the plan line it filled (FIFO). Lag from builds whose parts were late; rate from builds whose parts were in time. `lib/engine/execution.ts`. | Lag 1 day × 87, 2 × 55, 3 × 8; rate 93.1% (to 15 Dec). |
| **"Ships now" time per supplier** (Phase 3) | p10 of the supplier's order-to-GRN times (Kaplan-Meier, shrunk toward its lane). | Domestic lane 4 days, import lane 7 days. |

## Fixed rules (no parameter)

- **As-of:** start of the day. An event dated D is known on D + 1. Inventory snapshots dated D are known on D. Built on the inventory reconciliation (D-001).
- **A PO line is closed** after two deliveries, even if a few units are short. No line in the data was ever delivered in three parts.
- **Allocation order:** stock reserved for the order → free stock → the order's own POs as they pass QC. Every PO in the data is tagged to an order, so there is no untagged supply pool.
- **Buildable** = min over the product's BOM parts of floor(usable qty / qty per unit).

## Ideas tried and dropped

| Idea | Why dropped |
| --- | --- |
| **Daily capacity per product family** (Phase 3, candidate b). | No capacity quantile fits October without making per-line accuracy worse: p50 → 27.7% vs 35.5%; p75 → total close, but line error 20.8% vs 18.3% with no fix; p90 → +3.0 pp. Daily output varies with parts, not a ceiling (D-028). |
| **A flat execution factor scaling every line** (Phase 3, candidate c as asked). | Fits the October total at 0.87 (+0.1 pp) but makes per-line error worse (19.1% vs 18.3%) and puts 32% of lines outside their own range: real lines slip whole (D-027). |
| **A fixed 3-day build lag** (fits October best: 0.0 pp, best line error). | The data says the reaction time is 1 day (all 22 October builds). Using 3 would be fitting a number to the training month, not learning (D-026). |
| **"Chase supplier" = arrives in 2 days for anyone** (Phase 2). | Not true for imports; replaced by each supplier's own fast delivery time (D-029). |
| **Single-action chase gains as the list** (Phase 2). | They overlap and do not add. Replaced by a greedy plan whose gains add up exactly (D-030); single gains are still shown per step. |
| **One arrival date per PO ("same truck").** | Only 16 of 397 multi-line POs had every line's first delivery on one day; only 74 of 499 even share a promise date. Delay correlation inside a PO is 0.19. Replaced by a copula with the learned correlation (D-009). |
| **Delay distribution from delivered POs only.** | Biased early: POs created in December show a median delay of 3 days only because the late ones have not arrived yet (older months: 9–13). Replaced by Kaplan-Meier with open POs as censored (D-006). |
| **Removing the 44 repeated build rows** (Phase 1). | The stock ledger shows their parts were used (99.7% vs 93.8% match). Reversed: kept and marked (D-002). |
| **Taking the inventory snapshot as the stock.** | Snapshots miss 789 order/part rows that the ledger says hold stock (e.g. SO-101 RM-BKP-60, 1,200). Replaced by ledger + snapshot surplus (D-003). |
| **One shared free-stock pool across orders.** | Free stock is 10 consumables with 20,000–60,000 units each; it limited 0 line-runs on 15 Dec and 21 of ~104,000 on 1 Nov. Sharing it would make orders depend on each other and make every chase re-run the whole factory. Each order gets the full free stock (D-014). |
| **Adding the full sampled approval wait to the promise date.** | Promises are given when the PO is raised and already assume a normal approval. Only the wait **beyond** the buyer's median pushes the promise (D-011). |
| **Lane-only supplier delays** (no per-supplier data). | Throws away real differences: Eastline Glass p50 23 days late vs Riddhi Siddhi Cartons 8, both with 70+ deliveries. |
