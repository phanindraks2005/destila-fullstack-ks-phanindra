# Data notes

Every problem the loader finds is written to the **`data_issues`** table:
`(id, table_name, row_ref, issue_type, severity, details, action_taken)`.
`row_ref` is the natural id plus the CSV line (header = line 1), e.g. `GRN-00708 (line 707)`. It is empty for table-level findings.
The rule names below are the `issue_type` values. All rules live in [`lib/data/rules.ts`](../lib/data/rules.ts), and [`lib/data/clean.ts`](../lib/data/clean.ts) shows which rule runs on which table.

**Policy, applied everywhere:**

| We… | only when… | e.g. |
| --- | --- | --- |
| **exclude** a row | it cannot be used at all: exact duplicate, repeated id, broken link, unreadable value | duplicate PO lines |
| **change** a value | the value is physically impossible | gate date after GRN date → `NULL` |
| **keep and flag** | anything else. The score engine decides what it means | draft POs, pending BOMs |

Every exclusion, change and flag has a `data_issues` row. `load_stats` records rows in each file vs rows loaded, so the two always reconcile.

"Today" in the data is **2026-12-15**. Severity: `error` = row excluded, `warning` = suspicious but kept, `info` = expected or documented behaviour.

---

## 1. Repeated production builds (`suspected_duplicate_build`), the biggest number-changer

> **Changed in Phase 2 (see DECISIONS D-002).** Phase 1 removed these rows. The Phase 2 stock investigation showed the parts for them *were* consumed, so they are now **kept and marked** `suspected_duplicate = true`, and the engine counts them by default.

- **What:** 44 rows in `production_actuals.csv` are identical in every column (date, order, product, qty) to an earlier row.
- **Where:** e.g. line 30 = line 26 (`2026-10-15, SO-101, CH-60-BB, 50`); lines 33 and 34 = line 31 (`… 150`, the same build entered three times). Other examples: lines 60, 73, 98. 16 of the 44 sit directly below their twin.
- **How many:** 44 of 325 rows (Oct 5, Nov 33, Dec 6).
- **Impact on "built":**

  | Month | As filed (counted) | Without suspected duplicates | Final plan |
  | --- | ---: | ---: | ---: |
  | Oct | 8,300 | 7,800 | 17,050 |
  | Nov | **14,670** | **12,210** | 21,800 |
  | Dec (to 14th) | 5,800 | 5,350 | 25,250 |

- **What we did (Phase 2):** kept every row; each repeat gets `suspected_duplicate = true` and a `suspected_duplicate_build` warning naming the line it repeats. Engine parameter `countSuspectedDuplicateBuilds` (default `true`) decides whether they count.
- **Why we changed our mind:** stock tells us whether a build really happened, because a real build uses up parts. Rolling reserved stock forward (QC-passed receipts minus parts used by builds) matches the inventory snapshots on **14,343 of 14,392 rows (99.7%)** when every build row counts, and on only **13,501 (93.8%)** when the repeats are removed. So the factory used the parts for these builds: they are real builds that happen to look identical (no batch or shift id to tell them apart).
- **What it means:** November built is **14,670** (67.3% of the 21,800 final plan), not 12,210 (56.0%). Both numbers are printed by `npm run score` for the back-test.

## 2. Duplicate PO lines (`duplicate_key`)

- **What:** 5 `po_line_id`s appear twice in `purchase_order_lines.csv`, identical in every column.
- **Where:** PO-4266-1 (lines 355 and 2161), PO-4250-1 (330/2162), PO-4184-1 (2163), PO-4258-1 (2164), PO-4206-1 (2165). All 5 copies are the last 5 lines of the file, so it looks like a double-appended export.
- **What we did:** kept the first, excluded the copy. If a repeated id had **different** values, it would be logged as `conflicting_duplicate_key` with both versions (none found).
- **Why it is safe:** the copies are byte-identical, and keeping them would double the ordered qty. The receipts already add up to the single line's `qty_received`.

## 3. Receipts with no gate date (`receipt_missing_gate_date`)

- **What:** `gate_date` (truck at gate) is empty.
- **Where:** `receipts.csv`, e.g. GRN-00001, GRN-00003, GRN-00004.
- **How many:** 346 of 2,196.
- **What we did:** kept, with `gate_date = NULL`. **`grn_date` (always present) is the arrival date** everywhere.
- **Why it is safe:** stock is usable only after GRN + QC anyway, so the gate date adds nothing to readiness. We do not invent a date.

