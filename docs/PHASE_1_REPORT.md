# Phase 1 report: setup + data foundation

> **History:** written at the end of Phase 1; test counts and status are from that time. Docker was verified later, in Phase 6.

Status: **done, stopped before Phase 2** (no score engine, no screens).
Verified on this machine:
- `npm run db:setup` against PGlite: migrations + full seed of all 15 CSVs.
- `npm run db:check` reads the loaded data back.
- 31 Vitest tests pass; `tsc --noEmit` and ESLint are clean; `next build` succeeds.

**Not verified:** `docker compose up`. Docker is not installed on this machine (see "Unsure / decided for you").

---

## 1. Folder tree

```
destila-app/
├── app/                      Next.js App Router (scaffold page only, screens come in Phase 2)
├── components/ui/            shadcn/ui components (button for now)
├── data/                     take-home CSVs: tables/ + bonus/   (git-ignored, docker-mounted read-only)
├── docker/entrypoint.sh      container start: migrate -> seed -> next start
├── docs/
│   ├── 02_DATA_NOTES.md      every data issue: what, where, how many, action, why safe
│   └── PHASE_1_REPORT.md     this file
├── drizzle/                  generated SQL migrations (0000_init.sql) + drizzle-kit metadata
├── lib/
│   ├── db/
│   │   ├── schema.ts         Drizzle schema: 15 data tables + data_issues + load_stats
│   │   └── client.ts         connect(): node-postgres, or PGlite for pglite:// URLs
│   ├── data/                 CSV -> clean rows + issues (pure, no DB)
│   │   ├── csv.ts            read CSV keeping real line numbers
│   │   ├── parse.ts          typed parsing per column; bad required value -> row excluded + logged
│   │   ├── rules.ts          RULES rule book (55 rules) + generic dedupe / reference / range rules
│   │   ├── clean.ts          cleanAll(): the per-table pipeline and domain rules
│   │   ├── load.ts           read all 15 CSVs from DATA_DIR
│   │   ├── constants.ts      DATA_TODAY = 2026-12-15, price outlier factor
│   │   └── types.ts
│   └── utils.ts              shadcn cn()
├── scripts/
│   ├── migrate.ts            npm run db:migrate
│   ├── seed.ts               npm run db:seed  (one transaction, truncate + reload)
│   └── db-check.ts           npm run db:check (read-only sanity report)
├── tests/data/               rules.test.ts, parse.test.ts, clean.test.ts
├── docker-compose.yml        db (postgres:16-alpine) + app
├── Dockerfile                node:24-alpine, npm ci, next build
├── drizzle.config.ts · vitest.config.mts · next.config.ts · tsconfig.json (strict)
├── .env.example · .gitignore (excludes /data/, /.pglite/, .env) · .gitattributes (*.sh -> LF)
└── README.md
```

## 2. Final schema

All column names match the CSV headers (snake_case). Every table has `source_line int` (the line in the original CSV). Timestamps are `timestamp without time zone` (India local time, as in the files). Dates are `date`.

| Table | Columns (PK **bold**, → foreign key) | Notes |
| --- | --- | --- |
| customers | **customer_id**, name, segment | |
| vendors | **vendor_id**, name, country, lane `enum(Domestic, Import)` | |
| people | **person_id**, name, department, role | |
| products | **product_code**, name, type `enum(FG, RM)`, category, uom | |
| bom | **id**, fg_code→products, rm_code→products, qty_per_fg, bom_version, bom_status `enum(approved, pending)` | unique (fg_code, rm_code, bom_version) |
| sales_orders | **so_id**, customer_id→customers, created_at ts, due_date, salesperson_id→people, status `enum(confirmed, cancelled)` | status is current-state only |
| sales_order_lines | **so_line_id**, so_id→sales_orders, fg_code→products, qty, unit_price numeric(14,2) | idx (so_id, fg_code) |
| production_plan | **plan_line_id**, plan_version, plan_status `enum(final, draft)`, build_date, so_id→, fg_code→, planned_qty | idx build_date, (so_id, fg_code) |
| production_actuals | **id**, build_date, so_id→, fg_code→, built_qty | no natural key in file → surrogate id |
| purchase_orders | **po_id**, vendor_id→, buyer_id→people, so_id→, created_at ts, approved_at ts NULL, currency `enum(INR, CNY, USD)`, status `enum(approved, draft)` | approved_at NULL = not approved |
| purchase_order_lines | **po_line_id**, po_id→, rm_code→products, qty, unit_price numeric(14,2), promised_date, qty_received | qty_received = today's total |
| receipts | **receipt_id**, po_line_id→, gate_date NULL, grn_date, qty | grn_date = arrival date used |
| quality_checks | **receipt_id**→receipts, checked_at ts, qty_passed, qty_rejected, checked_by→people | only qty_passed is usable |
| inventory_snapshots | **id**, snapshot_date, rm_code→, so_id→ NULL, qty_usable | unique (snapshot_date, rm_code, so_id) NULLS NOT DISTINCT; so_id NULL = free stock |
| value_chain_inbox | **id**, customer, so_id→, so_due_date, so_value, fg_code→, fg_name, build_date, planned_qty, value_at_risk NULL, rm_code→, rm_name, qty_needed, qty_usable, stage `enum(7 stages)`, owner, days_in_stage, root_cause, severity `enum(Critical, Warning, Watch)`, vendor NULL, po_id→ NULL | bonus |
| **data_issues** | **id**, table_name, row_ref NULL, issue_type, severity `enum(info, warning, error)`, details, action_taken | row_ref NULL = table-level finding |
| **load_stats** | **table_name**, source_file, rows_in_file, rows_loaded, rows_excluded, loaded_at | reconciles file vs DB |

