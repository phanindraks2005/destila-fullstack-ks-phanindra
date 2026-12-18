import { expect, test, type Locator, type Page } from "@playwright/test";
import { VIEW, expectNoErrorState, num, watchErrors } from "./helpers";

// The Problems inbox (Phase 5): totals counted once, filters, search, expand / collapse,
// URL state, the two modes, and the link into our own score's drill-down.

const INBOX = `/inbox?${VIEW}`;
const ALL_PARTS = 518;
const raw = async (l: Locator, attr = "data-value") => Number(await l.getAttribute(attr));
const sumAttr = async (l: Locator, attr = "data-value") => (await l.evaluateAll((els, a) => els.map((e) => Number(e.getAttribute(a) ?? 0)), attr)).reduce((a, v) => a + v, 0);
/** Open the inbox and wait until it is drawn and hydrated (its bars and filters are buttons). */
const open = async (page: Page, url = INBOX) => {
  await page.goto(url);
  await expect(page.getByTestId("inbox-count")).toBeVisible();
  await page.waitForLoadState("networkidle");
};
const shownCount = async (page: Page) => num((await page.getByTestId("inbox-count").textContent())?.match(/Showing ([\d,]+)/)?.[1]);

test("loads with one sentence, and handles the repeated values visibly", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("₹34.8 crore of products are waiting on 518 part problems.");
  await expectNoErrorState(page);
  // Answer first: where most are stuck, worked out from the data (UI v3 part 2, D-074).
  await expect(page.getByTestId("inbox-sub")).toHaveText("The biggest share is stuck after the supplier: 181 parts arrived short or were rejected. 90 problems are critical.");
  await expect(page.getByTestId("inbox-facts")).toContainText("99 products on 46 orders for 6 customers; those orders are worth ₹49.3 crore in all.");
  await expect(page.getByTestId("inbox-facts")).toContainText("value unknown, not counted as ₹0");
  // The naive sums are on screen, named as what NOT to add up.
  await expect(page.getByTestId("count-once-note")).toContainText("₹179.7 crore at risk and ₹627.1 crore of orders");
  await expect(page.getByTestId("export-note")).toContainText("company’s own export");
  await expect(page.locator("body")).not.toContainText(/\bP10\b|\bP90\b|Monte Carlo|survival|binding|quantile|Kaplan/i);
  expect(errors).toEqual([]);
});

test("every total counts each product once and each order once", async ({ page }) => {
  await open(page);
  const big = page.getByTestId("inbox-big");
  const total = await raw(big);
  expect(total / 1e7).toBeCloseTo(34.8, 1);
  expect((await raw(big, "data-order-value")) / 1e7).toBeCloseTo(49.3, 1);

  // Customers add up (a product has one customer); stages and severities add up in problems.
  expect(await sumAttr(page.getByTestId("bars-customer").getByRole("button"))).toBeCloseTo(total, 0);
  expect(await sumAttr(page.getByTestId("bars-severity").getByRole("button"))).toBeCloseTo(total, 0);
  for (const id of ["bars-stage", "bars-severity", "bars-customer", "bars-owner"]) expect(await sumAttr(page.getByTestId(id).getByRole("button"), "data-parts")).toBe(ALL_PARTS);
  // Owners overlap (a product can wait on two people), and the screen says so.
  expect(await sumAttr(page.getByTestId("bars-owner").getByRole("button"))).toBeGreaterThan(total);
  await expect(page.locator("section[aria-labelledby=by-owner]")).toContainText("add up to more than the total");

  // The list: customers = total, and with everything open, orders = their customer, products = their order.
  const tree = page.getByTestId("inbox-tree");
  expect(await sumAttr(tree.locator("tr[data-level=customer]"))).toBeCloseTo(total, 0);
  await page.getByRole("button", { name: "Expand all" }).click();
  expect(await tree.locator("tr[data-level=part]").count()).toBe(ALL_PARTS);
  expect(await sumAttr(tree.locator("tr[data-level=order]"))).toBeCloseTo(total, 0);
  expect(await sumAttr(tree.locator("tr[data-level=order]"), "data-order-value")).toBeCloseTo(await raw(big, "data-order-value"), 0);
  expect(await sumAttr(tree.locator("tr[data-level=product]"))).toBeCloseTo(total, 0); // the unknown one has no data-value
  expect(await tree.locator("tr[data-level=product]").count()).toBe(99);
  await expect(tree.locator("tr[data-level=product]", { hasText: "value unknown" })).toHaveCount(1);
});

