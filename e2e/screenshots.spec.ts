import { expect, test, type Page } from "@playwright/test";
import { VIEW } from "./helpers";

// The seven screenshots in docs/screenshots/, at 1440x900. Reduced motion so numbers are final.
test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: "reduce" } });
const shot = (name: string) => ({ path: `docs/screenshots/${name}.png` });
// After the network is quiet, give hydration a moment to put the plan bar and charts in their final state.
const settle = async (page: Page) => {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo(0, 0));
};

test("01 month overview", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await settle(page);
  await page.screenshot(shot("01-month-overview"));
});

test("02 drill-down: parts and their POs", async ({ page }) => {
  await page.goto(`/?${VIEW}&day=2026-12-22&order=SO-167&line=PL-00508`);
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("link", { name: "PO-4858" }).first()).toBeVisible();
  await settle(page);
  await page.screenshot(shot("02-drilldown-parts-po"));
});

test("03 action plan", async ({ page }) => {
  await page.goto(`/actions?${VIEW}`);
  await expect(page.getByTestId("plan-steps")).toBeVisible();
  await settle(page);
  await page.screenshot(shot("03-action-plan"));
});

test("04 what-if", async ({ page }) => {
  await page.goto(`/what-if?${VIEW}&kind=arrives&po=PO-4827&date=2026-12-18`);
  await page.getByRole("button", { name: "Work out the new score" }).click();
  await expect(page.getByTestId("whatif-result")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/would be at/);
  await settle(page);
  await page.screenshot(shot("04-what-if"));
});

test("05 how the score works", async ({ page }) => {
  await page.goto(`/how-it-works?${VIEW}`);
  await expect(page.getByTestId("backtest-table")).toBeAttached();
  await settle(page);
  await page.screenshot(shot("05-how-the-score-works"));
});

test("06 problems inbox: overview", async ({ page }) => {
  await page.goto(`/inbox?${VIEW}`);
  await expect(page.getByTestId("bars-stage")).toBeVisible();
  await settle(page);
  await page.screenshot(shot("06-inbox-overview"));
});

test("07 problems inbox: my work", async ({ page }) => {
  await page.goto(`/inbox?${VIEW}&mode=work&owner=Rohan+Mehta`);
  await expect(page.getByTestId("call-first")).toBeVisible();
  await settle(page);
  await page.screenshot(shot("07-inbox-my-work"));
});