"As of" readiness is possible because every event keeps its date: PO `created_at` / `approved_at`, receipt `grn_date`, QC `checked_at`, inventory `snapshot_date`, actual `build_date`. The two current-state-only columns (`qty_received`, `status`) are documented with the dated column the engine must use instead.

## 3. Data issues found

Severity: `error` = row excluded, `warning` = kept but suspicious, `info` = kept, expected or documented. Full detail is in [02_DATA_NOTES.md](02_DATA_NOTES.md).

| Issue type | Table | Count | Action |
| --- | --- | ---: | --- |
| exact_duplicate_row | production_actuals | 44 | excluded extra copies, first kept (Nov built 14,670 → 12,210). **Reversed in Phase 2:** now `suspected_duplicate_build`, kept and marked (DECISIONS D-002) |
| duplicate_key | purchase_order_lines | 5 | excluded identical repeated ids (last 5 lines of file) |
| receipt_missing_gate_date | receipts | 346 | kept, gate_date NULL; grn_date used |
| receipt_gate_after_grn | receipts | 6 | gate_date set NULL (original value in the issue) |
| receipt_before_po_approval | receipts | 104 | kept, flagged |
| receipt_on_unapproved_po | receipts | 8 | kept, flagged |
| receipt_without_qc | receipts | 24 | kept; received but not usable (all booked in 12–14 Dec) |
| receipt_id_gap | receipts | 9 | logged; explains 2,205 / 2,181 in the brief vs 2,196 / 2,172 in the files |
| split_delivery | receipts | 1 (389 PO lines) | kept; summed per line by GRN date |
| po_not_approved | purchase_orders | 65 | kept, approved_at NULL = not approved |
| po_line_over_received | purchase_order_lines | 7 | kept (+1 unit each) |
| price_outlier | purchase_order_lines | 156 | kept; PO prices not used for value |
| po_line_promised_before_approval | purchase_order_lines | 1 (539 lines) | kept; score signal |
| current_state_only | PO, PO lines, sales orders | 3 | documented which dated column to use |
| bom_pending | bom | 32 | kept, flagged (all of CH-90-BC and HB-4B-BR) |
| plan_without_so_line | production_plan | 4 | kept; value unknown (SO-128 / CH-60-BB) |
| plan_on_cancelled_so | production_plan | 3 | kept, flagged (SO-113) |
| plan_exceeds_so_qty | production_plan | 1 | kept, flagged (SO-113: 300 planned vs 250 ordered) |
| plan_build_after_due | production_plan | 1 (350 lines) | kept; business signal |
| actual_on_unplanned_date | production_actuals | 1 (102 builds) | kept; back-test per order + product per month |
| so_line_not_planned | sales_order_lines | 1 (66 lines) | kept; outside the planning window |
| so_cancelled | sales_orders | 5 | kept, flagged |
| so_due_before_created | sales_orders | 2 | kept (SO-145, SO-184) |
| free_stock | inventory_snapshots | 1 (120 rows) | kept, so_id NULL = free stock |
| rm_never_purchased | products | 12 | kept, flagged |
| vendor_unused | vendors | 8 | kept |
| inbox_missing_value_at_risk | value_chain_inbox | 12 | kept, NULL (shown as unknown) |
| inbox_no_po | value_chain_inbox | 1 (105 rows) | kept; expected for "PO not raised" / "BOM not approved" |
| **Total** | | **863** | 49 rows excluded, 6 values changed, the rest flagged |

Rules that ran and found **0** (they stay in the loader): invalid_value, conflicting_duplicate_key, unknown_reference, qty_out_of_range, price_not_positive, dated_after_today, product_type_mismatch, fg_without_bom, so_without_lines, so_line_duplicate_product, plan_month_mismatch, actual_without_plan, actual_exceeds_so_qty, po_approval_status_mismatch, po_approved_before_created, po_without_lines, po_line_promised_before_created, po_line_received_mismatch, po_line_rm_not_in_so_bom, currency_price_scale, receipt_before_po_created, qc_qty_mismatch, qc_before_grn, person_role_mismatch, inbox_name_mismatch, inbox_owner_unknown, inbox_need_already_covered.

