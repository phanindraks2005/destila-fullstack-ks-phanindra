import { expect, test } from "@playwright/test";
import { VIEW, expectNoErrorState, watchErrors } from "./helpers";

// One smoke test per screen: it loads, its one big sentence is right, nothing errors.
const SCREENS = [
  { name: "Month overview", path: `/?${VIEW}`, h1: "December will build about a quarter of its plan on time." },
  { name: "Month overview, January draft", path: "/?month=2027-01&asOf=2026-12-15", h1: /^January's draft plan: about .+ of it could be built on time\.$/ },
  { name: "Action plan", path: `/actions?${VIEW}`, h1: "Do these 5: December goes from 24.6% to 30.9%." },
  { name: "What-if", path: `/what-if?${VIEW}`, h1: "What if something changes? December is at 24.6% today." },
  { name: "How the score works", path: `/how-it-works?${VIEW}`, h1: "On 1 Nov the score said 35.9% of November would be built on time. 34.4% was." },
  { name: "Problems inbox", path: `/inbox?${VIEW}`, h1: "Products worth ₹34.8 crore are waiting on 518 part problems." },
  { name: "Problems inbox, my work", path: `/inbox?${VIEW}&mode=work&owner=Kavya+Nair`, h1: /^Kavya Nair: 98 problems holding up products worth ₹[\d.]+ crore\. Call .+ first\.$/ },
  { name: "Suppliers (placeholder)", path: `/suppliers?${VIEW}`, h1: "Supplier scorecards are coming next." },
  { name: "Data quality", path: `/data-quality?${VIEW}`, h1: "865 data problems found and handled. Nothing was changed silently." },
];

for (const s of SCREENS) {
  test(`${s.name} loads with its headline`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(s.path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(s.h1);
    await expectNoErrorState(page);
    // Plain words only (D-035): no statistics vocabulary anywhere on the screen.
    await expect(page.locator("body")).not.toContainText(/\bP10\b|\bP90\b|Monte Carlo|survival|binding|quantile|Kaplan/i);
    expect(errors).toEqual([]);
  });
}

test("the January draft asks what to start now", async ({ page }) => {
  await page.goto("/?month=2027-01&asOf=2026-12-15");
  await expect(page.getByRole("heading", { name: "What should we start now?" })).toBeVisible();
});

test("an unknown page says so in plain words", async ({ page }) => {
  await page.goto("/no-such-screen");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("There is no screen at this address");
  await expect(page.locator("body")).not.toContainText(/stack|at Object\.|TypeError/);
});
