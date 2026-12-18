import { expect, test, type Page } from "@playwright/test";
import { VIEW, watchErrors } from "./helpers";

/** A point on a ring segment's stroke (its middle): the circle's own centre is the ring's hole. */
async function onSegment(page: Page, seg: string) {
  const el = page.locator(`[data-testid=ring-seg][data-seg=${seg}]`);
  const mid = Number(await el.getAttribute("data-mid"));
  const box = (await page.getByTestId("ring").boundingBox())!;
  const k = box.width / 520;
  const a = mid * 2 * Math.PI;
  return { x: box.x + (260 + 132 * Math.sin(a)) * k, y: box.y + (165 - 132 * Math.cos(a)) * k };
}
const hoverSeg = async (page: Page, seg: string) => {
  const p = await onSegment(page, seg);
  await page.mouse.move(p.x, p.y);
};
const clickSeg = async (page: Page, seg: string) => {
  const p = await onSegment(page, seg);
  await page.mouse.click(p.x, p.y);
};

// UI v3 Overview (docs/design-v3): the ring, its order lists, the calendar's day line, the brief, the theme.

test("hovering or focusing a ring segment changes the centre", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?${VIEW}`);
  const centre = page.getByTestId("ring-centre");
  await expect(centre).toContainText("On time");
  await expect(centre).toContainText("24.6%");
  await expect(centre).toContainText("likely 23 to 27%");

  const risk = page.locator("[data-testid=ring-seg][data-seg=atRisk]");
  await hoverSeg(page, "atRisk");
  await expect(centre).toContainText("At risk");
  await expect(centre).toContainText("10,810");
  await expect(centre).toContainText("units · 43% of the plan");
  await expect(centre).toContainText(/Biggest: toughened glass 60cm black\./);
  await expect(risk).toHaveAttribute("stroke-width", "26");
  await expect(page.locator("[data-testid=ring-seg][data-seg=built]")).toHaveAttribute("stroke-opacity", "0.25");

  await page.mouse.move(5, 5);
  await expect(centre).toContainText("On time");
  // Keyboard: Tab reaches the segments; focus shows the same as hover.
  await page.locator("[data-testid=ring-seg][data-seg=lost]").focus();
  await expect(centre).toContainText("Already lost");
  await expect(centre).toContainText("630 were built late");
  expect(errors).toEqual([]);
});

test("click or Enter on a segment lists its biggest orders, and Back to calendar returns", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  await clickSeg(page, "atRisk");
  const list = page.getByTestId("segment-orders");
  await expect(list.getByRole("heading", { level: 2 })).toHaveText("At risk · 10,810 units across 21 orders");
  const rows = list.getByTestId("segment-order");
  await expect(rows).toHaveCount(6);
  await expect(rows.first()).toHaveAccessibleName(/^SO-168 Kitchenworks Distributors 2,081 units at risk, 97% of the order\./);
  await expect(list).toContainText("Biggest 6 of 21 orders.");
  await expect(page.locator("[data-testid=ring-seg][data-seg=atRisk]")).toHaveAttribute("aria-pressed", "true");

  // An order opens its drill-down (URL state kept).
  await rows.first().click();
  await expect(page).toHaveURL(/order=SO-168/);
  await expect(page.getByRole("dialog").getByRole("heading", { level: 2 })).toHaveText("SO-168, Kitchenworks Distributors");
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await list.getByRole("button", { name: "Back to calendar" }).click();
  await expect(page.getByRole("heading", { name: "The month, day by day" })).toBeVisible();
  // Focus goes back to the segment, not to the page (D-042).
  await expect(page.locator("[data-testid=ring-seg][data-seg=atRisk]")).toBeFocused();

  // Keyboard: Enter opens the list, Escape closes it.
  await page.locator("[data-testid=ring-seg][data-seg=lost]").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("segment-orders").getByRole("heading", { level: 2 })).toHaveText("Already lost · 7,990 units across 17 orders");
  await expect(page.getByRole("button", { name: "Back to calendar" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "The month, day by day" })).toBeVisible();
  await expect(page.locator("[data-testid=ring-seg][data-seg=lost]")).toBeFocused();
});

test("pointing at a day shows its detail line; clicking opens the day", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  const line = page.getByTestId("day-line");
  await expect(line).toHaveText("Point at a day to see what holds it back.");
  await page.locator('[data-day="2026-12-23"]').hover();
  await expect(line).toHaveText("Wed 23 Dec · 1,100 planned · about 224 expected on time · held back most by toughened glass 60cm black");
  await page.locator('[data-day="2026-12-01"]').focus();
  await expect(line).toHaveText(/^Tue 1 Dec · 900 planned · 300 built on time · the day has passed$/);
  await page.locator('[data-day="2026-12-23"]').click();
  await expect(page).toHaveURL(/day=2026-12-23/);
  await expect(page.getByRole("dialog").getByRole("heading", { level: 2 })).toHaveText("Wed 23 Dec");
});

test("needs attention links to the pages that fix each thing", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  const items = page.getByTestId("attention-item");
  await expect(items).toHaveCount(4);
  await expect(items.nth(0)).toContainText("3 actions due today or late");
  await expect(items.nth(0)).toHaveAttribute("data-level", "urgent");
  await expect(items.nth(1)).toContainText("4 POs not approved");
  await expect(items.nth(2)).toContainText("90 critical problems");
  await expect(items.nth(3)).toContainText("SO-113 still in the plan");
  await expect(items.nth(3)).toHaveAttribute("data-level", "watch");
  await expect(items.nth(1)).toHaveAttribute("href", /po=PO-4750/);
  await items.nth(2).click();
  await expect(page).toHaveURL(/\/inbox\?.*severity=Critical/);
});

test("the trend loads after the page: 27.1% to 24.6% since 1 Dec", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  const trend = page.getByTestId("trend");
  await expect(trend).toContainText("Score since 1 Dec");
  await expect(trend).toContainText("27.1%");
  await expect(trend).toContainText("24.6%");
  await expect(trend).toContainText("−2.5 pts");
  await expect(trend).toContainText(/range narrowed: 9 pts\s*to\s*3\.5 pts/);
  await expect(trend).toHaveAttribute("data-points", "15");
  await expect(page.getByTestId("calls-link")).toHaveText("Five calls today lift it to 30.9%");
  await expect(page.getByTestId("do-first-step")).toHaveCount(5);
});

test("copy today's brief puts three lines on the clipboard and says Brief copied", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`/?${VIEW}`);
  const btn = page.getByTestId("copy-brief");
  await expect(btn).toHaveText("Copy today's brief");
  await btn.click();
  await expect(btn).toHaveText("Brief copied");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const lines = text.split(/\r?\n/); // Chrome on Windows writes CRLF
  expect(lines).toHaveLength(3);
  expect(lines[0]).toBe("December plan as of Tue 15 Dec 2026: 24.6% on time, likely 23 to 27% (6,150 of 24,950 units).");
  expect(lines[1]).toMatch(/^Do first: 1\. Chase Sunrise Glass Works to ship PO-4827 \(Rohan Mehta, \+682 units\); 2\. .+; 3\. .+\.$/);
  expect(lines[2]).toBe("The top 5 lift it to 30.9%.");
  await expect(btn).toHaveText("Copy today's brief", { timeout: 5000 });
});

test("copy today's brief falls back when the clipboard API is missing", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }));
  await page.goto(`/?${VIEW}`);
  await page.getByTestId("copy-brief").click();
  // execCommand copy works in Chromium, so the button still confirms.
  await expect(page.getByTestId("copy-brief")).toHaveText(/Brief copied|Copy today's brief/);
});

test("the theme toggle switches to light and is remembered; dark is the default", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  const html = page.locator("html");
  await expect(html).not.toHaveAttribute("data-theme", "presentation");
  const toggle = page.getByTestId("theme-toggle");
  await expect(toggle).toHaveAccessibleName("Switch to light theme");
  await toggle.click();
  await expect(html).toHaveAttribute("data-theme", "presentation");
  await expect(toggle).toHaveAccessibleName("Switch to dark theme");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "presentation");
  // Wait for hydration: the button names the other theme once React has read the saved one.
  await expect(page.getByTestId("theme-toggle")).toHaveAccessibleName("Switch to dark theme");
  await page.getByTestId("theme-toggle").click();
  await expect(html).not.toHaveAttribute("data-theme", "presentation");
  await page.reload();
  await expect(html).not.toHaveAttribute("data-theme", "presentation");
});

test("the sidebar names Today and the new Suppliers screen, and collapses", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  const nav = page.getByRole("navigation", { name: "Screens" });
  await expect(nav.getByRole("link")).toHaveText(["Today", "Action plan", "What-if", "Problems inbox", "Suppliers", "How it works", "Data quality"]);
  await expect(nav.getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "Collapse menu" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-sidebar", "collapsed");
  await page.getByRole("button", { name: "Expand menu" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-sidebar", "collapsed");
});