## 4. Row counts before and after cleaning

| Table | In file | Loaded | Excluded |
| --- | ---: | ---: | ---: |
| customers | 7 | 7 | 0 |
| vendors | 32 | 32 | 0 |
| people | 18 | 18 | 0 |
| products | 90 | 90 | 0 |
| bom | 285 | 285 | 0 |
| sales_orders | 132 | 132 | 0 |
| sales_order_lines | 281 | 281 | 0 |
| production_plan | 825 | 825 | 0 |
| production_actuals | 325 | **281** | 44 |
| purchase_orders | 1,558 | 1,558 | 0 |
| purchase_order_lines | 2,164 | **2,159** | 5 |
| receipts | 2,196 | 2,196 | 0 |
| quality_checks | 2,172 | 2,172 | 0 |
| inventory_snapshots | 14,512 | 14,512 | 0 |
| value_chain_inbox (bonus) | 518 | 518 | 0 |
| **data_issues** | | 863 | |

Reference numbers for Phase 2 (from `npm run db:check`):

| Month | Final plan qty | Built (clean) |
| --- | ---: | ---: |
| Oct | 17,050 | 7,800 |
| Nov | 21,800 | 12,210 |
| Dec (to 14th) | 25,250 | 5,350 |
| Jan (draft v1) | 23,400 | – |

## 5. How to run

**Docker** (put the pack's `data/` folder in the project root first):

```bash
docker compose up --build          # Postgres 16 + migrate + seed + app on http://localhost:3000
DB_PORT=5433 APP_PORT=3001 docker compose up --build   # if the default ports are taken
docker compose down -v             # stop and delete the database volume
```

**Without Docker**, with a local Postgres:

```bash
npm install
cp .env.example .env               # DATABASE_URL=postgres://destila:destila@localhost:5432/destila
npm run db:setup                   # = db:migrate + db:seed
npm run db:check                   # optional: print what was loaded
npm run dev
```

**Without Docker and without Postgres** (PGlite, as used for verification here):

```bash
npm install
echo DATABASE_URL=pglite://./.pglite > .env
npm run db:setup
```

**Tests and checks:**

```bash
npm test                           # 31 tests (the real-data tests need data/)
npm run typecheck
npm run lint
```

## 6. Unsure about, or decided on your behalf

1. **Docker is not installed on this machine, so `docker compose up` has not been run.** I did not install Docker Desktop (a system install). What I verified instead:
   - the same migrations + seed run end to end on PGlite (real Postgres SQL compiled to WASM);
   - `next build` passes;
   - the lockfile contains the Linux/musl native binaries that `npm ci` needs in `node:24-alpine`.

   The first real `docker compose up` is the remaining risk.
2. **PGlite** (`@electric-sql/pglite`, npm, dev dependency) was added as a no-Docker fallback. `DATABASE_URL=pglite://…` switches the driver. Postgres in Docker stays the main path.
3. **`postgres:16-alpine`** rather than `postgres:16`: same major version, smaller image.
4. **(Reversed in Phase 2, see DECISIONS D-002.)** **Exact duplicate builds are treated as double entry.** The file has no batch id, so this is a judgement call. It moves November from 14,670 to 12,210 built. Different-qty builds on the same day are kept.
5. **Impossible gate dates are set to NULL**, not swapped with GRN. GRN is the date we trust.
6. **Cancelled SO-113 and SO-128's unordered CH-60-BB plan lines are kept in the DB.** Whether the score counts them is a Phase 2 decision. My default: exclude cancelled orders; count SO-128 / CH-60-BB with value "unknown".
7. **Seed on every container start** (`SEED_ON_START=true`): it is idempotent and makes `docker compose up` always reflect the CSVs. Set it to `false` to skip.
8. **Table-level issues** (e.g. "120 free-stock rows") are one `data_issues` row with `row_ref NULL`, so the table is not flooded. Per-row issues are used whenever a row is suspicious.
9. **Price outliers use a 5× factor**, and are info only, because PO prices are not used for any value.
10. **Dependencies:**
    - `@types/node` was bumped from ^20 to ^24 (Vitest 5 requires ≥22; matches Node 24).
    - The current shadcn CLI initialised the **"base-nova" style on Base UI** (`@base-ui/react`) and the `cn` package (shadcn's own replacement for clsx + tailwind-merge), not the older Radix style. If you want Radix primitives, say so before Phase 2 adds components.
11. **Next 16 scaffold defaults:** `cacheComponents` and `partialPrefetching` are on in `next.config.ts`. Pages that read the DB in Phase 2 will need to be marked dynamic.
12. **The default Next.js landing page is still in `app/page.tsx`**, since no screens were in scope.
13. **Git:** the repo is initialised with nothing committed yet, so you can review first. `data/`, `.pglite/` and `.env` are git-ignored (verified with `git check-ignore`).
