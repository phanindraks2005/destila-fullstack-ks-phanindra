import { expect, test } from "@playwright/test";
import { num } from "./helpers";

const COLS = ["planned", "built", "expected", "atRisk", "lost", "onTime"] as const;
type Row = Record<(typeof COLS)[number], number>;

// "Totals add up": the month row equals the sum of the day rows, and both equal the plan bar on screen.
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

    // The plan bar at the top says the same numbers (its label and its legend).
    const bar = page.getByRole("img", { name: /planned units: built on time/ }).first();
    const label = (await bar.getAttribute("aria-label")) ?? "";
    const m = label.match(/([\d,]+) planned units: built on time ([\d,]+), expected on time ([\d,]+), at risk ([\d,]+), already lost ([\d,]+)/);
    expect(m, label).not.toBeNull();
    expect([m![1], m![2], m![3], m![4], m![5]].map(num)).toEqual([total.planned, total.built, total.expected, total.atRisk, total.lost]);

    // UI v2: the four tiles under the headline replace the bar's legend.
    const tiles = page.getByTestId("kpi");
    await expect(tiles).toHaveCount(4);
    const legendValues = (await Promise.all((await tiles.all()).map((t) => t.getAttribute("data-units")))).map((t) => num(t ?? undefined));
    expect(legendValues).toEqual([total.built, total.expected, total.atRisk, total.lost]);

    // And the headline's "about X of Y planned units" (the number in words for screen readers).
    const headline = page.locator("section[aria-labelledby=headline]");
    await expect(headline).toContainText(total.onTime.toLocaleString("en-IN"));
    await expect(headline).toContainText(total.planned.toLocaleString("en-IN"));
  });
}