## 4. Gate date after GRN date (`receipt_gate_after_grn`)

- **What:** the truck "arrived" 1–2 days **after** the stock was booked in, which is impossible.
- **Where:** GRN-00708 (gate 10-16, GRN 10-15), GRN-01236, GRN-01350, GRN-01380, GRN-01908, GRN-02146 (gate 12-04, GRN 12-02).
- **How many:** 6.
- **What we did:** set `gate_date` to `NULL`. The original value is kept in the issue's `details` / `action_taken`.
- **Why it is safe:** GRN is the system-of-record date and the one we use. We did not swap the dates, because we cannot know which one is wrong.

## 5. POs not approved (`po_not_approved`)

- **What:** `approved_at` is empty. In every case `status = draft` (checked both ways by `po_approval_status_mismatch`: 0 mismatches).
- **Where:** `purchase_orders.csv`, e.g. PO-4293 (created 2026-08-21), PO-4724, PO-4750. Creation dates run from Aug to 14 Dec, so some drafts are months old.
- **How many:** 65 of 1,558.
- **What we did:** kept, with `approved_at = NULL`, meaning the supplier has not been asked yet.
- **Why it is safe:** that is what the brief says empty means. The engine treats these as "PO raised, awaiting approval" (D-011), not as on order.

## 6. Goods received before / without PO approval (`receipt_before_po_approval`, `receipt_on_unapproved_po`)

- **What:** GRN date earlier than the PO's `approved_at` (104), or a receipt against a PO that is still draft (8).
- **Where:** GRN-00003 (received 08-08, PO-4003 approved 08-10); GRN-01295 on draft PO-4800; GRN-01663, GRN-01795, GRN-01860, GRN-01861, GRN-02133.
- **What we did:** kept and flagged.
- **Why it is safe:** the stock physically arrived and passed QC. Ignoring it would understate readiness. It is a process signal (approvals back-filled), useful for the chase list.

## 7. Receipts never quality-checked (`receipt_without_qc`)

- **What:** 2,196 receipts but 2,172 quality checks, so 24 receipts have no check.
- **Where:** GRN-01173, GRN-01464, GRN-01813, … All 24 were booked in on **12, 13 or 14 Dec**.
- **What we did:** kept and flagged as "in quality check": **received but not usable** until it passes.
- **Why it is safe:** they are simply waiting for IQC (1–3 days old as of 15 Dec), not lost. Every other receipt has exactly one check, and every check's passed + rejected equals the receipt qty (`qc_qty_mismatch`: 0).

## 8. Why the brief says 2,205 deliveries / 2,181 checks but the files have 2,196 / 2,172 (`receipt_id_gap`)

- **Finding:** GRN numbers run from GRN-00001 to **GRN-02205**, but 9 numbers are missing: GRN-00485, -00486, -01176, -01697, -01700, -01743, -01804, -01910, -02149.
- **So:** 2,205 is the highest GRN number, not the row count. 2,205 − 9 = **2,196** rows.
  For checks: 2,205 − 24 (not yet checked) = **2,181**, and 2,196 − 24 = **2,172** rows. The difference is the same 9 receipts in both files.
- **Are deliveries lost?** No: for every PO line, `qty_received` equals the sum of the receipts present (`po_line_received_mismatch`: 0). The 9 numbers look like voided or cancelled GRNs.
- **What we did:** logged each missing number (info). Nothing to load.

## 9. Free stock in inventory (`free_stock`): not a problem, documented

- **What:** 120 inventory rows have an empty `so_id`.
- **Meaning:** free stock that any order can use. It is always the same 10 common parts (screws RM-SCR-0408, labels RM-LBL-0001, manual RM-MAN-0001, poly bag, tape, LED, duct, oil, knob, cord). That is 10 rows on each of the 12 snapshot dates.
- **What we did:** kept with `so_id = NULL`. The unique key `(snapshot_date, rm_code, so_id)` treats NULLs as equal, so a duplicate free-stock row would still be caught.

## 10. Pending BOM lines (`bom_pending`)

