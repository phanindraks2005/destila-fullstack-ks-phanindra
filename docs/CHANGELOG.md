# Changelog

## Phase 2: score engine (no screens yet)

**New: the score.**
- `lib/engine/` works out, for any date and month, how many units of the month's final plan will be built on time. It reports units and ₹, a P10–P90 range, and a breakdown by day, order, product and customer.
- It looks only at what was known on that date.
- It is plain TypeScript with no database inside, so it can be tested on small made-up factories.

**New: how it thinks.**
- Stock is rebuilt from receipts and builds, which fills holes in the inventory snapshots.
- Supplier lateness is learned per supplier from history, including the orders still open, and pulled toward similar suppliers when a supplier has little history.
- A PO that is already very late is treated as one that is likely to stay late.
- Unapproved POs, split deliveries, quality-check time and rejections are all simulated, 500 times.

**New: reasons.** Every plan line says in plain English why it is short, e.g. *"Toughened glass 75cm silver: PO-4827 from Sunrise Glass Works was promised 7 Oct (69 days overdue), this supplier is usually 16 days late."*

**New: the chase list.**
- Actions (chase supplier, approve PO, order missing parts, clear QC, approve BOM) are ranked by how many extra units each would get built on time.
- Each action has an owner, a "needed by" date, an "act by" date and a reason.

**New: what-if.** "If this part arrives on 18 Dec", "if this PO's promise moves", "if this PO is approved", "if this receipt clears QC", "if this BOM is approved": it gives the new score and the change.

**New: API and command line.**
- `GET /api/score`, `GET /api/plan-line/:id`, `GET /api/chase`, `POST /api/what-if`.
- `npm run score -- --asOf 2026-12-15 --month 2026-12`.

**Changed: repeated build rows now count.**
- Phase 1 removed 44 production rows that repeat an earlier row.
- The stock records show their parts were used, so they are now kept, marked `suspected_duplicate`, and counted (switchable).
- November built is 14,670, not 12,210. Both are shown.
- New migration `0001`; re-run `npm run db:setup`.

**Changed: `npm run db:check`** shows built quantities with and without the suspected duplicates.

**Docs.** [01_PARAMETERS.md](01_PARAMETERS.md) (every number), [DECISIONS.md](DECISIONS.md) (D-001 to D-024), [PHASE_2_REPORT.md](PHASE_2_REPORT.md), and `CLAUDE.md` at the root.

**Tests.** 55 tests: 31 from Phase 1, 20 engine fixture tests and a 4-test golden run on the real data.

## Phase 1: project setup and data foundation

Next.js 16 app, Postgres 16 in Docker (PGlite fallback), Drizzle schema for all 15 CSVs, a loader that cleans the data and logs 863 issues to `data_issues`, and the data notes. See [PHASE_1_REPORT.md](PHASE_1_REPORT.md).
