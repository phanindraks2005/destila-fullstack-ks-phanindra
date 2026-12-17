# 01 · Engine parameters

Every number the score engine uses: what it is, why it exists, how it is set, and which data it comes from.
Defaults live in [`lib/engine/params.ts`](../lib/engine/params.ts). Nothing has been tuned yet; tuning is Phase 3.
Numbers below are as of **15 Dec 2026** unless a date is given. Decisions behind them: [DECISIONS.md](DECISIONS.md).

## The score

**Plan Readiness Score** = expected units of the month's **final** plan built on or before their planned build date ÷ planned units.

- **Value score:** the same, with each unit weighted by its order's `unit_price`. Units of order lines with no price (SO-128 / CH-60-BB, 800 units) count in the unit score and show as "value unknown".
- **Range:** P10 to P90 over the simulation runs.
- **Also reported:** expected units built **by month end** (on time or late), which is what the November back-test compares with.

## Knobs (set in `EngineParams`)

| Parameter | Default | What it does | Why this value | Data behind it |
| --- | --- | --- | --- | --- |
| `runs` | **500** | Monte Carlo runs per score. | Running seeds 20261215, 1 and 2 gives 26.20%, 26.26% and 26.20%, so sampling noise is about 0.1 pp. That is ten times smaller than the P10–P90 width (3.8 pp). 1,000 runs doubles the time for no visible change. | Timing: 100 runs 0.24 s, 500 runs 0.9 s, 1,000 runs 2.2 s. |
| `seed` | **20261215** | Base of every random stream. | Same data + same seed = the same answer to the last digit (tested). | n/a |
| `shrinkK` | **20** | How far a supplier's own history is trusted vs its lane (Domestic / Import). Weight on its own data = n / (n + 20). | A supplier with 10 deliveries is ⅓ itself; one with 160 is 89% itself. 7 of 32 suppliers have no delivered history at all and use the lane. | 2 to 185 deliveries per supplier. Sensitivity: k = 5 → 26.05%, k = 80 → 26.59%. |
| `tailMeanDays` | **14** | Mean of the exponential tail used when a PO is already later than anything in that supplier's history. | Without a tail, a PO later than the worst case ever seen would have nowhere to go. 14 days is about the gap between the lane p50 and p90. | Domestic delay p50 8 / p90 32 days; Import p50 15 / p90 42 (delivered lines only). |
| `samePoCorrelation` | **"learned"** | Correlation between the delays of two lines on the same PO (Gaussian copula). | The data does not support "one truck per PO" (see D-009). Learned value: **0.20** on 15 Dec, **0.26** on 1 Nov. | 16 of 397 multi-line POs had all first deliveries on one day. Sensitivity: ρ = 0 → 26.23%, ρ = 0.5 → 26.22%. |
| `executionFactor` | **1.0** | Share of part-feasible units that really get built (labour, line capacity, scheduling). Applied to simulated units only, never to builds already done. | A calibration hook for Phase 3; not tuned yet, by instruction. | The November back-test (see report) is what Phase 3 will tune it on. |
| `countSuspectedDuplicateBuilds` | **true** | Count production rows that repeat an earlier row exactly. | The stock ledger matches snapshots 99.7% with them and 93.8% without (D-002). | 44 rows, 2,460 units in November. |
| `assumeMissingPoRaisedToday` | **true** | Parts still needed but not on any PO are assumed ordered today, from the part's usual supplier, at its usual lead time. | Neutral and "best realistic" view: buyers do raise POs. The chase list shows what is lost if they don't. | 354 order/part gaps (D-013). Setting `false` moves December from 26.2% to 25.9%. |
| `chasedArrivalDays` | **2** | In the chase list, "chase supplier" means the PO now arrives `max(promised, today + 2 days)`, then goes through QC. | A phone call cannot beat the promise date or transport; 2 days is a firm, short "send what you have" commitment. **This is an upper bound** on what chasing achieves. | No data on chase outcomes exists. Phase 3 should discount it. |
| `maxChaseCandidates` | **60** | The most candidate actions re-simulated for the chase list. | Each re-run (one order, 500 runs) costs about 20–40 ms, so 60 keeps the list near 2 s. Candidates are pre-ranked by units lost × share of runs the part was to blame, so a cut drops only weak ones. | On 15 Dec the cap does not bite: raising it to 10,000 gives the same 39 actions in the same 1.3 s. |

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

## Fixed rules (no parameter)

- **As-of:** start of the day. An event dated D is known on D + 1. Inventory snapshots dated D are known on D. Built on the inventory reconciliation (D-001).
- **A PO line is closed** after two deliveries, even if a few units are short. No line in the data was ever delivered in three parts.
- **Allocation order:** stock reserved for the order → free stock → the order's own POs as they pass QC. Every PO in the data is tagged to an order, so there is no untagged supply pool.
- **Buildable** = min over the product's BOM parts of floor(usable qty / qty per unit).

## Ideas tried and dropped

| Idea | Why dropped |
| --- | --- |
| **One arrival date per PO ("same truck").** | Only 16 of 397 multi-line POs had every line's first delivery on one day; only 74 of 499 even share a promise date. Delay correlation inside a PO is 0.19. Replaced by a copula with the learned correlation (D-009). |
| **Delay distribution from delivered POs only.** | Biased early: POs created in December show a median delay of 3 days only because the late ones have not arrived yet (older months: 9–13). Replaced by Kaplan-Meier with open POs as censored (D-006). |
| **Removing the 44 repeated build rows** (Phase 1). | The stock ledger shows their parts were used (99.7% vs 93.8% match). Reversed: kept and marked (D-002). |
| **Taking the inventory snapshot as the stock.** | Snapshots miss 789 order/part rows that the ledger says hold stock (e.g. SO-101 RM-BKP-60, 1,200). Replaced by ledger + snapshot surplus (D-003). |
| **One shared free-stock pool across orders.** | Free stock is 10 consumables with 20,000–60,000 units each; it limited 0 line-runs on 15 Dec and 21 of ~104,000 on 1 Nov. Sharing it would make orders depend on each other and make every chase re-run the whole factory. Each order gets the full free stock (D-014). |
| **Adding the full sampled approval wait to the promise date.** | Promises are given when the PO is raised and already assume a normal approval. Only the wait **beyond** the buyer's median pushes the promise (D-011). |
| **Lane-only supplier delays** (no per-supplier data). | Throws away real differences: Eastline Glass p50 23 days late vs Riddhi Siddhi Cartons 8, both with 70+ deliveries. |
