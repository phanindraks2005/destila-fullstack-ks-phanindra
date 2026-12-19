# Decisions

One entry per non-obvious choice. Each gives the decision, why (with numbers from the data), the alternatives considered, and the impact.
Ids are permanent. A reversed decision gets a new entry that points back to the old one.

---

## D-001 · "As of a date" means the start of that day

- **Decision:** On date D the engine knows every event dated **before** D (PO created, approved, GRN, QC check, build). It also knows the inventory snapshot dated D or earlier. Current-state columns (`po.status`, `received_qty`, …) are never read.
- **Why:** Snapshots dated D reconcile with QC checks dated < D and builds dated < D (D-003), so a snapshot shows the state at the start of its day. Treating "≤ D" as known would leak same-day receipts and builds into a score meant for the morning of D.
- **Alternatives:** End of day (≤ D) for everything: leaks one day of the future and breaks the stock reconciliation. Using the current-state columns: leaks the whole future.
- **Impact:** A build on 15 Dec does not count in a score as of 15 Dec. A test checks that adding future rows (POs, approvals, receipts, QC, builds, snapshots) leaves the score unchanged to the last digit.

## D-002 · Repeated production rows are real builds (reverses Phase 1)

- **Decision:** The 44 production rows identical to an earlier row are kept, marked `suspected_duplicate = true`, and **counted** by default (`countSuspectedDuplicateBuilds = true`).
- **Why:** A real build uses up parts. The reserved-stock ledger (QC-passed receipts − parts used by builds) matches the inventory snapshots on **14,343 of 14,392 rows (99.7%)** when the repeats count, and on **13,501 (93.8%)** when they are removed. The parts were consumed.
- **Alternatives:** Drop them (Phase 1): contradicted by stock. Flag them without a switch: hides a judgement call that changes November by 2,460 units.
- **Impact:** November built is **14,670** (67.3% of 21,800), not 12,210 (56.0%). The CLI prints both. Migration `0001` adds the column; the rule is `suspected_duplicate_build` (warning).

## D-003 · Stock = rolled-forward ledger + snapshot surplus