- **What:** `bom_status = pending`, meaning the part list is not final.
- **Where:** all 19 lines of **CH-90-BC** and all 13 lines of **HB-4B-BR**. These are two whole new products, not scattered lines.
- **How many:** 32 of 285.
- **What we did:** kept and flagged. The inbox stage "BOM not approved" (owner: NPD head) matches this.
- **Why it is safe:** the engine needs to know these products are blocked before any part question even starts.

## 11. Split deliveries (`split_delivery`)

- **What:** 389 PO lines have 2 receipts (none has more than 2).
- **What we did:** kept. Received qty is summed per PO line **by GRN date**, so "received as of X" counts only the parts that had arrived by X.

## 12. Plan lines for a product the order does not contain (`plan_without_so_line`)

- **Where:** PL-00819 to PL-00822 (Dec final plan): 4 × 200 of **CH-60-BB** for **SO-128**, but SO-128 only orders CH-75-AB.
- **What we did:** kept (it is in the factory's final plan) and flagged. There is no order price, so their value is **unknown, not 0**.
- **Cross-check:** the 12 inbox rows with an empty `value_at_risk` are exactly SO-128 / CH-60-BB, so the source system has the same gap.

## 13. Plan lines on a cancelled order (`plan_on_cancelled_so`, `plan_exceeds_so_qty`, `so_cancelled`)

- **Where:** PL-00823 to PL-00825: 3 × 100 of CH-60-AB on 28–30 Dec for **SO-113**, which is cancelled. The plan (300) is also more than the order line (250).
- **What we did:** kept and flagged. Default for the engine: do not count cancelled orders in the plan it scores, and show that it did so.
- **Caveat:** `sales_orders.status` has no date (`current_state_only`), so we cannot tell when SO-113 was cancelled. That is a small look-ahead risk in the 1 Nov back-test, documented there.

## 14. Orders due before they were created (`so_due_before_created`)

- **Where:** SO-145 (created 2026-09-07, due 2026-08-29), SO-184 (created 10-22, due 10-12).
- **What we did:** kept, and treated as due on `due_date`, i.e. late from day one. Probably a data-entry slip. We do not guess a corrected date.

## 15. Over-received PO lines (`po_line_over_received`)

- **Where:** PO-4421-1 (256 of 255), PO-4529-2, PO-4650-1, PO-4678-1, PO-4853-3, PO-5042-1, PO-5115-1.
- **How many:** 7, each **+1 unit**.
- **What we did:** kept. A one-piece over-delivery is real stock and within normal tolerance.

## 16. Unit prices and currency (`price_outlier`, `currency_price_scale`)

- **Currency check:** the brief says `unit_price` is always rupees. If USD/CNY prices had not been converted, their median would be 80× or 12× lower. The medians are INR ₹1,272, CNY-billed ₹1,309, USD-billed ₹1,321, all the same scale, so the brief holds. `currency_price_scale`: 0.
- **But:** prices for the same part vary wildly even within INR, e.g. RM-PNS-0001 from ₹26 to ₹2,381. 156 lines are more than 5× from their part's median (e.g. PO-4018-1: RM-VLV-0001 at ₹233.6 vs median ₹1,438).
- **What we did:** kept and flagged (info). **PO prices are not used to value anything.** Value at risk comes from sales-order prices, which are consistent.

## 17. Dates that only show today's state (`current_state_only`)

These matter for "as of" scoring and the back-test, not for loading:

| Column | Problem | Engine rule |
| --- | --- | --- |
| `purchase_order_lines.qty_received` | today's total | derive from `receipts` with `grn_date < as_of` (D-001: an event dated D is known from D + 1) |
| `purchase_orders.status` | today's state | use `approved_at < as_of` |
| `sales_orders.status` | no cancellation date | treat cancellation as known (documented risk) |

Every other event table carries its own date (`created_at`, `approved_at`, `grn_date`, `checked_at`, `snapshot_date`, `build_date`). The schema keeps them all.

## 18. Smaller findings (info)

- `plan_build_after_due`: 350 of 825 plan lines are scheduled after their order's due date. This is a business signal (the plan is already late), not a data error.
- `actual_on_unplanned_date`: 102 of the 281 distinct build rows (325 with the 44 repeats) happened on a day with no plan line for that order + product. So builds are matched to plan lines first-in-first-out, not by exact date (D-005); a line's units count on time if built on or before its date.
- `so_line_not_planned`: 66 of 281 order lines are in no plan (e.g. SO-102, cancelled SO-164/175/199). They are out of the Oct–Jan window, so they are not scored.
- `po_line_promised_before_approval`: 539 PO lines have a supplier promise date before the PO was approved. Approval delay eats the promise, which is a candidate score parameter.
- `rm_never_purchased`: 12 parts are on no PO. 10 are the free-stock consumables above. The other 2 (RM-BUR-BR, RM-GLS-90CV) are only used by the pending new products.
- `vendor_unused`: 8 vendors (V04, V06, V11, V14, V15, V21, V23, V32) have no POs. No impact.
- `inbox_no_po`: 105 inbox rows have no PO / vendor. All are in stage "PO not raised" (77) or "BOM not approved" (28), where no PO can exist. Expected.

## 19. Checked and clean (0 found)

These rules ran and found nothing. They stay in the loader to protect future data:

- No unreadable / missing required values (`unknown_reference`, `qty_out_of_range` and `exact_duplicate_row` are the rules that check this and the next items; all found 0).
- No unknown customer, vendor, person, product, order, PO line or receipt ids.
- Every PO line's part is in the BOM of a product on its order.
- No zero or negative quantities or prices.
- No QC dated before its GRN; QC passed + rejected = received on every check.
- No receipt before its PO was created; no PO approved before creation; no promised date before PO creation.
- No built qty above the order qty; no build for an unplanned order + product.
- No plan line outside its version's month.
- No events dated after 15 Dec.
- People in the right departments (QC by Quality, buyers in Procurement, salespeople in Sales).
- Inbox names and owners match the master data.

## 20. The inbox repeats values on every row (`inbox_value_repeated`), the biggest money trap

`value_chain_inbox` (518 rows) has one row per **part problem**. Two money columns are not per row:

| Column | Repeats per | Rows added up | Counted once | Ratio |
|---|---|---|---|---|
| `value_at_risk` | product build: (`so_id`, `fg_code`, `build_date`), 99 products | Rs 179.7 cr | **Rs 34.8 cr** | 5.2× |
| `so_value` | order (`so_id`), 46 orders | Rs 627.1 cr | **Rs 49.3 cr** | 12.7× |

- **How we know:** within each product every row has the same `value_at_risk` (and the same severity); within each order every row has the same `so_value`. The loader checks both (`inbox_value_inconsistent`, an error, found 0). A product with 9 missing parts has 9 rows with the full product value on each.
- **What we did:** kept every row and wrote two table-level `inbox_value_repeated` warnings with both sums. Every inbox total on screen (`lib/inbox/model.ts`, `totals()`) counts each product once (key `so_id|fg_code|build_date`) and each order once (key `so_id`). This is the **count-once rule**. Parts are counted per row; that is what "problems" means.
- **Value unknown:** the 12 rows of SO-128 / CH-60-BB have an empty `value_at_risk` (`inbox_missing_value_at_risk`). The product is not on its sales order, so it has no price (see `plan_without_so_line`). It is shown as "value unknown" and never counted as 0. A total that contains it says "+ 1 unknown".
- **Owners overlap:** a product can wait on parts owned by two people, so value by owner adds up to more than the total. The screen says so; customers, stages (in problems) and severities add up exactly.
- **Tests:** `tests/inbox/model.test.ts` (fixture and real data: 179.7 vs 34.8, 627.1 vs 49.3, tree and facet sums), `e2e/inbox.spec.ts` ("every total counts each product once and each order once").

### How the inbox differs from our score

The inbox is the company's own export as of 15 Dec. It is shown as it is and is not an input to the score.

- **What it lists:** every part short for a build, with the company's own severity. Our score works out how likely each build is to be on time and which part really holds it back, so a part the inbox calls critical can matter little to the score (another part is later) and the other way round.
- **What value means:** the inbox's value at risk is the whole product's value. Our score counts only the units not expected on time (Rs 17.1 cr of December's Rs 22.8 cr).
- **Which builds:** the inbox covers builds from 15 Dec to 30 Jan: 39 products from December's final plan and 60 from January's draft. Every one of its 99 products matches a plan line exactly, which is how the screen links a part to our drill-down. Our December score also counts the days already gone (7,990 units lost).
- **Stages:** the inbox's stage and days in stage are its own. Our engine reads the dated events (approval, receipts, quality checks) as known on the as-of date, so the same part can be one stage further on or behind.