test("a stage bar filters the list; the counts and the URL follow; the chip removes it", async ({ page }) => {
  await open(page);
  const ownersBefore = await sumAttr(page.getByTestId("bars-owner").getByRole("button"), "data-parts");
  const stage = page.getByTestId("bars-stage").getByRole("button", { name: /^Received short or rejected\s*: 181 problems/ });
  await stage.click();
  await expect(stage).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/stage=Received%2C\+short/);
  await expect(page.getByTestId("inbox-count")).toContainText("Showing 181 of 518");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^With these filters: ₹[\d.]+ (crore|lakh) of products are waiting on 181 part problems\.$/);
  // Owners now count only that stage's problems.
  expect(await sumAttr(page.getByTestId("bars-owner").getByRole("button"), "data-parts")).toBe(181);
  expect(ownersBefore).toBe(ALL_PARTS);
  // The headline value is the filtered products, each once.
  expect(await raw(page.getByTestId("inbox-big"))).toBeCloseTo(await sumAttr(page.getByTestId("inbox-tree").locator("tr[data-level=customer]")), 0);

  const chip = page.getByRole("button", { name: "Remove filter Stage: Received, short" });
  await chip.click();
  await expect(page.getByTestId("inbox-count")).toContainText(`Showing ${ALL_PARTS} of ${ALL_PARTS}`);
  await expect(page).not.toHaveURL(/stage=/);
  await expect(page.getByTestId("inbox-search")).toBeFocused(); // focus does not fall to the page
});

test("multi-select filters live in the URL: a shared link opens the same view, Back undoes one", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: /^Owner filter/ }).click();
  await page.getByRole("checkbox", { name: /Kavya Nair/ }).check();
  await page.getByRole("checkbox", { name: /Arjun Bhatia/ }).check();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/owner=Kavya\+Nair&owner=Arjun\+Bhatia/);
  const n = await shownCount(page);
  expect(n).toBe(98 + 119);
  await page.getByRole("button", { name: /^Severity filter/ }).click();
  await page.getByRole("checkbox", { name: /Critical/ }).check();
  await page.keyboard.press("Escape");
  const critical = await shownCount(page);
  expect(critical).toBeLessThan(n);

  await open(page, page.url()); // a shared link
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("inbox-count")).toContainText(`Showing ${critical} of`);
  await expect(page.getByRole("list", { name: "Active filters" }).getByRole("button")).toHaveCount(3);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByTestId("inbox-count")).toContainText(`Showing ${ALL_PARTS} of`);
  await page.goBack(); // Clear all is one step: Back brings the filters back
  await expect(page.getByTestId("inbox-count")).toContainText(`Showing ${critical} of`);
});

test("search finds a PO, opens the list to it, and links the part to our December score", async ({ page }) => {
  await open(page);
  await page.waitForLoadState("networkidle"); // type only once the page is interactive
  await page.getByTestId("inbox-search").fill("PO-4827");
  await expect(page).toHaveURL(/q=PO-4827/);
  await expect(page.getByTestId("inbox-count")).not.toContainText(`Showing ${ALL_PARTS} of`);
  const n = await shownCount(page);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(10);
  const parts = page.getByTestId("inbox-tree").locator("tr[data-level=part]");
  await expect(parts).toHaveCount(n); // a small result opens fully
  await expect(parts.first()).toContainText("PO-4827");

  // Expand / collapse
  await page.getByRole("button", { name: "Collapse all" }).click();
  await expect(parts).toHaveCount(0);
  const customer = page.getByTestId("inbox-tree").locator("tr[data-level=customer] button[aria-expanded]").first();
  await customer.focus();
  await page.keyboard.press("ArrowRight");
  await expect(customer).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(customer).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: "Expand all" }).click();
  await expect(parts).toHaveCount(n);

  // Into our own score: the drill-down opens at that product, pointing at the part.
  const link = parts.first().getByRole("link", { name: "This part in our score" });
  const href = await link.getAttribute("href");
  expect(href).toMatch(/^\/\?month=2026-12&asOf=2026-12-15&line=PL-\d+&part=RM-/);
  await link.click();
  const panel = page.getByRole("dialog");
  await expect(panel.locator("tr[data-pointed]")).toBeVisible();
  await expect(panel.locator("tr[data-pointed]")).toContainText("The part from the problems inbox");
});

