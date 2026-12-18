import { expect, test } from "@playwright/test";
import { VIEW } from "./helpers";

test("a drill-down URL opens that level, with the path above it", async ({ page }) => {
  await page.goto(`/?${VIEW}&day=2026-12-22&order=SO-168&line=PL-00516&po=PO-4785`);
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("heading", { level: 2 })).toHaveText("Purchase order PO-4785");
  const crumbs = panel.getByRole("navigation", { name: "Where you are" });
  await expect(crumbs.getByRole("link")).toHaveText(["Tue 22 Dec", "SO-168", "Chimney 90cm BLDC Black"]);
  await expect(crumbs.locator("[aria-current=location]")).toHaveText("PO-4785");
});

test("Back closes one level at a time", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  await page.getByText("Show the numbers by day").click();
  await page.getByTestId("day-table").getByRole("button", { name: "Tue 22 Dec" }).click();

  const panel = page.getByRole("dialog");
  const title = panel.getByRole("heading", { level: 2 });
  await expect(title).toHaveText("Tue 22 Dec");
  await expect(page).toHaveURL(/day=2026-12-22/);

  await panel.getByRole("button", { name: /SO-168/ }).click();
  await expect(title).toHaveText("SO-168, Kitchenworks Distributors");
  await panel.getByRole("button", { name: "Chimney 90cm BLDC Black" }).click();
  await expect(title).toHaveText("Chimney 90cm BLDC Black");
  await expect(page).toHaveURL(/line=PL-00516/);

  await page.goBack();
  await expect(title).toHaveText("SO-168, Kitchenworks Distributors");
  await expect(page).not.toHaveURL(/line=/);
  await page.goBack();
  await expect(title).toHaveText("Tue 22 Dec");
  await expect(page).not.toHaveURL(/order=/);
  await page.goBack();
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/\/\?month=2026-12&asOf=2026-12-15$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("December will build about a quarter of its plan on time.");
});

test("keyboard: focus goes into the panel, stays there, and Escape brings it back", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  await page.getByText("Show the numbers by day").click();
  const day = page.getByTestId("day-table").getByRole("button", { name: "Tue 22 Dec" });
  await day.focus();
  await page.keyboard.press("Enter");

  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("heading", { level: 2 })).toBeFocused();
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press("Tab");
    expect(await panel.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  // Enter on an order row goes one level down, and focus follows to the new title.
  await panel.getByRole("button", { name: /SO-168/ }).focus();
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("heading", { level: 2 })).toHaveText("SO-168, Kitchenworks Distributors");
  await expect(panel.getByRole("heading", { level: 2 })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(day).toBeFocused();
});
