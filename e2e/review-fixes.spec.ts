import { expect, test } from "@playwright/test";
import { VIEW, num } from "./helpers";

// Phase 5: the six fixes from the review of Phase 4.

test("1-2 the ring uses the plan's words and shows the split; lost says some were built late", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  // UI v3: the readiness ring replaces the four tiles; each segment is a button named by its numbers.
  const segs = page.getByTestId("ring-seg");
  await expect(segs).toHaveCount(4);
  await expect(segs.nth(0)).toHaveAccessibleName(/^Built on time: 2,660 units, 11% of the plan\./);
  const units = (await Promise.all((await segs.all()).map((t) => t.getAttribute("data-units")))).map((t) => num(t ?? undefined));
  expect(units.slice(1, 3)).toEqual([3490, 10810]);
  await expect(page.locator('[data-testid=ring-seg][data-seg=lost]')).toHaveAccessibleName(/Their day passed before they were built\. 630 were built late\./);
});

test("3 every cause in 'Why it's low' has an answer", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  const causes = page.getByTestId("why-low").locator("> li");
  await expect(causes).toHaveCount(3);
  for (let i = 0; i < 3; i++) await expect(causes.nth(i).locator("[data-answer]")).toBeVisible();
  // The glass PO named in the detail gets its own answer, with dates.
  const glass = page.locator('[data-cause="part:RM-GLS-75S"]');
  await expect(glass).toContainText("PO-4800");
  await expect(glass.locator("[data-answer]")).toContainText(/For SO-\d+: Approving PO-4800 .* cannot land it in time: it would be ready about \d+ \w+, and it is first needed on \d+ \w+/);
  // A step answer links to that step.
  const link = page.getByRole("link", { name: /See step \d+ in the action plan/ }).first();
  await link.click();
  await expect(page).toHaveURL(/\/actions\?.*#step-\d+$/);
});

test("4 action rows show the gain after the steps above and alone, with why", async ({ page }) => {
  await page.goto(`/actions?${VIEW}`);
  await expect(page.getByTestId("gain-note")).toContainText("a later step can be worth more than it is alone");
  const step5 = page.locator("#step-5");
  await expect(step5.locator('[data-gain="after"]')).toHaveText("+143");
  await expect(step5.locator('[data-gain="alone"]')).toHaveText("+27");
  await expect(page.locator("#step-4 [data-gain=after]")).toHaveText("+92");
});

test("5 a part nobody ordered says what the score assumes and when it would arrive", async ({ page }) => {
  await page.goto(`/?${VIEW}&line=PL-00819`);
  const first = page.getByRole("dialog").getByTestId("not-ordered").first();
  await expect(first).toHaveText(/^Not ordered\. The score assumes it is ordered today from .+: it arrives and clears quality check about \d{1,2} (Dec|Jan)\.$/);
});

test("6 long action reasons can be read in full", async ({ page }) => {
  await page.goto(`/actions?${VIEW}`);
  const more = page.getByTestId("plan-steps").getByRole("button", { name: "Show more" }).first();
  await expect(more).toBeVisible();
  await more.click();
  await expect(page.getByTestId("plan-steps").getByRole("button", { name: "Show less" }).first()).toHaveAttribute("aria-expanded", "true");
});
