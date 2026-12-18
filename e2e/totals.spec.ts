import { expect, test } from "@playwright/test";
import { num } from "./helpers";

const COLS = ["planned", "built", "expected", "atRisk", "lost", "onTime"] as const;
type Row = Record<(typeof COLS)[number], number>;

// "Totals add up": the month row equals the sum of the day rows, and both equal the ring on screen.
for (const month of ["2026-12", "2026-11", "2027-01"]) {
  test(`${month}: month total = sum of days = the plan bar`, async ({ page }) => {
    await page.goto(`/?month=${month}&asOf=2026-12-15`);
    const table = page.getByTestId("day-table");
    await expect(table).toBeAttached();

    const toNums = (r: Record<string, string>) => Object.fromEntries(COLS.map((c) => [c, num(r[c])])) as Row;
    const rows = (await table.getByTestId("day-row").evaluateAll((trs, cols) => trs.map((tr) => Object.fromEntries(cols.map((c) => [c, tr.querySelector(`[data-col="${c}"]`)?.textContent ?? ""]))), COLS)).map(toNums);
    const total = toNums((await table.getByTestId("day-total").evaluateAll((trs, cols) => trs.map((tr) => Object.fromEntries(cols.map((c) => [c, tr.querySelector(`[data-col="${c}"]`)?.textContent ?? ""]))), COLS))[0]);
    expect(rows.length).toBeGreaterThan(10);

    // Columns: the month row is the sum of the day rows.
    for (const c of COLS) expect(rows.reduce((a, r) => a + r[c], 0), `column ${c}`).toBe(total[c]);
    // Rows: every day (and the month) splits exactly, and on time = built + expected.
    for (const r of [...rows, total]) {
      expect(r.built + r.expected + r.atRisk + r.lost).toBe(r.planned);
      expect(r.onTime).toBe(r.built + r.expected);
    }

    // UI v3: the readiness ring says the same numbers. A segment with no units is not drawn (0).
    const segs = page.getByTestId("ring-seg");
    await expect(segs.first()).toBeAttached();
    const bySeg = Object.fromEntries(
      await segs.evaluateAll((els) => els.map((e) => [e.getAttribute("data-seg"), Number(e.getAttribute("data-units"))])),
    ) as Record<string, number>;
    expect(["built", "expected", "atRisk", "lost"].map((k) => bySeg[k] ?? 0)).toEqual([total.built, total.expected, total.atRisk, total.lost]);
    expect(Object.values(bySeg).reduce((a, v) => a + v, 0)).toBe(total.planned);

    // And the headline's "about X of Y planned units" (the number in words for screen readers).
    const headline = page.locator("section[aria-labelledby=headline]");
    await expect(headline).toContainText(total.onTime.toLocaleString("en-IN"));
    await expect(headline).toContainText(total.planned.toLocaleString("en-IN"));
  });
}