- **Decision:**
  - **Reserved stock** for (order, part) on day D = max(0, ledger(D) + surplus).
    - ledger(D) = QC-passed qty of that order's receipts checked before D − Σ built × qty-per-unit of its builds before D.
    - surplus = max(0, snapshot qty − ledger on the snapshot's date), taken from the latest snapshot on or before D.
  - **Free stock** (rows with no order) is taken from the latest snapshot as is.
- **Why:**
  - The ledger explains 99.7% of snapshot rows exactly.
  - Snapshots **miss 789** (date, part, order) rows where the ledger holds stock for an active order (e.g. SO-101 RM-BKP-60, 1,200). On 15 Dec, 88 such rows are rebuilt.
  - All 49 mismatches are snapshot **above** the ledger: opening stock with no receipt, e.g. SO-127 RM-PCB-BLDC 200. The surplus term keeps it (8 rows on 15 Dec).
  - Free stock (10 consumables, 20,000–60,000 units) has no receipts to roll forward.
- **Alternatives:** Snapshot only: loses 789 rows of real stock and is stale between snapshot dates. Ledger only: loses opening stock.
- **Impact:** Stock can be computed for any as-of date, not just snapshot dates. The score notes say how many rows were rebuilt.

## D-004 · Fairness: always score the month's final plan

- **Decision:** For each month the operative plan is its **final** version. With no final version (January), it is the latest draft. Later drafts never change a month that has a final plan. Plan changes are reported separately, not scored.
- **Why:** The brief's rule: moving a hard build out of the month must not raise this month's score. December has `2026-12 final` (25,250 units); November `2026-11 final` (21,800).
- **Alternatives:** The latest version, final or draft: rewards re-planning. A union of all versions: double counts.
- **Impact:** A test moves a blocked line to January in a later draft; December stays at 100 planned units and the same score.

## D-005 · Real builds fill plan lines first-in-first-out; "on time" is per line

- **Decision:** Each real build (before the as-of date) fills the earliest unfilled plan line of the same order and product, across all operative months. It counts **on time** if built on or before that line's date. A past-due line scores only what was built on time; it can no longer gain. Its remaining units still use up parts (D-015).
- **Why:** Builds have no plan-line id. 102 of 281 builds happened on days with no plan line for that product, so an exact-date match would throw them away. FIFO is the natural "work through the backlog" order.
- **Alternatives:** Match by exact date: loses a third of the builds. Match by month only: cannot tell on time from late.
- **Impact:** November measured after the fact: **7,510** units on time against plan lines (34.4%) and 11,520 built within the month (52.8%). The rest of November's 14,670 builds filled October backlog or lines outside the final plan.

## D-006 · Supplier delays learned with survival analysis (open POs count)

- **Decision:**
  - Delay = first GRN − promised date, learned per supplier with **Kaplan-Meier**.
  - An open approved line counts as "at least (as-of − 1 − promised) days late", a censored observation.
  - The same method is used for lead time, approval wait, QC wait and the split-delivery gap.
- **Why:** Using delivered lines only is biased early. Among delivered lines, POs created in December show a median delay of **3 days** against **9–13** for older months, only because the late December ones have not arrived yet.
- **Alternatives:** Delivered-only medians (biased); a parametric fit such as log-normal (the data is lumpy, with long tails up to 90 days).
- **Impact:** Delays are later and more honest. Sunrise Glass: p50 16, p90 91 days late. Eastline Glass: p50 23, p90 76.

## D-007 · Each supplier is shrunk toward its lane, k = 20

> **Status (final audit, D-081):** The sensitivity numbers here are Phase 2's (before calibration). Re-measured on the current engine in D-079: k = 5 → 24.54%, k = 20 → 24.65%, k = 80 → 24.93%. The decision stands.

- **Decision:** The delay, lead time and rejected share used for a supplier are a mix: its own history with weight n / (n + 20), and its lane's (Domestic / Import) history for the rest. Approval waits shrink each buyer toward all buyers the same way.
- **Why:** History ranges from 0 deliveries (7 suppliers, e.g. Om Sai Packaging) to 185 (Riddhi Siddhi Cartons). A supplier with 10 deliveries should not get its own extreme tail. One with 160 has earned its own.
- **Alternatives:** Own history only (wild for small n, empty for 7 suppliers); lane only (throws away the Eastline 23 vs Ganga Wires 7 difference).
- **Impact:** k = 5 → 26.05%, k = 20 → 26.20%, k = 80 → 26.59% for December. Low sensitivity, kept as a documented knob.

## D-008 · A late PO is sampled from the late part of its supplier's history

- **Decision:** For a PO already X days past its promise, the delay is drawn from that supplier's distribution **conditioned on delay ≥ X**. If X is beyond anything ever seen, an exponential tail (mean 14 days) is used. The same conditioning applies to approval waits, QC waits and split-delivery balances.
- **Why:** A PO 40 days late is not a fresh coin flip. Checked against history: for POs already 30+ days late on 1 Nov, the model expected 43.7 of 60 to arrive within 30 days; **34 did**. On 15 Oct it expected 35.6 of 56 and 37 did. For POs 0–15 days late on 1 Nov it expected 88.3 of 116 and 87 did.
- **Alternatives:** Ignore age (every open PO arrives "about on time"): far too optimistic for the 50–70-day-late glass and PCB POs that drive December.
- **Impact:** The PO age is what makes the long-overdue glass, bracket and PCB POs the top of the chase list.

## D-009 · Lines on one PO are correlated (ρ learned), not "one truck"

> **Status (final audit, D-081):** Sensitivity re-measured in D-079: ρ = 0 → 24.70%, ρ = 0.5 → 24.68%. The decision stands.

- **Decision:** Each PO draws one shared random shock. Each line mixes it with its own shock using a **Gaussian copula**, with correlation ρ learned from history: the delays of the first two delivered lines of each multi-line PO. ρ = **0.20** on 15 Dec, **0.26** on 1 Nov, capped at 0.9.
- **Why (push-back on the brief):** The brief suggested one arrival date per PO. The data says otherwise: only **16 of 397** multi-line POs had all first deliveries on the same day, and only **74 of 499** share one promise date. The measured delay correlation inside a PO is 0.19.
- **Alternatives:** One date per PO (contradicted by the data); fully independent lines (ignores the 0.2 that is there).
- **Impact:** Small on the total (ρ = 0 → 26.23%, ρ = 0.5 → 26.22%). It matters for single products whose parts sit on one PO, and a test checks that.

## D-010 · Split deliveries: a share now, the balance later

- **Decision:** With the learned probability (26% of delivered lines), a line's first delivery is a sampled share of the ordered qty (median 60%) and the balance follows after a sampled gap (p50 13 days, p90 47). A line already partly received waits only for its balance, with the gap conditioned on how long it has waited (D-008).
- **Why:** 82 lines were partly received on the data's "today", and 41 inbox items read "Balance quantity pending". Treating each line as one delivery would overstate early supply.
- **Alternatives:** Ignore splits (optimistic); deterministic 60/40 (hides the spread).
- **Impact:** Lowers early-month supply where parts are tight. Shows in reasons as "378 of 630 received on 16 Oct, the other 252 still to come".

## D-011 · Unapproved POs: wait for approval, then only extra waiting pushes the promise

- **Decision:** For an unapproved PO, the approval wait is sampled from its buyer's history, conditioned on the time already waited. The supplier's promise moves by the wait **beyond that buyer's median** (1 day).
- **Why:** Promise dates are set when the PO is raised and already assume a normal approval. Approval waits are short (p50 1 day) with a long tail (p90 17–18 days). Delay correlates with approval wait (0.30), so a long wait does push delivery. On 15 Dec, 82 open lines are unapproved, some for 70+ days.
- **Alternatives:** Add the full approval wait (double counts the normal 1 day); ignore approval (misses the 70-day-old PO-4785).
- **Impact:** "Approve PO" actions show real gains: PO-5247 +72 units, PO-4785 +33 units.

## D-012 · Quality check takes time and rejects a share

- **Decision:** Every delivery becomes usable after a sampled QC wait (p50 2 days, p90 3), minus a sampled rejected share (supplier mixed with lane, D-007). A receipt already waiting for QC waits only for the rest, conditioned on its age. Rejected qty is not re-supplied unless a PO for it exists.
- **Why:** The brief says a receipt is usable only after QC pass. 14% of receipts have rejections. There are 24 receipts waiting for QC on 15 Dec.
- **Alternatives:** Instant QC (optimistic by 2 days at month end); a flat average reject rate (hides the spread).
- **Impact:** Parts arriving in the last two days of a month rarely help that month.

## D-013 · Parts nobody has ordered: assume a PO is raised today, and say which kind of gap it is

> **Status (final audit, D-081):** "+0.3 pp" re-measured in D-079: assuming nothing is raised moves December from 24.65% to 24.43% (−0.2 pp). The decision stands.

- **Decision:**
  - For each (order, part), the gap is: remaining need of plan lines up to month end − open PO qty − qty waiting for QC − reserved stock − free stock.
  - By default (`assumeMissingPoRaisedToday`), a PO for the gap is assumed raised today with the part's usual supplier, arriving after a sampled lead time, then QC.
  - The chase list's "raise PO" gain is what is **lost if it is not raised**.
  - Explanations separate the two kinds of gap: "no PO raised yet" vs "still not on any PO (earlier POs were short or parts were rejected)".
- **Why:** On 15 Dec there are **354** such gaps. Only **15** are parts never ordered (12,100 units, 12 of them on SO-128). The other **339** had a PO but are short (28,340 units). 161 of those are fully explained by rejections; many others were ordered at exactly 80% of the need (960 of 1,200, 1,600 of 2,000). The company's own inbox agrees: 181 "Received, short" items and 77 "PO not raised".
- **Alternatives:** Assume nothing arrives: 25.9% instead of 26.2%. It is pessimistic and would turn every gap into a "raise PO" action worth thousands of units, which buyers would act on anyway.
- **Impact:** +0.3 pp on December. 11 "order the missing qty" actions in the chase list; most gaps cannot be filled in time this month (lead time 11–26 days).

## D-014 · Orders are simulated independently; free stock is copied per order

- **Decision:**
  - Each sales order is simulated on its own.
  - Allocation inside an order: stock reserved for the order → free stock → the order's own POs as they pass QC.
  - Free stock is given in full to every order rather than shared.
- **Why:** Every PO in the data is tagged to an order, so orders never share supply except the free pool. That pool is 10 consumables with 20,000–60,000 units each. It limited a line in 0 line-runs on 15 Dec and in 21 of about 104,000 on 1 Nov. Independence lets the chase list and what-if re-run only the one order an action touches.
- **Alternatives:** One factory-wide allocation (orders compete for nothing real, and every chase becomes a full re-run, about 1 s × 40 candidates).
- **Impact:** Chase list in about 1.3–3 s instead of over 40 s. If free stock ever became scarce, this would overstate supply. The engine would need a shared pool for those parts.

## D-015 · Backlog uses parts first; two passes (on time, by month end)

- **Decision:** Lines are served in build-date order, including the order's past-due and prior-month lines, which consume parts but cannot score on time. Two allocation passes per run:
  - **Pass 1:** parts usable by each line's date (or today, for past-due lines). This gives the **score**.
  - **Pass 2:** parts usable by month end. This gives "expected by month end", the measure for the back-test.
- **Why:** The factory works the backlog first: FIFO matching shows November builds filling October lines. Ignoring backlog would hand its parts to later lines and overstate the score.
- **Alternatives:** Ignore backlog (optimistic); only score lines in the month (the same, hidden).
- **Impact:** December: 10,650 units were planned before 15 Dec. 2,660 were built on time, 630 late, and **7,360 are still unbuilt**. Another **13,370 units** of October and November lines are still open, and they come first in the queue for parts.

## D-016 · 500 runs, fixed seed, common random numbers

> **Status (final audit, D-081):** Seed noise re-measured in D-079: 24.65 / 24.74 / 24.73%, against a 3.5 pp range. The decision stands.

- **Decision:**
  - N = 500 runs; seed 20261215.
  - Every random draw comes from its own stream, keyed by (seed, run, item) where an item is a PO line, PO, receipt or order/part.
  - A what-if or chase re-run therefore sees the **same** random future except where the change applies.
- **Why:**
  - Noise is about 0.1 pp at 500 runs (seeds give 26.20 / 26.26 / 26.20%), against a 3.8 pp P10–P90 range.
  - Common random numbers make a +5-unit gain real, not noise. A test checks that the chase gain for "approve PO-9" equals the what-if delta to 9 decimals.
- **Alternatives:** A shared sequential RNG (any change reshuffles every draw, so deltas become noise); 1,000+ runs (2× slower, no visible change).
- **Impact:** Deterministic answers and clean deltas. Score in about 1 s, chase list in about 1.3–3 s.

## D-017 · Cancelled orders out, unknown values counted in units

- **Decision:** Plan lines of cancelled orders are left out of the score and listed separately (December: 3 lines, 300 units, ₹0.18 cr). Order lines with no price (SO-128 / CH-60-BB, 800 units) count in units. Their value is "unknown": left out of the value score's numerator and denominator, and shown as a count.
- **Why:** The brief's rule. A cancelled order cannot be "ready". Guessing a price for CH-60-BB would invent ₹ figures.
- **Alternatives:** Use the product's average price for the unknown value (invented money); keep cancelled lines at zero (drags the score down for work nobody wants).
- **Impact:** December planned = 24,950 units scored + 300 cancelled = 25,250 in the final plan.

## D-018 · Totals are sums; ranges come from summed runs

- **Decision:** Every parent's expected units, expected value, planned units and built units are the **sum of its children** (month = Σ days = Σ orders = Σ products = Σ plan lines). P10 / P90 are computed from the per-run totals of the lines below. Percentiles do not add, so a parent's P10 is not the sum of children's P10s.
- **Why:** The brief: totals must add up exactly. A test checks every level of the tree and the order, product and customer views.
- **Alternatives:** Re-derive each node from its own simulation (rounding drift); add up percentiles (wrong).
- **Impact:** The same number appears on every screen.

## D-019 · The chase list ranks by marginal gain from a re-run

> **Status (final audit, D-081):** Partly superseded: "chase supplier" = ships now at its own fast lead (D-029, not 2 days); the default output is the greedy plan (D-030). The single-gain re-run method still stands.

- **Decision:**
  - Candidates come from the base run: for each upcoming line that loses units, the parts that limited it in ≥ 5% of runs, and the action fitting each part's state.
  - Candidates are pre-ranked by units lost × share of runs blamed; the top 60 are re-simulated with the fix.
  - **Gain** = extra expected units on time this month (and ₹), measured one action at a time.
  - The fixes:
    - **approve PO:** approved today;
    - **chase supplier:** every open line of the PO arrives on max(promised, today + 2), then QC;
    - **clear QC:** usable today;
    - **approve BOM:** product unblocked;
    - **raise PO:** see D-013.
- **Why:** The brief asks for marginal gain, not "worst first". A PO can be very late yet not matter (another part binds), and the re-run catches that.
- **Alternatives:** Rank by days late or value at risk (the inbox's view): it counts parts that would not unblock anything.
- **Impact:** Gains are **not additive**: two actions on the same order can each claim the same units. "Chase supplier" is an upper bound (a phone call cannot guarantee two days). Both caveats are in the report.

## D-020 · Who owns each action

- **Decision:** Owners come from `people.csv`:
  - **approve PO** → the Purchase head;
  - **chase supplier** → the PO's own buyer;
  - **raise / order missing qty** → the buyer who most often buys that part;
  - **clear QC** → the IQC inspector;
  - **approve BOM** → the NPD head.
- **Why:** These match the roles in `people.csv` and the inbox's own owners: "PO awaiting approval" → Manish Gupta (Purchase head), "In quality check" → Anjali Verma (IQC inspector), "BOM not approved" → Tarun Joshi (NPD head).
- **Alternatives:** For raise PO, the inbox names the Purchase head. The brief says "the usual buyer", and the buyer is who actually places the order, so we follow the brief.
- **Impact:** Every action in the December top 10 has a named owner. A test checks there is no "Unassigned".

## D-021 · Caching and dynamic routes

- **Decision:**
  - The engine's input is loaded once per server process; it changes only on re-seed.
  - Prepared scores are cached per (as-of, month, parameters) in an LRU of 8. The chase list is memoised on its prepared score.
  - API routes call `await connection()`, so they always run at request time. `next build` never touches the database, and the build passes with `DATABASE_URL` unset.
  - PGlite is a server external package.
- **Why:**
  - A score takes about 1 s and a chase list about 1.3–3 s; a cached request takes about 0.1 s.
  - With `cacheComponents` on, the old `export const dynamic` is not allowed, and `connection()` is the documented replacement.
  - An LRU of 8 holds a few as-of dates and months without growing unbounded: each entry holds every run.
- **Alternatives:** `use cache` with a cache life (the data does not change by time, only by re-seed); no cache (1–3 s on every request).
- **Impact:** First request about 2.4 s, then about 0.1 s. A re-seed needs a server restart to clear the cache.

## D-022 · Execution factor hook, left at 1.0

> **Status (final audit, D-081):** Superseded by D-027 (a learned on-time rate replaces the fixed 1.0 factor).

- **Decision:** `executionFactor` multiplies simulated (not yet built) units. Default 1.0: parts are the only limit.
- **Why:** The brief: add the calibration hook, do not tune yet. The back-test gap (report) is the evidence Phase 3 will tune on.
- **Alternatives:** Tune now (forbidden in Phase 2); no hook (Phase 3 would have to change the maths).
- **Impact:** None yet.

## D-023 · A PO line is closed after its second delivery

- **Decision:** A line with two receipts is treated as closed even if a few units short.
- **Why:** No line in the data was ever delivered in three parts. Short second deliveries are "short supply", not "still coming".
- **Alternatives:** Keep waiting for the last units (would invent a third delivery the data never shows).
- **Impact:** The shortfall shows up as an "order the missing qty" gap (D-013) instead of a phantom delivery.

## D-024 · Two small dependencies added

- **Decision:** Added `zod` (request validation in API routes) and `server-only` (stops the cached database module from being imported into client code).
- **Why:** `zod` was already in the tree through other packages, and a hand-written validator for the what-if union would be longer and weaker. `server-only` is Next.js's own guard.
- **Alternatives:** Hand-written validation.
- **Impact:** Bad input returns 400 with the field that failed. A month with no plan returns 404.

---

# Phase 3: back-test and calibration

## D-025 · With no inventory snapshot yet, never-purchased parts count as bulk consumables

- **Decision:** If no inventory snapshot exists before the as-of date (only before 5 Oct), parts in approved BOMs that are **never** on a known PO count as available without limit. That is 10 parts: screws, labels, manuals, poly bags, tape, LED, duct, oil, knob and cord. Once a snapshot exists, it decides, as before (D-003).
- **Why:** As of 1 Oct the engine had zero free stock, because there is no snapshot. Every chimney then waited on screws nobody ever orders, and October scored **2.0%** against **35.5%** actually built. These parts are in every later snapshot in bulk and never on a PO, so the factory stocks them in bulk. Two never-bought parts (RM-GLS-90CV, RM-BUR-BR) are left out: only the pending-BOM products CH-90-BC and HB-4B-BR use them.
- **Alternatives:** Use the first snapshot (5 Oct) for 1 Oct: that leaks the future. Skip October: then there is no clean training month.
- **Impact:** October baseline 2.0% → 40.9%. No effect on any date from 5 Oct on. A fixture test covers both cases. The note under the score names the assumed parts.

## D-026 · A learned build lag between "parts usable" and the build (candidate a)

- **Decision:** A line is on time only if its last part is usable `lag` days before its date. The lag is sampled per line and run from past builds whose parts were late (the line was built as soon as it could be): days from "last part passed QC" to the build. It needs at least 10 such builds before the as-of date; otherwise the prior is 1 day.
- **Why:** Phase 2 assumed a same-day build when parts pass QC. That was 4.6–5.4 pp optimistic. The data: 150 late-parts builds to 15 Dec, lag 1 day × 87, 2 × 55, 3 × 8 (never 0). In October alone it was 1 day for all 22.
  - **A fixed 3-day lag fitted October best** (35.5% vs 35.5%, line error 16.8%). **Rejected:** that is choosing a number to fit the training month, while the data says 1 day.
- **Alternatives:** A fixed lag (a knob is kept, `buildLagDays: n`); no lag (Phase 2).
- **Impact:** −1.0 pp in October. With the rate (D-027): 1 Dec lag values {1, 2, 3}, 15 Dec as well.

## D-027 · A learned on-time rate, applied as a whole-line slip (supersedes D-022)

- **Decision:** `executionFactor` is now an **on-time rate learned** from past builds whose parts were usable at least `lag` days before the line's date: the share of their units built by the line's date. In each run a simulated line makes its date with that probability, or slips as a whole. A slipped line still counts by month end. It needs at least 10 builds; otherwise the prior is 0.94. Supersedes D-022 (a fixed 1.0 multiplier).
- **Why:** Even with parts in time, the factory misses dates: October 94.3% (64 builds), 1 Dec 94.6%, 15 Dec 93.1%. That is a real number a planner recognises ("1 line in 15 slips even with parts").
  - **Whole-line, not scaled:** real lines are mostly all-or-nothing on time (135 of 154 in October; 186 of 208 in November).
  - **A flat factor that scales every line** (candidate c as worded) fits the October total at 0.87 (+0.1 pp). But it worsens the line error (19.1% vs 18.3%) and puts 32% of lines outside their own P10–P90. **Rejected;** kept as `slipMode: "scale"` only to reproduce the table.
  - A factor of 0.87 has no meaning a planner can check. 0.94 is measured.
- **Alternatives:** A per-family rate: too few builds per family before November (about 20 each).
- **Impact:** With D-026, October +5.4 → +2.0 pp; November (test) +4.6 → +1.4 pp; 1–14 Dec (test) +3.5 → +0.7 pp. 15 Dec: 26.2% → 24.6%.

## D-028 · Daily capacity per product family: rejected (candidate b)

- **Decision:** No capacity limit in the engine. The back-test harness keeps it (`capacityQuantile`) to reproduce the comparison.
- **Why:** On October, with capacity learned from October itself (the most flattering case):
  - typical day (p50: IC 100, HB 150, CH 170 units) → 27.7% vs 35.5% (−7.8 pp);
  - p75 → −1.0 pp, but the worst line error of all (20.8%, vs 18.3% with no fix) and 86% coverage;
  - p90 → +3.0 pp; peak → no effect.
  - The factory's busiest days (CH 1,190, all products 1,490 units) are **above** its busiest plan days (1,100). Output is low on most days because parts are missing, not because the lines are full. A cap would count the parts shortage twice.
- **Alternatives:** A cap by plan order with carry-over to later days. Same problem: there is no sign of a binding ceiling.
- **Impact:** None in the engine; the numbers are in 03_BACKTEST.md.

## D-029 · "Chase supplier" = the supplier ships now, at its own fastest learned speed (supersedes D-019's 2 days)

- **Decision:** A chased PO reaches GRN on max(promised, today + **fast lead**), then goes through QC. Fast lead = the p10 of that supplier's order-to-GRN times: Kaplan-Meier with open POs, shrunk toward its lane (k = 20). It is learned from POs before the as-of date. The reason says "If {supplier} ships now, it can be at the gate by about {date}".
- **Why:** "Today + 2 days for any supplier" is impossible for imports. The data has no dispatch date, so the fastest real deliveries are the best evidence of "goods ready, sent at once". To 15 Dec:
  - **domestic lane:** raw p10 3 days, learned **4**;
  - **import lane:** raw p10 6 days, learned **7**.
  - Gate → GRN alone is 2 days at the median for both lanes, so 2 days was only the paperwork.
  - **Pushback:** imports are not as slow as the brief suggests. 10% of import orders reach GRN within 6 days of the order, so these suppliers likely ship from Indian stock.
- **Alternatives:** A fixed transit per lane (no per-supplier evidence); p5 (too few fast orders per supplier to be stable); quoted lead (median 3 days for both lanes, i.e. not a real promise).
- **Impact:** Phase 2's #2 action (Eastline Glass PO-4858, import, +616 units) is gone: 7 days cannot meet its 17 Dec need. Patel PO-4804 drops from +566 to +244 units, because 4 days barely meets 18 Dec. "Act by" dates move earlier (most are today), because the supplier needs its own lead time, not 2 days.

## D-030 · The action plan is greedy and additive (supersedes D-019's single-action default)

- **Decision:** The default chase output is a **plan**.
  - Pick the best action, apply it, re-simulate, then pick the next best given that one is done, ten times.
  - Each step reports its gain given the steps above it, its gain alone, and the cumulative score.
  - Cumulative = today's expected units + the gains above, exactly.
  - The single-action list is still available (`mode=single`, `--single`).
  - **"Raise PO" actions are not plan steps.** The score already assumes those POs are raised today (D-013), so their "gain" is what is lost if nobody raises them. They are listed apart as "already assumed in the score".
- **Why:** Single gains overlap: two parts of the same order each claim the same units. The brief wants "do actions 1–5 and December goes from X to Y".
  - **Speed:** common random numbers make every difference exact, not noise. Only orders changed by the last step are re-run; other candidates' results are cached. 68 re-runs in 1.3–2.5 s on 15 Dec, vs 1.5 s for the single list.
  - The plan stops early when no action gains half a unit.
- **Alternatives:** Exhaustive search over sets: 60^10 combinations. Single list with a warning: Phase 2's answer, not usable as a plan.
- **Impact:** 15 Dec: 24.6% → **31.9%** with 10 actions (+1,800 units). Step 5 (Shakti PO-4855) is worth 27 units alone but 143 after steps 1–4: it was the second-binding part.

## D-031 · Train on October, test on November and 1–14 December; nothing tuned on test months

- **Decision:**
  - October (as of 1 Oct) is the only month used to choose the method and the priors.
  - November (as of 1 Nov) and 1–14 Dec (as of 1 Dec, only lines dated before 15 Dec, the last day with outcomes) were run once with the chosen method and no further change.
  - Everything is learned from data before each as-of date, so the same code works for any date.
- **Why:** The brief: never tune on the test month. There are no builds before 5 Oct, so on 1 Oct nothing can be learned. The priors (lag 1, rate 0.94) are therefore October's own learned values, and October is in-sample by construction. November and December learn their own values from earlier builds (Nov 1: 86 builds, rate 94.3%; Dec 1: 256 builds, 94.6%).
- **Alternatives:** Cross-validate over all months: only two full months exist. Use November to choose: that leaves only half a month to test.
- **Impact:** The reported November and December errors (+1.4 pp, +0.7 pp) are honest out-of-sample numbers. The October error (+2.0 pp) is not.

## D-032 · The on-time rate does not touch the month-end measure

- **Decision:** The learned rate removes units from "on time" only. A slipped line is still built by month end if parts allow. The build lag applies to both measures.
- **Why:** Slips in the data are 1–2 days (of 175 builds with parts in time, 15 slipped: 11 by 1 day, 4 by 2 days). Removing them from the month too would double-count.
- **Alternatives:** Apply the factor to both (the Phase 2 hook did).
- **Impact:** November by month end: 52.0% predicted vs 52.8% actual.

---

# Phase 4: the screens

## D-033 · Visual direction: the shop-floor planning board, light theme, Barlow (ui-ux-pro-max's navy/Fira rejected)

> **Status (final audit, D-081):** Superseded: the app is dark by default with a light Presentation theme (D-055), and the type, colours and tokens are UI v3's (D-064, D-065, D-069). The projector reasoning lives on in the Presentation theme.

- **Decision:**
  - A light theme on cool paper `#F7F8F6`, with graphite text `#1F2933`.
  - Floor-tape yellow `#F5C518` is kept for "now" only.
  - Fonts: Barlow for text, Barlow Condensed for the one huge number per screen.
  - No card grid: bands separated by space and one hairline.
  - Written up in [UI_DIRECTION.md](UI_DIRECTION.md).
- **Why:**
  - The screens are read on a projector in the morning review, where dark themes and thin grey text wash out.
  - Graphite on paper is 13.9:1, and nothing important is under 14 px.
  - Barlow comes from road-sign lettering, which is made to be read from a distance.
  - The condensed cut fits "24.6%" at about 150 px without pushing the sentence off a 1280 px screen.
  - Factory language (tape, andon green/amber/red, the board's big number) is already trusted on the floor.
- **Alternatives:** `ui-ux-pro-max --design-system` suggested navy `#1E40AF` with Fira Sans and Fira Code. Rejected:
  - It is the generic dashboard default; the same query for any B2B dashboard returns it.
  - Fira Code makes data labels look like a developer tool.
  - A navy primary would be a second blue next to the "expected" blue in every chart.
  - The first draft's Inter plus navy was rejected for the same reason.
- **Impact:** Every screen uses three-layer tokens in `app/globals.css` (primitive `--p-*`, semantic, component `--seg-*`). There is no dark theme.

## D-034 · Chart choices and the validated palette

> **Status (final audit, D-081):** Partly superseded: colours by the v3 tokens (D-064, D-069); hatching removed (D-071); the day chart replaced by the calendar (D-066). Still current: the plan bar in the drill-down, the action plan's step line, the supplier histogram, the reliability chart, every chart's numbers also on the page as text.

- **Decision:**
  - **Plan bar:** one 100% stacked bar per month, day, order or line: built on time / expected on time / at risk / already lost.
  - **Day chart:** stacked bars per build day, with a "Done" band and the today line.
  - **Action plan:** a step line (`stepAfter`) per action.
  - **Supplier record:** a histogram of past deliveries by lateness bucket.
  - **Back-test:** a reliability scatter against the diagonal.
  - **Colours:** green `#1E7B4F`, blue `#2563A8`, amber `#B7791F` (marks only; amber text is `#8A5A0B`), red `#B42318`. At risk and lost are also hatched.
- **Why:**
  - A bar whose parts add up shows that totals add up. A gauge or donut hides the four parts.
  - Steps match how the plan works: each action moves the score once, it does not slope.
  - The `dataviz` validator failed the first palette. Blue `#2F5D8A` was under the chroma floor next to the green, and amber text was 2.94:1. The final four pass all six checks, colour-vision separation included.
  - Hatching keeps at risk and lost apart in print, under colour blindness and on a washed-out projector.
- **Alternatives:**
  - A gauge for the headline: rejected, it shows one number and no parts.
  - Line charts per day: rejected, days are separate builds, not a series.
  - Four KPI cards: rejected, the totals would be stated rather than shown.
- **Impact:** Every chart is a labelled `role="img"` with its numbers also on the page as text (D-042).

## D-035 · Words: one glossary, no statistics on screen

- **Decision:** One set of plain terms, kept in `lib/ui/copy.ts`:
  - "Built on time", "Expected on time", "At risk", "Already lost" (the four parts of the bar);
  - "likely between 23% and 27%" (the P10–P90 range);
  - "possible futures" (simulation runs);
  - "the part holding it back" (the binding part);
  - "promised" (the PO's promised date);
  - "chase", "approve", "raise a PO", "act by", "needed by".
- **Why:** The bar is a plant head who understands each screen in 10 seconds. `design:ux-copy` reviewed every label, button, empty state and error.
- **Alternatives:** Show the statistical terms with tooltips. Rejected: the tooltip is mouse-only, and the term still lands first.
- **Impact:** Errors follow one pattern: what happened, then what to do (`ERRORS` in `copy.ts`); a stack trace is never shown. The words "P10", "P90", "Monte Carlo", "survival" and "binding" do not appear in any rendered page.

## D-036 · What is hidden from the screen, and why

- **Decision:** These stay in the API, the CLI and the docs, not on screen:
  - the raw P10/P90 values: the screen rounds the range to whole percent;
  - run counts, seeds, Kaplan-Meier, shrinkage weights, the correlation rho;
  - plan-line ids: they live in the URL only;
  - the value-weighted score (25.1%): rupees appear as "₹17.1 crore of ₹22.8 crore not expected on time", not as a second percentage;
  - internal `data_issues` type codes: they map to plain names in `lib/ui/data-quality.ts`.
- **Why:**
  - Each hidden item is a second number the plant head would have to reconcile with the headline in 10 seconds.
  - Units are the headline because the score is defined as units of the final plan (D-004). Rupees answer "how much does it matter".
- **Alternatives:** A toggle for "analyst detail". Not built; the analyst has the CLI and the API.
- **Impact:** The one place that names the method is "How the score works": 500 possible futures, the back-test and the settings table, in plain words.

## D-037 · Drill-down state lives in the URL, changed with `history.pushState`

- **Decision:**
  - The drill level is in the query string: `?month&asOf&day&order&line&po`. Every link keeps `month` and `asOf`.
  - Levels change with `window.history.pushState`. Next 16 syncs `useSearchParams` from it without a server round trip.
  - The action plan's "What's mine" filter (`?owner=`) works the same way.
  - The what-if screen reads a prefill from the URL (`?kind&po&part&order&product&date`).
- **Why:**
  - The browser's Back closes one level, and a link to any level can be shared.
  - `router.push` would re-render the server components and re-read the score for every click.
- **Alternatives:**
  - `router.push`: a server round trip per level.
  - Intercepting/parallel routes for the panel: more files for the same behaviour.
  - Component state: no Back, no sharing.
- **Impact:** `e2e/drill.spec.ts` checks that a deep link opens the right level and that Back closes one level at a time, down to the bare overview.

## D-038 · Cache pre-warm in `instrumentation.ts`

> **Status (v1.2.2):** Fixed in D-082: the caches live on `globalThis`, so the pre-warm and the routes share them.

> **Status (final audit, D-081):** Still the design, but see D-078: in a production server the pre-warm fills a different copy of the cache than the routes read, so it does not yet do what it says. A fix is proposed, not applied.

- **Decision:** `register()` prepares December's score and action plan, then the three back-tests, when the server starts. It is skipped during `next build`, when `DATABASE_URL` is unset, and with `PREWARM=0`.
- **Why:** A cold first visit had to wait for the engine. Measured on this machine: score plus plan ready about 6.9 s after start, back-tests about 10.6 s. After the pre-warm, the first visitor gets cached results.
- **Alternatives:**
  - Warm on the first request: the first visitor, often the reviewer, waits.
  - A scheduled job: there is nothing to schedule in a local app.
- **Impact:** `next build` still needs no database. Pre-warm failures are logged, never thrown.

## D-039 · Exact rounding: every row and column adds up on screen

- **Decision:**
  - Displayed day values are apportioned with the largest-remainder method (`apportion()` in `lib/ui/format.ts`), so each column sums to the month and each row's parts sum to its plan.
  - Past days use what was really built. "On time" is always built plus expected.
  - The drill-down levels apportion their rows the same way.
- **Why:** Rounding each cell on its own leaves the month row a few units off its days. A plant head who adds them up loses trust, and the first draft needed a "may not add up" footnote.
- **Alternatives:** Round each cell and add a disclaimer. Rejected.
- **Impact:** `e2e/totals.spec.ts` checks, for December, November and the January draft:
  - every column of the day table sums to the month row;
  - every row splits exactly into its four parts;
  - the month row equals the plan bar's label and legend;
  - the headline shows the same totals.

## D-040 · No `AGENTS.md`, no dev badge

- **Decision:** `agentRules: false`, `experimental.agentUpgrade: false` and `devIndicators: false` in `next.config.ts`. The `AGENTS.md` the dev server had written was deleted.
- **Why:**
  - Next 16's dev server writes an `AGENTS.md` into the project, which is not this project's file to carry. Two settings write it: `agentRules` writes its "agent rules" block, and `agentUpgrade` (default `"security"`) writes an "upgrade reminders" block. With only the first off, the file came back.
  - The floating dev badge showed in the review screenshots.
- **Alternatives:** Ignore `AGENTS.md` in git. It would still be regenerated in the working tree.
- **Impact:** None on the app.

## D-041 · Engine additions for the screens; no number moved

- **Decision:**
  - New pure `poDetail()` (`lib/engine/po.ts`). It returns a PO's header, its lines, the receipts and QC results known before the as-of date, and an expected arrival for each open line. The arrival comes from the supplier's learned delay at the 10th, 50th and 90th percentile, clamped to the as-of date.
  - It also returns a plain summary sentence and the supplier's past-delivery histogram.
  - `ChaseAction` gains `actLate`, `partName`, `vendorName`, `poId` and `rmCode`.
  - New routes: `GET /api/po/[id]`, `GET /api/backtest`, `GET /api/data-issues[?type]`.
- **Why:** The PO level and the action plan needed these fields as data, not parsed back out of sentences. As-of discipline holds: nothing dated on or after the as-of date is read.
- **Alternatives:** Build PO detail in the UI from `planLineDetail()`. Rejected: it has no receipt history and no supplier record.
- **Impact:**
  - `npm run backtest` reprints all 66 table rows of 03_BACKTEST.md identically.
  - `npm run score` gives the same December (24.6% [23.1–26.6], 6,150 of 24,950, plan 27.4 → 31.9%).
  - All 72 unit tests pass.

## D-042 · Accessibility: the panel manages its own focus; charts are not tab stops

- **Decision:**
  - The drill-down moves focus to its title on open and on every level change. Escape returns focus to the opener.
  - Rows are real buttons.
  - What-if results are read out by a live region that is always on the page.
  - Busy buttons use `aria-disabled` instead of `disabled`.
  - Recharts' `accessibilityLayer` is off; every chart's numbers are on the page as text.
  - Chart animation is `"auto"`, so it follows the user's reduced-motion setting.
- **Why:** Found by `design:accessibility-review` ([ACCESSIBILITY.md](ACCESSIBILITY.md)):
  - Base UI only moves focus when its own trigger opens a dialog, and this panel opens from the URL (D-037). Keyboard users were left behind it.
  - Disabled buttons drop focus to the page.
  - Recharts 3 puts an unnamed `role="application"` in the tab order.
- **Alternatives:** A Base UI trigger per row. The panel would no longer open from a shared link.
- **Impact:**
  - WCAG 2.1 AA contrast passes for every text and mark pair.
  - `e2e/drill.spec.ts` checks focus in, a 14-press Tab trap, and Escape back to the opener.

## D-043 · End-to-end tests in TypeScript `@playwright/test`; real-data unit tests get 120 s

- **Decision:**
  - `e2e/*.spec.ts`, run with `npm run e2e` against the dev server (reused if running).
  - One worker; `PW_CHANNEL=chrome` uses the installed Chrome.
  - The golden real-data Vitest suite has a 120 s timeout.
- **Why:**
  - The `webapp-testing` skill's examples are Python. This repo is TypeScript with npm scripts, so the same method runs in `@playwright/test`: wait for the network to settle, inspect, act.
  - The engine is real, so one worker avoids two scores competing.
  - On a loaded machine, the committed Phase 3 tests timed out at Vitest's 5 s default, the same as the Phase 4 code. The values were right, only slow.
- **Alternatives:**
  - Python Playwright: a second toolchain for one folder.
  - Mocked API responses: they would not catch numbers that disagree between screens.
- **Impact:**
  - 19 end-to-end tests, including the five screenshots in `docs/screenshots/`.
  - Reviewers without Chrome run `npx playwright install chromium` once.

## D-044 · Every cause in "Why it's low" carries its answer; the plan reports what it did not pick

- **Decision:**
  - Each cause shows one of three answers (`lib/ui/why-answer.ts`): **a plan step** ("Best action: step 1 of the plan", linked to `/actions#step-1`), **assumed by the score** (a PO nobody has raised yet, D-013, linked to the Assumed section), or **no action, and why** ("Nothing can make these on time again: their day has passed…").
  - When the step is for other orders than the cause's worst one, a note names that order's own PO and why it is not in the plan, in dates: "For SO-170: Approving PO-4800 to Sunrise Glass Works … today cannot land it in time: it would be ready about 6 Jan, and it is first needed on 28 Dec, so it adds only about 1 unit on time."
  - To say that, the engine's output gained two fields, no new numbers: `ChaseAction.readyBy` (about when the part would be usable if done today: the same lead and quality-check lag the step already used) and `ChasePlan.alternatives` (the step-1 candidates the greedy plan did not pick, with their single gains, outside every sum).
  - The headline cards use the plan bar's words: "Built on time", "Still to build" with its split ("3,490 expected on time, 10,810 at risk"), "Already lost" ("Their day passed before they were built. 630 were built late.").
- **Why:** The review: "No cause without an answer." The old "lost" text ("not built") was wrong for 630 of the 7,990 units. Reading the answer from the plan, not a second ranking, keeps the overview and the action plan from disagreeing.
- **Alternatives:** A separate best action per cause (its single gain). It would name actions that are not in the plan and gains that do not add up.
- **Impact:** `npm run score` is unchanged to the unit (24.6%, steps 27.4 → 31.9%), so no back-test re-run. Tests: `tests/ui/why-answer.test.ts`, `tests/engine/chasePlan.test.ts` (alternatives, readyBy), `e2e/review-fixes.spec.ts`.

## D-045 · Action rows show both gains; long text is clamped with "Show more"; "Not ordered" says what the score assumes

- **Decision:**
  - Each plan step shows "+143 units on time after the steps above" and "Alone: +27", with one line under the heading: the gains are counted with the steps above already done, so they add up to the score at the top; a step can be worth more alone or less.
  - Text that can run long (action reasons, cause details, "Holding it back") is clamped to 2–3 lines with a "Show more" button that appears only when the text is really cut (`components/app/expandable.tsx`). The full text is always in the DOM.
  - A drill-down part with no PO says: "Not ordered. The score assumes it is ordered today from Eastline Glass Co.: it arrives and clears quality check about 12 Jan." (the usual supplier's median lead plus the quality-check lag, the same numbers the score uses).
- **Why:** The review: a later step worth more than an earlier one looked like a bug without both numbers; truncated text could not be read; "Not ordered" did not say the score already assumes an order.
- **Alternatives:** Showing only the single gain (the steps would not add up); tooltips for the full text (mouse only).
- **Impact:** The panel's Tab trap now wraps itself (`wrapTab` in `drill-panel.tsx`): Base UI's trap missed "Show more" buttons that appear after it opens, and Tab could leave the panel (D-042).

## D-046 · The inbox's count-once rule

- **Decision:** Every money total in the inbox counts each **product build** once (key `so_id|fg_code|build_date`) and each **order** once (key `so_id`). Problems (parts) are counted per row. An empty value is "value unknown", never 0, and a total that contains one says "+ N unknown". One pure function does it (`lib/inbox/model.ts`, `totals()`), and every number on the screen (big number, bars, tree rows, My work, Call first) goes through it.
- **Why:** The export repeats `value_at_risk` on every part row of a product and `so_value` on every row of an order. Adding rows says Rs 179.7 cr at risk and Rs 627.1 cr of orders; the truth is Rs 34.8 cr and Rs 49.3 cr (5.2× and 12.7× too high). See [02_DATA_NOTES.md §20](02_DATA_NOTES.md).
- **Alternatives:** De-duplicating the table in the loader (it would hide that the source repeats values, and lose the per-part rows); showing only part counts (the CEO question is money).
- **Impact:** Two `inbox_value_repeated` issues (865 in `data_issues`, was 863) and an `inbox_value_inconsistent` check (0 found). The naive sums are on screen, named as what not to add up. Tests on fixtures and real data, plus an e2e test that sums bars and tree levels.

## D-047 · Two modes on one screen: Overview (who and where) and My work (what to do now)

- **Decision:**
  - One page `/inbox`, one toggle (`mode=work` in the URL).
  - **Overview** has four clickable bar lists: customers by value, owners by value (with the note that they overlap), stages in process order, severity (a 100% strip plus bars). Every bar is a toggle button that filters everything else.
  - **My work** starts with "Whose work?", then the person's headline ("Rohan Mehta: 137 problems holding up products worth ₹24.4 crore. Call Neelkanth Foam first."), Call first, and a flat list most urgent first.
  - Both share the filters, the search and the chips; the tree (Customer → Order → Product → Part) is in Overview, where the question is "whose orders".
- **Why:** The CEO and a buyer ask different questions of the same rows. A buyer's day is a call list, not a tree.
- **Alternatives:** Two pages (filters would not carry over); the tree in My work too (one person's list is short enough to read flat).
- **Impact:** All state is in the URL (`customer`, `owner`, `stage`, `severity`, `vendor`, `cause` repeatable, `q`, `mode`), so any view can be shared. Header month and as-of controls are replaced on `/inbox` by "Company export, as of Tue 15 Dec": the export has one date.

## D-048 · Inbox charts: single-series bars, faceted counts, severity palette

> **Status (final audit, D-081):** Partly superseded: the severity colours come from the v3 tokens (D-064, D-069), hatching is gone (D-071), and the bars are the v3 overview (D-074). Faceted counts and colour + icon + word still stand.

- **Decision:**
  - Each list is one series, labelled directly, bars on one shared grid (so equal values have equal lengths), graphite; a selected bar turns blue **and** shows a tick.
  - Counts are **faceted**: each list applies every other filter but not its own, so you can add a second customer without the first one's bar disappearing. Every option stays listed, even at 0.
  - Severity: Critical red #B42318 + octagon, Warning amber #B7791F hatched + triangle, Watch blue #2563A8 + eye. Checked with the dataviz palette validator; a grey Watch failed against amber for colour-blind readers.
- **Why:** The brief: every number filters, counts follow the filters, colour is never the only signal, readable on a projector.
- **Alternatives:** A funnel shape for stages (the stages are not a funnel: parts skip stages and most sit at "Received, short"); donut for severity (harder to compare).
- **Impact:** `e2e/inbox.spec.ts` checks that each list's problems add up to the total shown and that the counts follow a filter.

## D-049 · Urgency order and Call first

- **Decision:**
  - **Most urgent first:** severity (Critical, Warning, Watch), then the earliest build date, then the longest time in stage, then the source line (stable).
  - **Call first:** the person's suppliers ranked by the value of the products they hold up, each product once (D-046), then the number of critical problems, then the first build that waits. Each call lists its POs, most urgent first, with the parts and orders on each. Problems with no supplier yet ("PO not raised", "BOM not approved") are not calls; they stay in the urgent list.
- **Why:** Severity is the company's own word for urgency, so it comes first; within it, the build that comes first is the one to save. A buyer calls a supplier once about all their POs, so calls are per supplier, and value says which call matters most.
- **Alternatives:** Ranking calls by problem count (a supplier with many cheap parts would come first); by our score's gain (the inbox also covers January's draft, which has no score gain).
- **Impact:** `tests/inbox/model.test.ts` (byUrgency, callFirst on fixtures).

## D-050 · Link from the inbox to our drill-down with a `part` parameter

- **Decision:** Each inbox product is matched to its plan line (order + product + build date; a final version beats a draft). All 99 match: 39 in "2026-12 final", 60 in "2027-01 draft v1". A product row links "See it in the December score" (or January draft); a part row links "This part in our score", which opens the drill-down at that plan line with `part=RM-…` in the URL. That part's row is scrolled into view and marked "The part from the problems inbox".
- **Why:** The brief asks to link inbox parts to the drill-down. A new URL key keeps D-037: drill state is in the URL and Back works.
- **Alternatives:** Linking to the plan line only (the reader would hunt for the part among ten).
- **Impact:** `part` joins `day`, `order`, `line`, `po` in `use-drill.tsx`. The screen says the inbox is the company's own export and may differ from our score, with a "How it differs" list ([02_DATA_NOTES.md §20](02_DATA_NOTES.md)).

## D-051 · Inbox URL state is mirrored locally; Playwright can target another server

- **Decision:**
  - The inbox keeps a local copy of its URL state, set at once on every click, then written with `history.pushState` (`replaceState` for typing in search). A `popstate` listener restores it on Back and Forward.
  - `E2E_BASE_URL` points the end-to-end tests at another server (no dev server is started then).
- **Why:**
  - Reading the state only from `useSearchParams` lagged one render behind a `pushState`, so a checkbox did not tick on the first click, and Back after "Clear all" did not restore the filters.
  - PGlite allows one process. The e2e run for this phase used `next start -p 3001` on a freshly seeded database, while a dev server kept the usual one.
- **Alternatives:** `router.push` (a server round trip per click for a screen that filters in memory).
- **Impact:** The e2e test "multi-select, shared link, Clear all, Back" covers it.

## D-052 · My work shows our own plan's top action next to "Call first"

- **Decision:** Under the My work headline, one line: "Our December score's top action for Rohan Mehta: Chase Sunrise Glass Works to ship PO-4827 now (toughened glass 75cm silver). It adds +682 units on time." with a link to that step of the action plan. When it names a different supplier from Call first, one sentence says why: "Call first ranks suppliers by the value of the products waiting on them; our score ranks actions by the units each one really gets built on time, and a product short of several parts gains nothing until the last one arrives." When both name the same supplier, it says so instead. When none of the plan's 10 steps is the person's, it says that.
- **Why:** The review: two different "call first" answers for the same person would confuse a reader. Both are right for their own question. Value waiting (Neelkanth Foam, ₹9.05 crore) is what the export can rank; units unlocked (PO-4827, +682) is what our score can rank, because it knows the other parts each build still needs. Showing both, and why, is more honest than hiding one.
- **Alternatives:** Re-rank Call first by our plan's gains (the inbox also covers January's draft, which has no score gain; and it would stop matching the export); drop Call first (it is what a buyer's phone list is).
- **Impact:** For the six owners: Kavya Nair (step 5) and Arjun Bhatia (step 3) get the same supplier from both lists; Rohan Mehta (step 1) and Manish Gupta (step 7) differ and see the sentence; Anjali Verma and Tarun Joshi have no step in the plan. Pure helper `lib/inbox/score-action.ts`, 4 unit tests, and the My work e2e test checks the line, the gain and that the link lands on the same step. If the plan cannot be worked out, the inbox still opens without the line.

## D-053 · Docker start-up: stop early without data, say "Ready" only when it is

> **Status (v1.2.2):** Its "Ready once `/api/score` answers" is superseded by D-082: Ready now waits for the score trend, the last thing the pre-warm warms.

> **Status (final audit, D-081):** Still current. D-078 adds: the Ready line waits for the December score only, so the action plan, back-tests and trend can still be cold on the first page (see D-038's note).

- **Decision:**
  - `docker/entrypoint.sh`: if `data/tables` is missing, print a boxed message (what is missing, how to fix it, press Ctrl+C) and exit 1 before touching the database.
  - Then migrate, seed with a two-line summary (`SEED_SUMMARY=short`), start Next, and print `Ready: open http://localhost:3000` only once `/api/score` for December answers (the pre-warm is done).
  - The app has a health check (`/api/data-issues`, 300 s start period). SIGTERM is passed to Next so `docker compose down` is quick.
  - The image strips CRLF from the start-up script (`sed`) before building: a Windows checkout without `.gitattributes` would otherwise break `sh`.
  - `APP_PORT` and `DB_PORT` change the published ports; the Ready line uses `APP_PORT`.
- **Why:** The reviewer's first minute. Before, the seed printed two 60-row tables and Next's own "Ready" came before the score was worked out; with no data it started anyway and every page failed. The CRLF case happened in this repo: a scripted edit wrote the script with CRLF, which only `.gitattributes` kept out of git.
- **Alternatives:** A multi-stage slim image (the start-up needs tsx and drizzle, so the saving is small and the risk is not); a separate seed container (one more thing to wait for).
- **Impact:** Cold first start, image build included: 161 s to the Ready line (8 GB, 12 CPUs); a fresh clone with cached layers: 45 s. All 34 e2e tests pass against the Docker app.

## D-054 · Final verification: a fresh clone, both run paths, and the code zip from git

> **Status (final audit, D-081):** The zip step is refined by D-080 (LF line endings, built from tag v1.2.1). The rest stands.

- **Decision:**
  - The fresh-clone test clones the repo into a temporary folder, adds only `data/`, and follows README.md alone: (a) `docker compose up --build`, (b) `npm install`, a two-line PGlite `.env`, `npm run db:setup`, `npm run dev`. The folder is deleted afterwards.
  - `08_code.zip` is made with `git archive` from the tagged final commit (`v1.0`), so it holds exactly what git holds: no `data/`, `.env`, `.pglite/`, `node_modules/` or build output.
- **Why:** That is what a reviewer does. A zip of the working folder could carry the data or a local database by accident; `git archive` cannot, and the whole history was checked to have no `data/` path, `.env` or CSV in any commit.
- **Alternatives:** Zipping the folder with an exclude list (one missed pattern publishes the data).
- **Impact:** The README gained the measured timings, a ready-to-copy `.env`, the port overrides for PowerShell and a note that npm's "allow-scripts" warning needs no action.

## D-055 · UI v2: dark by default, a one-click light "Presentation" theme

> **Status (final audit, D-081):** Partly superseded by D-064: the accent is lime ("good / do this"), not floor-tape yellow, and the colours are the v3 tokens. Dark by default, the Presentation theme, `pr-theme` storage and the no-flash script still stand.

- **Decision:** The app opens in a dark theme (canvas #0D131A, cards #151C25, raised #1B2430, hairlines #283341) with one signature accent, floor-tape yellow #F5C518, kept for "now": the logo, today, the step the headline names, focus. A **Presentation** button in the top bar switches to a light theme (the v1 palette) for projectors and calls. The choice is saved in `localStorage` (`pr-theme`, inside try/catch: blocked storage just means the choice lasts for the page) and applied by a tiny inline script before the first paint, so there is no dark flash on a projector. `<meta name="theme-color">` follows the theme.
- **Why:** The brief asks for a control-room look; a dark wall of panels is that. Projectors wash dark UIs out (grey on grey), so the light theme is one click away, not a setting. Dark is not a colour flip: each status colour has a mark step (#2EA86A, #4F93E6, #CF8E2A, #E8505A) and a text step (#4CC488 …) validated on the dark surfaces (dataviz validator: lightness band and normal-vision ΔE pass; deutan amber↔red 7.2 is a WARN, legal because at risk and lost are also hatched). Labels inside coloured marks are canvas-dark, because white on the dark-theme green is 3.0:1.
- **Alternatives:** Follow the system theme (a presenter's laptop is often dark; the room is not); pure black #000 (harsh halation, cards cannot step up from it); a violet accent (no meaning in a factory).
- **Impact:** Theme is `html[data-theme="presentation"]`; dark is `:root`. A `presentation:` Tailwind variant and a `dark:` variant (= not presentation) exist for the few places that differ. All contrast pairs are in `docs/ACCESSIBILITY.md` (UI v2).

## D-056 · UI v2: a left sidebar and a sticky top bar replace the top tabs

> **Status (final audit, D-081):** Partly superseded by D-066: the sidebar is 216 px with seven screens (Suppliers added); the top bar is on the page. Recognition reasoning still stands.

- **Decision:** A left rail (232 px, icon + label; collapses to 72 px, saved as `pr-sidebar`) lists the six screens. A sticky top bar holds the screen name, the month switch, the as-of date and the theme button. The rail's colour runs the full page height; its contents stay in view (sticky inner column).
- **Why:** The v1 critique's top issue: tabs and month controls scrolled away, so on a long page the reader lost "which month am I in" (Nielsen recognition 2/4). Screens are now one click away from anywhere, and the month is always visible.
- **Alternatives:** Keep top tabs but make the header sticky (two rows of chrome, 128 px of the 900 px screen).
- **Impact:** Below 768 px the rail is always collapsed. The skip link still lands on `#main`.

## D-057 · UI v2: the score as a dial, the likely range as a band inside it

> **Status (final audit, D-081):** Superseded by D-066 (the readiness ring on the Overview) and D-076 (small rings on What-if).

- **Decision:** The overview hero is a 240° dial: the arc fills to the score, split into built on time (green) and expected on time (blue), which add up to it; the likely range (23–27%) is a short thin band just inside the arc; the numeral sits in the middle (count-up, the only glow besides "today"). The four segments are four tiles under it, each with its number, % and a mini bar on a 100% track, so the tiles add up to the plan. "Expected on time" and "At risk" sit inside one dashed "Still to build" bracket (D-044 wording kept).
- **Why:** v1's hero was a number and a sentence; the range was a phrase in grey. A dial shows "how far along" at a glance and draws the range on the same scale as the score. The first version drew the range as a wide sleeve over the arc with end ticks: at 24.6% it covered the end of the arc and read as a stray block, so it became a thin inner band.
- **Alternatives:** A full 360° donut (reads as parts of a whole, which the score is not: the rest is three different things); a bullet chart (less recognisable on a projector).
- **Impact:** The plan bar stays under the sentence (its `role="img"` name is unchanged and still tested); its legend is hidden because the tiles carry the same four numbers. The e2e tests read the tiles' `data-units` instead of the legend; every expected number is unchanged.

## D-058 · UI v2: a month calendar heatmap, with the stacked bars as a toggle

> **Status (final audit, D-081):** Superseded by D-066 (the v3 calendar: one bar per day, no ramp, no glow; the Bars toggle removed).

- **Decision:** "Month at a glance" is a Monday-first calendar. Each build day is a tile showing its share expected on time. Days to come are filled on a six-step blue ramp (one hue, light→dark in Presentation, dark→light in dark). Days gone are flat, with a tick, the share built on time in grey and a thin ramp strip at the bottom. Today has the tape ring, a glow and the word "Today". Every tile is a button that opens the day in the drill-down, with a tooltip of the day's numbers. A Calendar / Bars toggle brings back the v1 stacked bars; the day table is under both.
- **Why:** "Which days are lost, which can still be won" was 1,600 px down the v1 page. The calendar puts the whole month in one card in the first screen. Share (not units) is what the colour encodes, so a small day and a big day compare fairly; units stay in the tooltip and the table.
- **Alternatives:** Colour each day by its majority status (hides that a day can be 40% at risk and 30% lost); hatching past days (cut the text contrast below 4.5 in the light theme).
- **Impact:** Ink switches from light to dark on ramp steps 4-5 so every label passes 4.5:1 (table in `docs/ACCESSIBILITY.md`).

## D-059 · UI v2: the inbox stages as a pipeline, owners as cards, calls as supplier cards

> **Status (final audit, D-081):** Superseded by D-074 (stages in three phases, owner cards, Call first in v3).

- **Decision:** In the Problems inbox, "Where it is stuck" is a horizontal pipeline of the seven stages in process order, each a filter button with its count, products and a bar against the largest stage. "Who holds it up" is a grid of owner cards (initials, role, value held up, problems, bar). In My work, each "Call first" supplier is a card with its POs inside; the first call has the tape border. Customers and severity stay ranked bars. The count-once note sits in a box under the headline.
- **Why:** Stages are a sequence; v1 drew them as a ranked list (critique P3). Owners and calls are people and phone calls: cards a buyer can work down, not table rows.
- **Alternatives:** A Sankey of stages (too heavy for seven numbers).
- **Impact:** Same `data-testid`s, `data-value`/`data-parts` and `aria-pressed` as v1, so the inbox e2e tests run unchanged. Each button's name repeats its visible text in order, then adds words (WCAG 2.5.3); the stage button's name still starts "Received, short:".

## D-060 · UI v2: the action plan's staircase, act-by timeline and step cards

> **Status (final audit, D-081):** Partly superseded: no gradient (D-065, D-071); steps are Do-first rows, not cards (UI_V3_REPORT part 2). The staircase, both gains, act-by buckets and the anchors still stand.

- **Decision:** The action plan hero is the step chart as an area with a soft gradient, the score printed at every step and the headline's step marked in tape ("After 5: 30.9%"). "When to act" is a strip from today to the last needed-by date with each step's number at its act-by date (steps due today stack on the today marker). Each step is a card: number, owner initials, the action, the gain "after the steps above" large and "alone" under it, the urgency chip, act by and needed by. The first steps the headline names have a tape border.
- **Why:** v1 had the right numbers in a dense table. Cards keep the same reading order and make the owner and the gain scannable.
- **Alternatives:** Keep v1's dense table (right numbers, hard to scan); a Gantt of every step (too much for ten rows). (Added in the final audit, D-081.)
- **Impact:** `plan-steps`, `step-gain`, `data-gain="after|alone"`, `#step-n` anchors and the "What's mine" filter are unchanged. The overview's "What to do first" uses the same staircase in a compact form (labels only at today, the named step and the end).

## D-061 · UI v2: drill-down parts strip, PO timeline; what-if before/after dials

> **Status (final audit, D-081):** Partly superseded: text breadcrumbs and one-line notes (D-077), no hatching (D-071), rings instead of dials (D-076). The parts strip and PO timeline still stand.

- **Decision:** The drill-down sheet gets breadcrumb chips (the current level tinted), a parts strip above the parts table (one tile per part, coloured and labelled by status; the part holding the line back is wider, with a red border and "Holding it back"), and at PO level a timeline: raised → approved → promised → expected, with the expected window as a band, overdue time hatched red, and a tape "Today" marker. What-if shows the before dial (grey) and the after dial side by side with the change counted up between them, and bars for the orders that gain.
- **Why:** The v1 parts table needed reading to see that most parts are fine; the strip shows it in one look. A PO's story is a sequence of dates; a timeline says "promised 59 days ago, not approved" faster than a list of dates.
- **Alternatives:** Keep the parts table alone (needs reading to see most parts are fine); a full Gantt per line. (Added in the final audit, D-081.)
- **Impact:** The table, `po-summary` and every number stay; the timeline is a list underneath for screen readers.

## D-062 · UI v2: cards enter with CSS, numbers and dials with framer-motion

> **Status (final audit, D-081):** Partly superseded by D-065: the Overview uses no entrance animation or count-up; `.rise` remains on `Card` panels and count-ups on the What-if rings, all off under reduced motion.

- **Decision:** The staggered card entrance is a CSS animation (`.rise`, 40 ms per card, 260 ms each), not framer-motion. Count-ups and the dial fill use framer-motion. The drill-down sheet keeps Base UI's own transition. All of it is off under reduced motion.
- **Why:** Most cards are server-rendered; a framer-motion entrance would need them hydrated (or wrapped in client components) before they could appear, so content would wait for JavaScript. A CSS keyframe starts with the HTML.
- **Alternatives:** framer-motion `staggerChildren` on a client wrapper around every page.
- **Impact:** No layout shift (transform and opacity only); `forced-colors` turns the glows off.

## D-063 · UI v2: type, cards and radius by hierarchy

> **Status (final audit, D-081):** Superseded by D-064 (Archivo and JetBrains Mono, radius 8/12/14, no shadows).

- **Decision:** Barlow for text and Barlow Condensed for the big numbers (both kept from v1: drawn for road signs, read from a distance), all numbers tabular. Content is a 12-column grid of cards (`components/app/card.tsx`). Radius follows hierarchy: hero 16 px, cards 12, tiles 8, chips 6, badges 4. Depth is a 1 px top highlight on cards in dark and a float shadow on the sheet and tooltips; plain shadows in Presentation.
- **Why:** One radius and one shadow on everything is the generic card-kit look the v1 critique warned about; the hierarchy tells a hero from a tile.
- **Alternatives:** One radius and one shadow for everything (the generic card-kit look). (Added in the final audit, D-081.)
- **Impact:** Nothing important is below 14 px (the calendar's "Today" chip was raised from 12 to 14).

## D-064 · UI v3: a new design system replaces the v2 "command centre"

- **Decision:** Branch `ui-v3` (from `ui-v2`) rebuilds the look on the approved design in `docs/design-v3/` (four `.dc.html` mocks; tokens written down in `docs/design-v3/DESIGN.md`). One token layer in `app/globals.css`: primitives per theme (`--d-*` dark, `--l-*` light) → the semantic names v2 already used (`background`, `card`, `raised`, `muted-foreground`, `border`, `seg-*`, `good`, `now`) plus new ones (`strip`, `tile-hover`, `nav-active`, `faint`, `leader`, `urgent`, `ring-track`) → Tailwind through `@theme inline`. Archivo (variable, width axis) for text and narrowed big numbers (800 at 78-84% width), JetBrains Mono upper case at 11-12 px for labels, dates and IDs; tabular figures on every number. Radius 8 for controls and tiles, 12 for the strip, 14 for panels.
- **Why:** v2 read as a generic dashboard kit: a card around everything, glows on the score, gradient areas, count-ups. The reviewers' first screen must look designed for this factory, not generated. Keeping v2's semantic token names means the five screens not yet redrawn (action plan, what-if, inbox, how it works, data quality) take the v3 palette and type with no code change, and keep working.
- **Alternatives:** A fresh token vocabulary (every component rewritten at once: too big for one part); restyling v2's cards in place (keeps the kit look).
- **Impact:** Presentation only: engine, API and back-test unchanged (`npm run backtest` reproduces every table row of `docs/03_BACKTEST.md`). The theme plumbing (`data-theme`, `pr-theme` storage, no-flash script), focus handling and axe/e2e setup are v2's.

## D-065 · UI v3: rules against the generated look

- **Decision:** No glows, blur blobs, gradient washes or drop shadows: Tailwind's `--shadow-*` scale is set to nothing, `--glow` and `--card-highlight` to none, and the overlays (sheet, popover, tooltip) are separated by a 1 px control-colour ring instead of a shadow. No emoji or text glyphs as icons: arrows are lucide `ArrowRight`, with "to" for screen readers. Lime means only "good / do this" (built on time, the gain of a step, "today" in Do first, the call to action, today's calendar tile); focus rings use the text colour, not lime. Panels only where they group something (the calendar, Do first, the strip); the hero has no card. Status words are words, not pills.
- **Why:** The brief listed these as the tells of an AI-made page. A colour that means one thing everywhere can be read without a legend; lime on focus rings or links would dilute it.
- **Alternatives:** Keep v2's glows and gradients (read as generated); a softer shadow scale (still a shadow on every panel). (Added in the final audit, D-081.)
- **Impact:** The impeccable detector finds nothing in the Overview, shell and tokens. v2's `.rise` entrance and count-ups are not used on the Overview.

## D-066 · UI v3: the readiness ring is the hero; the shell

> **Status (final audit, D-081):** One part superseded: search is no longer a disabled button (D-073).

- **Decision:** The Overview opens on a ring of four arcs in plan order (built on time, expected on time, at risk, already lost) whose units always add up to the plan, each labelled directly with a leader line, a mono name and "units · %" (whole percentages apportioned to 100, D-039). Hover or keyboard focus thickens an arc (20 → 26 px), fades the other three to 25% and puts that part's units, share and one sentence in the centre (at risk names the part that loses the most units). Click or Enter swaps the calendar panel for that part's biggest six orders (share-of-order bar, units, a link to each order's drill-down) and "Back to calendar"; Escape also closes it and focus returns to the arc. Arcs are `role="button"` circles with `aria-pressed` and a full sentence as their name. The labels stay at full strength when an arc is chosen (faded labels fell below AA). Beside it: the headline sentence, units and rupees, the score trend (D-067), the call to action and the brief (D-070). Below: the month calendar (day number and on-time share, a 3 px bar in the lost colour for days gone and the at-risk colour for days ahead, today ringed in lime; pointing at a day writes one line with its plan, expected and the part that holds it back most) and Do first (the plan's first five steps). The shell is a 216 px sidebar (ring wordmark, seven screens with lucide icons, collapsible) and a top bar on the page: the as-of date (a popover to change it) and the plan, a search box (it opens in part 2; for now a disabled button with a tooltip), the month switch and an icon-only theme button.
- **Why:** The one question is "how much of the plan, and what's in the way"; a part-to-whole ring answers both in one shape, and direct labels mean no legend to decode. The as-of date moved into the date text because a separate control wrapped the top bar to two rows at 1440 px.
- **Alternatives:** v2's dial plus four tiles (two places to read one number); a stacked bar (no centre for the score).
- **Impact:** The plan-bar tiles are gone; `e2e/totals.spec.ts` reads the arcs' `data-units` (a missing arc = 0). The drill-down sheet, URL state and Back are v2's. The by-day table, "Why it's low" and January's "Start now" stay below the first screen.

## D-067 · UI v3: the score trend endpoint and its cache

- **Decision:** `GET /api/score/trend?month&asOf` returns, for each day from the month's 1st (or the as-of month's 1st) to the as-of date, the month's score and likely range as known that day: the same engine run as the page, default parameters. Points are cached per (month, day) for the life of the process (a past day's point never changes, so the trend for the 16th reuses fifteen points); the as-of day comes from the shared prepared-score cache; the other days are scored one at a time outside that LRU, yielding to the event loop between days. The default trend is pre-warmed last in `instrumentation.ts`. The page loads it after its main content, with a skeleton; a month that is over says its score no longer moves.
- **Why:** "Is it getting better or worse" is the next question after the score. One day costs 2-3 s; scoring a cold 15-day trend inside the page request would hold the page for 30-45 s. Keeping the days out of the LRU stops them pushing out the pages' scores.
- **Alternatives:** Score the trend inside the page request (30-45 s cold); keep each day in the shared LRU (it would push out the pages' scores); a nightly job (nothing to schedule in a local app). (Added in the final audit, D-081.)
- **Impact:** In dev the trend is ready about 97 s after start (after the score at 23 s and the back-tests at 33 s). Warm, the endpoint answers in under 50 ms. December 1-15: 27.1% → 24.6% (−2.5 pts), range 9 pts → 3.5 pts.

## D-068 · UI v3: what "Needs attention" shows

- **Decision:** Up to four items, in this order, only those that exist (the strip is hidden if none): (1) **urgent**, plan steps among the first five (the Do first list) due today or late → Action plan; (2) **urgent**, unapproved open POs for this month's orders raised 50 or more days before the as-of date (`UNAPPROVED_PO_DAYS`), oldest first → that PO's drill-down; (3) **watch**, critical problems in the inbox, only on the latest as-of date (the inbox is a snapshot of today) → Problems inbox filtered to Critical; (4) **watch**, cancelled orders still in the plan → Data quality, filtered to that issue. Urgent is a filled dot in the late colour, watch a hollow ring in the at-risk colour, and the screen-reader text says "Urgent:" or "Watch:". Rules are pure (`lib/ui/attention.ts`) and unit-tested.
- **Why:** Counting all ten plan steps gave "5 actions" against the three the design and the Do first list show. 50 days is learned from the data, not tuned to the mock: of the 1,493 POs approved before 15 Dec, half were approved within a day, 90% within 12 days and 99% within 50. A PO past that is stuck, not queued. In December four POs for this month's orders are past it (PO-4750 76 days, PO-4785 73, PO-4800 71, PO-4865 68, raised 30 Sep to 8 Oct); the next oldest has waited 41 days.
- **Alternatives:** 70 days (the first build: it matched the mock more closely but hid PO-4865 at 68 days, already past 99% of approvals).
- **Impact:** The design mock lists two old POs (PO-4785, PO-4800); the rule finds four, so the strip says "4 POs not approved · oldest PO-4750 · 76 days".

## D-069 · UI v3: light ("presentation") theme colours

- **Decision:** The approved light marks are kept (lime #4D7C0F, expected #2C7AA3, at risk #A86A08, lost #A8513A); text drawn in a status colour uses a darker step of the same hue (#476F0E, #26698C, #8A5706, #A04B35, ≥ 4.8:1 on every light surface). A hovered calendar tile is the nav colour in light (#E8E4DA, text-3 4.84:1) instead of the hairline (4.28:1). Focus rings are the text colour (17.6:1 dark, 16.2:1 light). The "expected" swatch on How it works uses the info token in both themes.
- **Why:** The approved lime is 4.50:1 on the light page and 4.08:1 on a tile; blue 4.28 and amber 4.00 fail as small text. Marks only need 3:1 (all pass), so they keep the approved colours.
- **Alternatives:** Use the approved light colours for text too (lime 4.50:1, blue 4.28:1, amber 4.00:1: below AA on tiles); a separate light palette (would drift from the approved design). (Added in the final audit, D-081.)
- **Impact:** 0 axe violations on all ten views in both themes. The dark at-risk/lost pair is 13.6 ΔE for normal vision (validator floor 15) and light deutan 5.7: never a problem in practice because each arc is labelled by name, in fixed plan order, with 3 px gaps, and the calendar's two bars are told apart by position (days gone vs ahead) and the legend words.

## D-070 · UI v3: the format of "Copy today's brief"

- **Decision:** Three plain-text lines, for a chat message or an email:
  1. `December plan as of Tue 15 Dec 2026: 24.6% on time, likely 23 to 27% (6,150 of 24,950 units).`
  2. `Do first: 1. Chase Sunrise Glass Works to ship PO-4827 (Rohan Mehta, +682 units); 2. …; 3. ….`
  3. `The top 5 lift it to 30.9%.`
  The draft month says "January draft plan"; with fewer steps line 3 says "The top step lifts it to …" or "It stays at …"; with no steps line 2 says nothing left would add a unit. The button writes with the clipboard API, falls back to `execCommand("copy")`, and if both are blocked shows the text selected with "Press Ctrl C". "Brief copied" shows for 2 s and is announced.
- **Why:** The planner's morning job is to tell the buyers what to chase; the brief is that message, with the same numbers as the screen (gains are the plan's cumulative gains, D-030).
- **Alternatives:** Copy the whole action plan (too long for a chat message); a PDF export (the morning message is text). (Added in the final audit, D-081.)
- **Impact:** `lib/ui/brief.ts`, unit-tested; e2e checks the clipboard text and the fallback.

## D-071 · UI v3 part 2: no hatching; the trend's range band in the dark theme

- **Decision:** Every hatched or striped fill is gone (the plan bar, the PO timeline's overdue stretch, the supplier chart's faded bars, the what-if order bars, "Why it's low"). At risk and lost are solid fills of their colour; a faint bar is the same colour at lower opacity. The trend's range band uses one token, `--band-opacity`: **0.11 in the dark theme, 0.16 in the light theme** (the design's value), also used by the action plan's staircase area and the PO timeline's expected window.
- **Why:** The words and numbers next to every mark already say what it is (status = icon + word, ring and bars labelled directly), so hatching added noise without adding a signal (review of part 1). On the band: the design's #7cb8d6 at 16% over the dark page measures 1.35 : 1 against the page and read as a slab beside the line; at 11% it is 1.2 : 1, the same step the light theme's band makes against paper, so the two themes look alike. Geometry and colour are the design's.
- **Alternatives:** 16% in both themes (what the design file says; heavier in dark, the complaint in the review); a stroke-only band (loses the "range" reading).
- **Impact:** `app/globals.css` (no `.hatch-*`, `--hatch-mix`, `.float`, `.glow-score` any more), `plan-bar.tsx`, `po-timeline.tsx`, `supplier-chart.tsx`, `whatif/result.tsx`, `score-trend.tsx`, `staircase.tsx`. An e2e test fails if any gradient or SVG pattern is drawn on six screens.

## D-072 · Supplier scorecards: definitions

- **Decision:** From what was known on the as-of date only (POs raised before it, receipts before it). **Deliveries** = PO lines with a first receipt before the date. **Typical delay** = median of (first receipt − promised date) over those, shown in whole days, halves to the even day. **On promise** = share of the lines that can be judged (promise passed, or delivered) whose first receipt came on or before the promise. **Open lines / overdue / oldest overdue** count PO lines with something still to come. Worst first = most overdue lines, then most open lines, then the oldest overdue. **Score expects** = the engine's own expected delay for that supplier (its learned delay model with the lane prior, the number the score uses), shown beside the plain median.
- **Why:** 16% of 2,120 judged lines arrived by the promise on 15 Dec; the typical first delivery is 8 days late for domestic suppliers and 15 for imports. A delivered-only median flatters a slow supplier (its worst lines have not arrived yet), which is why the page says so and links to How it works, and why "Score expects" (which counts the open lines that are already late) is often higher: Eastline 16 days typical, 23 expected.
- **Alternatives:** count POs instead of PO lines (a PO with one late line of three would look on time); include not-yet-due lines in "on promise" (they cannot be judged yet; this is why Eastline shows 10% where the mock says 9%, and Kiran 18% for 17%).
- **Impact:** `lib/engine/scorecard.ts` (pure, unit-tested), `lib/server/suppliers.ts`, `/suppliers`, `components/suppliers/`. The engine itself is unchanged; the back-test reproduces every row.

## D-073 · Ctrl K search: one index per view, grouped results

- **Decision:** `GET /api/search?q&month&asOf` searches an index built once per (asOf, month) and cached (LRU of 4): suppliers, POs (open, as of the date), orders, parts and customers, each with one fact ("69 days overdue", "+682 if shipped", "approve"). A query that names one supplier best gets the design's layout: the supplier, its three POs with the biggest gain, and the orders waiting on it; otherwise results are grouped by kind, the best-matching kind first, four each. Enter opens the drill-down at that PO / order / line and part, the supplier's row on /suppliers, or the customer's problems in the inbox. The palette is a modal dialog (focus trap, Esc returns focus) holding an ARIA combobox with `aria-activedescendant`.
- **Why:** The design shows one fact per result that says why to open it; the PO gain is the action plan's own single gain, so the number matches the plan screen.
- **Alternatives:** search on the client from the page's data (the inbox and supplier data are not on every page); fuzzy matching (IDs and names are short; prefix/word matching is predictable).
- **Impact:** `lib/ui/search.ts` (pure, unit-tested), `lib/server/search.ts`, `app/api/search/route.ts`, `components/app/search-palette.tsx`, header. Differences from the mock: PO-4832 shows +66 (the plan's single gain on 15 Dec; the mock says +74) and the second order waiting on Sunrise is SO-170 (the mock shows SO-169, which has no Sunrise PO line at risk).

## D-074 · Problems inbox v3: answer-first overview and My work

- **Decision:** Overview: the headline is the count-once value and problem count; the sentence under it is worked out from the data: the phase holding the most problems ("before the order / with the supplier / after the supplier"), opening with "Most are stuck" only if that phase holds over half, else "The biggest share is stuck", then its biggest stage in words. The seven stages sit in three phases with count, value (each product once) and the median days stuck; the biggest is outlined. Owner cards show roles from `people.csv` and open that person's My work. My work: headline "N problems wait on you. C are critical. Call X first.", Call first cards, our December plan's top action for that person with why it can differ, and the urgent list one line per field, ten shown, "Show all" for the rest. Below 1,400 px the two columns stack.
- **Why:** On 15 Dec 194 of 518 problems are after the supplier (37%), so "most" would be false; the sentence must stay true for any filter. One line per field keeps the urgent list scannable; ten covers every critical problem of a typical buyer's first screen.
- **Alternatives:** Keep v2's pipeline and owner tiles (critique: they did not answer "where is it stuck" in words); a sentence that always says "Most" (false on 15 Dec: 194 of 518 is 37%). (Added in the final audit, D-081.)
- **Impact:** `lib/inbox/summary.ts` (pure, unit-tested), `components/inbox/inbox-screen.tsx`, `my-work.tsx`, `filter-bar.tsx`, `tree.tsx`. All filters, search, URL state and count-once totals are unchanged and still tested.

## D-075 · Status words without pills; quiet "in stock"

- **Decision:** A status is its icon and word in the status's text colour, with no pill or tinted background. In the drill-down, "In stock" is drawn in the secondary text colour, not lime.
- **Why:** Pills were the v1/v2 look and doubled the colour; a product line has up to 13 parts, and 12 lime "In stock" tiles made the one late part harder to see. Lime means "good / do this", and in stock needs no action.
- **Alternatives:** Pills with tinted fills (the v1/v2 look, colour doubled); green "In stock" (12 lime tiles hid the one late part). (Added in the final audit, D-081.)
- **Impact:** `components/app/status.tsx`, `drill-panel.tsx`.

## D-076 · What-if: before and after as small readiness rings

- **Decision:** The v2 dials are replaced by two small rings in the Overview's ring language: "Today" in the caption grey, "With this change" in the expected-on-time colour, the score and its caption as text in the middle, the change in units between them.
- **Why:** The task asked for rings instead of dials; one visual language for "the score" across screens.
- **Alternatives:** Keep v2's dials (a second visual language for the same score); a bar before/after (no link to the Overview's ring). (Added in the final audit, D-081.)
- **Impact:** `components/app/score-ring.tsx` (new), `components/whatif/result.tsx`; `score-gauge.tsx` deleted.

## D-077 · One-line notes instead of boxed callouts

- **Decision:** Notes, warnings and states are one line: a 16 px lucide icon, a bold lead-in and plain text, with no box, border or tinted fill. This covers the drill-down's "The part holding it back", "Its day has passed" and "Design not approved", the error and empty states, the Overview's "What really happened", and "Why it's low"'s answers.
- **Why:** The design's rule: panels only where they group, no boxed callouts. A box around one sentence competes with the content it annotates.
- **Alternatives:** Boxed callouts (a box around one sentence competes with the content it annotates). (Added in the final audit, D-081.)
- **Impact:** `drill-panel.tsx` (`Note`), `components/app/states.tsx`, `app/page.tsx`, `why-low.tsx`.

---

# Final audit (v1.2.1)

## D-078 · Final audit: what was fixed, what waits for a yes, and why

> **Status (v1.2.2):** the owner's answer: seven findings fixed (D-082), the rest known and deferred (D-083).

- **Decision:** The audit (`docs/AUDIT_REPORT.md`) fixed only docs and submission files, and released them as tag **v1.2.1** from `master`. It changed no engine, API or UI behaviour. These code findings wait for the owner's yes:
  1. **High:** My work's Call first cards are about 48 px wide at ≥ 1,400 px, so supplier names read "N…". Fix: one card per row in the narrow column, retake screenshot 07, add an e2e check.
  2. **Medium:** the start-up pre-warm (D-038) fills a different copy of the module caches than the routes read. Fix: keep the caches on `globalThis`.
  3. **Medium:** action plan "When to act" cuts PO ids at 1,280 px. Fix: wrap or put the id first.
  4. **Medium:** act-by, needed-by and "days stuck" text at 12–13 px. Fix: 14 px.
  5. **Low:** wording: free stock reads as "0 in stock" (2-1); ISO date in plan reasons (2-2); the order-wide gap on each line (2-3); the missing space in the My work h1 (6-5); the Suppliers screen treats a twice-delivered short line as open (3-9).
  6. **Low:** delete 9 unused UI primitives (6-4); publish Postgres on 127.0.0.1 only (9-1); one shared constant for "the first five steps" (6-6, D-081).
- **Why:** The rule for this audit was "audit first, change later". A fix to the engine's text, a cache or a layout needs the full test run and new screenshots, and the owner should choose that one day before the deadline. Doc fixes cannot change a number on screen. The numbers that were wrong were all in docs: README test counts (98 → 135 unit, 34 → 90 browser), "light theme only", Phase 2 sensitivity numbers (26.x% where the engine says 24.65%), 02_DATA_NOTES §17 (`<=` where the code uses `<`), the submission copies' "tag v1.0". Every number on screen matched my own script on the raw CSVs (24,950 / 2,660 / 630 / 7,990 / ₹22.8 crore / 13,370 / 7,510).
- **Alternatives:** Fix everything at once (the owner did not approve code changes, and a layout fix one day before the deadline needs its own review); fix nothing and keep v1.2 (the README would keep telling reviewers the wrong test counts and a theme the app no longer has).
- **Impact:** v1.2.1 = v1.2 + docs. `npm test` 135 passed, `npm run e2e` 90 passed against a fresh Docker build, typecheck, lint, build with no database, back-test 66 of 66 rows. If the owner approves the code fixes, they go into a later tag with the screenshots retaken.

## D-079 · Sensitivity numbers re-measured on the current engine

- **Decision:** The sensitivity numbers in 01_PARAMETERS and D-007, D-009, D-013, D-016 are replaced by measurements on the current engine (as of 15 Dec, December, 500 runs, `--source csv`). The old entries keep their Phase 2 numbers, marked as such.
- **Why:** They were measured in Phase 2, when December scored 26.2%. After calibration (D-026, D-027) it scores 24.65%, and a reviewer who sees "26.20%" next to "24.6%" cannot tell which is current. Measured now:
  - seeds 20261215 / 1 / 2: **24.65 / 24.74 / 24.73%** (noise about 0.1 pp; P10–P90 23.1–26.6%, 3.5 pp wide);
  - shrinkage k = 5 / 20 / 80: **24.54 / 24.65 / 24.93%**;
  - same-PO correlation ρ = 0 / 0.5: **24.70 / 24.68%**;
  - `assumeMissingPoRaisedToday = false`: **24.43%** (−0.2 pp).
- **Alternatives:** Delete the old numbers (loses the Phase 2 record); leave them (a reviewer reads them as current).
- **Impact:** Every conclusion holds: each knob moves December by under 0.3 pp, far less than the 3.5 pp range. No default changed.

## D-080 · The code zip is built with LF line endings, from tag v1.2.1

- **Decision:** `08_code.zip` is built with `git -c core.autocrlf=false -c core.eol=lf archive --format=zip v1.2.1`, and checked file by file against `git cat-file blob v1.2.1:<path>`: same files, same bytes as git stores them, no `data/`, `.env`, `.pglite` or build output.
- **Why:** On this Windows machine `core.autocrlf=true` made `git archive` write CRLF into 208 of the 276 text files of the v1.2 zip. The content was the same and Docker still worked, because `.gitattributes` keeps `*.sh` LF. But the zip did not match the tag byte for byte. `core.autocrlf=false` alone is not enough: with `* text=auto`, `git archive` also follows `core.eol`, which is CRLF on Windows. (Corrected in D-084: an earlier note here said 60 files are stored in git with CRLF. None is.)
- **Alternatives:** Keep the CRLF zip (it works, but "matches the tag" would be only nearly true); zip the folder (could carry `data/`, D-054).
- **Impact:** The zip in the submission folder is byte-identical to v1.2.1. 00_SUBMISSION names v1.2.1.

## D-081 · DECISIONS housekeeping: status lines, missing alternatives, why five steps

- **Decision:**
  - A superseded or partly superseded entry keeps its text and gets one status line under its title, naming what replaced it ("> **Status (final audit, D-081):** …"). Nothing is deleted.
  - The 11 entries with no "Alternatives" line got one, marked "added in the final audit".
  - The wrong reference in D-070 (D-033 for the plan's cumulative gains; it is D-030) is corrected in place.
  - **Why the headline names five steps of a ten-step plan** is now recorded here. The brief's own wording is "do actions 1–5 and December goes from X to Y" (D-030). On 15 Dec the first five steps give 1,550 of the plan's 1,800 units (86%). The number 5 sits in `components/overview/do-first.tsx`, `lib/ui/attention.ts` and the brief (`lib/ui/brief.ts`). A shared constant would keep them together; that is a code change, so it is only proposed.
- **Why:** 16 entries described the v1 or v2 look (Barlow, floor-tape yellow, dials, hatching, glows) or a Phase 2 rule as if it were current. A reviewer reading D-033 ("There is no dark theme") would think the docs and the app disagree.
- **Alternatives:** Rewrite the old entries (loses why the project changed course); one "superseded" list at the end (a reader of D-033 would not see it).
- **Impact:** Every entry has Decision, Why, Alternatives and Impact. Ids D-001 to D-081, unique and in order.

---

# Fixes after the audit (v1.2.2)

## D-082 · Seven audit findings fixed: shared caches, a ready line that means ready, readable call lists

- **Decision:** The owner approved seven of the audit's code findings (D-078). Each fix is the smallest that removes the problem:
  1. **Caches shared with the pre-warm (8-1, Medium).** Every process-wide cache and the database handle live on `globalThis` through `processStore()` (`lib/server/store.ts`): the engine data, the prepared-score LRU, the plan memo, back-tests, data issues, trend points, the search index and the inbox rows.
  2. **The Docker "Ready" line waits for the whole pre-warm (follows from 1).** `docker/entrypoint.sh` now polls `/api/score/trend` (warmed last) instead of `/api/score`. This supersedes D-053's "Ready once `/api/score` answers".
  3. **My work's Call first (6-H1, High).** One card per row from 1,400 px, where the list sits beside it. Two per row only between `sm` and 1,399 px: `sm:max-[1399px]:grid-cols-2` replaces `sm:grid-cols-2 min-[1400px]:grid-cols-1`.
  4. **"When to act" (6-1, Medium).** The action text wraps instead of being cut with "…" and a mouse-only tooltip.
  5. **14 px for dates and days (6-3, Medium).** "needed 22 Dec" / "by 16 Dec" in When to act, "units on time after the steps above", the stage tiles' "N days stuck" and the days in stage in My work's list.
  6. **Free stock wording (2-1, Low).** A part covered by free stock says "covered by free stock (46,050 pcs any order can use)" instead of "0 in stock for this order". Before the first snapshot it says "a bulk consumable, counted as always in stock" (D-025).
  7. **Dates in plan reasons (2-2, Low)** read "First needed 22 Dec", not "2026-12-22". **My work's headline (6-5, Low)** has a space between its two sentences for screen readers.
- **Why:**
  - **Pre-warm.** Next bundles `instrumentation.ts` apart from the pages, so each bundle had its own module-level `Map`. Measured on the Docker build of v1.2, right after "Ready": first Overview 8.5 s, first action plan request 3.6 s, back-tests 4.0 s, trend 23.7 s. The pre-warm also opened a second database handle.
  - **Ready line.** With the caches shared, the score is ready about 3-4 s after Next starts, so the old Ready line came out at about 5 s while the trend kept the CPU busy for about 20 s more. The first Overview then took 13.3 s (measured). Waiting for the trend puts Ready about 25 s after Next starts, and every first page then opens at once. After the fix: Overview 0.56 s, action plan 0.13 s, trend 0.015 s, chase 0.03 s, back-tests 0.02 s.
  - **Call first.** The rule meant to give one card per row from 1,400 px never applied. Tailwind v4 writes arbitrary breakpoints (`min-[1400px]`) before the named ones (`sm`) in the CSS, checked in the built stylesheet, so `sm:grid-cols-2` won at every width above 640 px. At 1,440 and 1,920 px each card had about 48 px for the supplier's name ("N…").
  - **The other four.** They are the brief's 10-second rule ("never cut off", 14 px for what matters on a projector) and the plain-words rule (a part with 46,050 free units is not "0 in stock").
- **Alternatives:**
  - Pre-warm: warm over HTTP from the start-up script (works only in Docker, not with `npm run dev`); drop the pre-warm (every first visitor waits).
  - Ready line: print Ready early and let the trend finish behind it (measured: a 13 s first page).
  - Call first: give the column a minimum width (the card would still wrap its meta line); list the order of CSS variants in a config (Tailwind v4 has no such switch).
- **Impact:**
  - No score, plan or back-test number moved: `npm run backtest` prints the same table rows, and `npm run score` gives 24.6% [23.1–26.6], 6,150 of 24,950, steps +682 … with the same totals.
  - The reason text of plan steps changed in the API and the CLI (date format only). The action plan screen's regex that hides that sentence follows it.
  - Same root cause, not fixed (D-083): the Suppliers header's 1,400 px layout and the Overview ring's 1,360 px margin also never apply. Both look as intended at every width tested, just not as written.
  - Screenshots retaken from the Docker build. `e2e/v3-part2.spec.ts` gains a check that the first Call first card shows its whole supplier name at 1,440 px.

## D-083 · Audit findings left as known and deferred for submission

- **Decision:** The code is frozen for submission after v1.2.2. These findings stay as they are, listed in `docs/AUDIT_REPORT.md` under "Known, deferred":
  - 3-9: Suppliers counts a PO line with two short deliveries as open (3 lines on 15 Dec); the engine treats it as closed (D-023).
  - 2-3: the "not on any PO" gap is per order but is shown on each line without saying so.
  - 2-4: a deep link to a cancelled order's line shows the general "not in the plan" sentence.
  - 6-4 / 8-4: 9 unused shadcn primitives in `components/ui/`.
  - 9-1: Docker publishes Postgres on all interfaces with the local password.
  - 6-6: "the first five steps" is the literal 5 in three files.
  - New in this round: the same Tailwind ordering (D-082) makes `min-[1400px]` lose to `sm` in the Suppliers header and `min-[1360px]` lose to `lg` in the Overview ring's margin. Both render as they did in the approved screenshots.
- **Why:** The owner chose them as deferred. Each is Low: none changes a number, hides an answer or blocks a reviewer. Each fix would need its own screenshots and test run one day before the deadline. The two layout rules are harmless as they render, and "fixing" them would change two approved screens.
- **Alternatives:** Fix them all (more change than the remaining time can review); drop them from the report (a reviewer could find them with no note that we knew).
- **Impact:** None on the app. The report lists each with its proposed fix, so the next change starts from there.

---

# Docs and repo polish (v1.2.3)

## D-084 · A last polish of docs and repo, with the code left as v1.2.2

- **Decision:** v1.2.3 changes only docs, `package.json` (version and description, also in `package-lock.json`), `.gitignore` and five unused starter icons in `public/`. Nothing under `app/`, `components/`, `lib/`, `scripts/`, `tests/`, `e2e/`, `drizzle/` or `docker/` changes.
  - **Tests and `data/`:** the docs said the real-data tests skip without `data/`. They do not: `describe.skipIf` still runs the block's body, which reads the CSVs, so 4 of 17 files fail to load and 94 tests pass. The docs now say so.
  - **Fresh clone:** `npm run typecheck` gave 13 errors before Next had generated its route types. The README now runs `npx next typegen` first.
  - **History:** the phase reports and the UI v1 and v2 docs keep their text and get one line at the top that says they are history. UI v2 and v3 are no longer called "not merged".
  - **Personal items:** to-do items and local folder paths are removed from AUDIT_REPORT and PHASE_6_REPORT, each with a note. Every mention of AI use stays.
  - **Correction to D-080:** it said 60 files are stored in git with CRLF. A count over every blob finds none; 61 files are binary.
- **Why:** A reviewer reads the repo before running it. An `npm test` that fails where the README promises a skip costs more trust than any of these fixes costs time.
- **Alternatives:** Make the tests really skip (load the data in `beforeAll`): better, but it changes `tests/` after the freeze. Add a CI workflow: it would be red until the tests skip. Both are left for after the submission.
- **Impact:** No screen, number or API changes. `08_code.zip` is rebuilt from v1.2.3 the way D-080 describes.