test("My work: one person's problems, most urgent first, and who to call first", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "My work" }).click();
  await expect(page).toHaveURL(/mode=work/);
  await page.getByTestId("owner-picker").getByRole("button", { name: /Rohan Mehta/ }).click();
  await expect(page).toHaveURL(/mode=work&owner=Rohan\+Mehta/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^137 problems wait on you\. 20 are critical\.\s*Call .+ first\.$/);
  await expect(page.getByTestId("inbox-sub")).toHaveText(/^They hold up ₹[\d.]+ crore of products: 74 products on 38 orders\./);

  const calls = page.getByTestId("call-first").locator("> li");
  await expect(calls).toHaveCount(5);
  const first = await calls.nth(0).getAttribute("data-vendor");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Call ${first} first.`);
  const values = (await page.getByTestId("call-value").allTextContents()).map((t) => num(t));
  for (let i = 1; i < values.length; i++) expect(values[i]).toBeLessThanOrEqual(values[i - 1]);

  // Our own plan's answer is right under the headline, linked, with why it can differ (D-052).
  const ours = page.getByTestId("score-action");
  await expect(ours).toContainText("Our December score’s top action for Rohan Mehta: Chase Sunrise Glass Works to ship PO-4827");
  await expect(page.getByTestId("score-action-gain")).toHaveText("+682 units on time");
  await expect(page.getByTestId("score-action-why")).toHaveText("Why it differs from Call first: that ranks suppliers by the value of the products waiting; the score ranks by the units a call really gets built this month.");
  await expect(ours.getByRole("link", { name: "See it in the action plan" })).toHaveAttribute("href", /\/actions\?month=2026-12&asOf=2026-12-15#step-1$/);
  // The plan's step 1 is the same action, with the same gain.
  await page.goto(await ours.getByRole("link", { name: "See it in the action plan" }).getAttribute("href") as string);
  await expect(page.locator("#step-1")).toContainText("PO-4827");
  await expect(page.locator("#step-1 [data-gain=after]")).toContainText("682");
  // When both lists name the same supplier, the screen says so instead.
  await open(page, `/inbox?${VIEW}&mode=work&owner=Kavya+Nair`);
  await expect(page.getByTestId("score-action-why")).toHaveText("That is the supplier Call first puts at the top, too.");
  await open(page, `/inbox?${VIEW}&mode=work&owner=Rohan+Mehta`);

  // Most urgent first: every Critical before any Warning, every Warning before any Watch.
  const sev = await page.getByTestId("urgent-list").locator("tbody tr td:first-child").allTextContents();
  const rank = sev.map((s) => (s.includes("Critical") ? 0 : s.includes("Warning") ? 1 : 2));
  expect(rank).toEqual([...rank].sort((a, b) => a - b));
  await page.getByRole("button", { name: "Show all 137 problems" }).click();
  await expect(page.getByTestId("urgent-list").locator("tbody tr")).toHaveCount(137);

  // Back to the overview keeps the person as a filter.
  await page.getByRole("button", { name: "Overview" }).click();
  await expect(page.getByTestId("inbox-count")).toContainText("Showing 137 of 518");
});

test("Overview: the stages sit in three phases, the biggest is marked, and a stage lists its problems", async ({ page }) => {
  await open(page);
  const map = page.getByTestId("bars-stage");
  await expect(map.getByRole("group")).toHaveCount(3);
  for (const name of [/Before the order/i, /With the supplier/i, /At our gate/i]) await expect(map.getByRole("group", { name })).toBeVisible();
  const stages = map.getByRole("button");
  await expect(stages).toHaveCount(7);
  expect(await sumAttr(stages, "data-parts")).toBe(ALL_PARTS);
  // Exactly one stage is the biggest, and it is the one with the most problems.
  const parts = await stages.evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-parts"))));
  const biggest = map.getByRole("button", { name: /the biggest stage/ });
  await expect(biggest).toHaveCount(1);
  expect(Number(await biggest.getAttribute("data-parts"))).toBe(Math.max(...parts));
  // Severity counts add up to every problem.
  expect(await sumAttr(page.getByTestId("bars-severity").getByRole("button"), "data-parts")).toBe(ALL_PARTS);
});

test("an owner card opens that person's My work", async ({ page }) => {
  await open(page);
  const card = page.getByTestId("bars-owner").getByRole("button", { name: /^Rohan Mehta\s*,\s*Buyer\s*:\s*137 problems\s*,\s*20 critical/ });
  await card.click();
  await expect(page).toHaveURL(/mode=work/);
  await expect(page).toHaveURL(/owner=Rohan\+Mehta/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^137 problems wait on you\. 20 are critical\./);
  // The urgent list keeps one line per field: ten shown, the rest one click away.
  await expect(page.getByTestId("urgent-list").locator("tbody tr")).toHaveCount(10);
  await expect(page.getByTestId("urgent-summary")).toContainText("10 of 137 shown");
  // Picking a supplier in Call first filters the list to it.
  const first = page.getByTestId("call-first").locator("> li").first();
  const vendor = await first.getAttribute("data-vendor");
  await first.getByRole("button").click();
  await expect(first.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/vendor=/);
  for (const t of await page.getByTestId("urgent-list").locator("tbody tr td:last-child").allTextContents()) expect(t).toContain(vendor as string);
});
