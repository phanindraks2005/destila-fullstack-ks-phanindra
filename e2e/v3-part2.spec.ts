import { expect, test } from "@playwright/test";
import { VIEW, watchErrors } from "./helpers";

// UI v3 part 2: Ctrl K search (keyboard only), the Suppliers table, and the v3 "Why it's low" rows.

test("Ctrl K opens search; arrows and Enter open the PO's drill-down; Esc closes and gives focus back", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/actions?${VIEW}`);
  await expect(page.getByTestId("plan-steps")).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Esc closes, and focus goes back to where it was.
  await page.getByTestId("search-open").focus();
  await page.keyboard.press("Enter");
  const input = page.getByTestId("search-input");
  await expect(input).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("search-palette")).toBeHidden();
  await expect(page.getByTestId("search-open")).toBeFocused();

  // The shortcut opens it from anywhere.
  await page.locator("body").click({ position: { x: 600, y: 600 } });
  await page.keyboard.press("Control+k");
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("role", "combobox");
  await page.keyboard.type("sunrise");
  const list = page.getByRole("listbox", { name: "Results" });
  // One supplier: grouped as Supplier, Purchase orders, Orders waiting on it, each with one fact.
  await expect(list.getByRole("group")).toHaveCount(3);
  await expect(list.getByRole("group").nth(0)).toContainText("Supplier");
  await expect(list.getByRole("group").nth(1)).toContainText("Purchase orders");
  await expect(list.getByRole("group").nth(2)).toContainText("Orders waiting on Sunrise");
  const options = list.getByRole("option");
  await expect(options.first()).toHaveAttribute("aria-selected", "true");
  await expect(list.getByRole("option", { name: /PO-4827/ })).toContainText("+682 if shipped");

  // Arrow down to the first PO; the combobox points at it.
  await page.keyboard.press("ArrowDown");
  const second = options.nth(1);
  await expect(second).toHaveAttribute("aria-selected", "true");
  await expect(input).toHaveAttribute("aria-activedescendant", (await second.getAttribute("id")) as string);
  await expect(second).toContainText("PO-4827");
  // Arrow up from the top wraps to the bottom, and back.
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(options.last()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(second).toHaveAttribute("aria-selected", "true");

  // Tab stays inside the dialog (focus trap).
  await page.keyboard.press("Tab");
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest("[data-testid=search-palette]"))).toBe(true);
  await input.focus();

  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/\?.*po=PO-4827/);
  const panel = page.getByTestId("drill-panel");
  await expect(panel.getByRole("heading", { name: "Purchase order PO-4827" })).toBeVisible();
  await expect(panel.getByTestId("po-timeline")).toBeVisible();
  expect(errors).toEqual([]);
});

test("search finds a supplier and opens its row on the Suppliers page", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  await page.waitForLoadState("networkidle");
  await page.getByTestId("search-open").click();
  await page.getByTestId("search-input").fill("sunrise");
  await expect(page.getByRole("option").first()).toContainText("Sunrise Glass Works");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/suppliers\?.*vendor=V01/);
  await expect(page.getByTestId("supplier-pos")).toBeVisible();
  await expect(page.locator("tr[data-vendor=V01] button[aria-expanded]")).toHaveAttribute("aria-expanded", "true");
});

test("Suppliers: three stats, worst first, a row opens that supplier's POs and Back closes it", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/suppliers?${VIEW}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Promised dates are rarely kept. Plan on the real ones.");
  await expect(page.getByTestId("stat-on-promise")).toContainText("16%");
  await expect(page.getByTestId("stat-domestic")).toContainText("8 days");
  await expect(page.getByTestId("stat-import")).toContainText("15 days");
  // Only what was known on the date, and the honest note about delivered-only history.
  await expect(page.getByTestId("suppliers-note")).toContainText("From deliveries before 15 Dec");
  await expect(page.getByTestId("suppliers-note").getByRole("link", { name: /How the score works/ })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/\bP10\b|\bP90\b|Monte Carlo|survival|binding|quantile|Kaplan/i);

  // Worst first: most overdue PO lines at the top.
  const rows = page.getByTestId("supplier-table").locator("tbody tr[data-vendor]");
  expect(await rows.count()).toBeGreaterThan(10);
  const overdue = (await rows.evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-overdue")))));
  expect(overdue).toEqual([...overdue].sort((a, b) => b - a));
  await expect(rows.first()).toContainText("Eastline Glass Co.");

  // A row opens its POs; the URL says which; Back closes it.
  const toggle = rows.first().getByRole("button");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page).toHaveURL(/vendor=/);
  const pos = page.getByTestId("supplier-pos");
  await expect(pos).toBeVisible();
  const link = pos.getByRole("link").first();
  await expect(link).toHaveAttribute("href", /po=PO-\d+/);
  await page.goBack();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page).not.toHaveURL(/vendor=/);

  // A PO link opens our drill-down at that PO.
  await toggle.click();
  const href = await page.getByTestId("supplier-pos").getByRole("link").first().getAttribute("href");
  await page.getByTestId("supplier-pos").getByRole("link").first().click();
  await expect(page.getByTestId("drill-panel").getByTestId("po-timeline")).toBeVisible();
  expect(href).toMatch(/^\/\?/);
  expect(errors).toEqual([]);
});

test("Why it's low: numbered rows, thin solid bars sized to the biggest cause, one-line answers", async ({ page }) => {
  await page.goto(`/?${VIEW}`);
  const list = page.getByTestId("why-low");
  const rows = list.locator("> li");
  await expect(rows).toHaveCount(3);
  await expect(page.getByRole("heading", { name: "Why it’s low" })).toBeVisible();

  // Rank numbers 01, 02, 03 and units on the right, biggest first.
  const units: number[] = [];
  for (let i = 0; i < 3; i++) {
    await expect(rows.nth(i)).toContainText(String(i + 1).padStart(2, "0"));
    units.push(Number(await rows.nth(i).getAttribute("data-units")));
  }
  expect(units).toEqual([...units].sort((a, b) => b - a));

  // Bars: solid (no stripes), 4 px, the biggest full width, lost colour for days gone.
  const bars = list.getByTestId("why-bar");
  await expect(bars).toHaveCount(3);
  const fills = await bars.evaluateAll((els) =>
    els.map((el) => {
      const f = el.firstElementChild as HTMLElement;
      const cs = getComputedStyle(f);
      return { h: el.getBoundingClientRect().height, share: f.getBoundingClientRect().width / el.getBoundingClientRect().width, bg: cs.backgroundImage, cls: f.className };
    }),
  );
  expect(fills[0].share).toBeCloseTo(1, 2);
  for (const [i, f] of fills.entries()) {
    expect(f.h).toBe(4);
    expect(f.bg).toBe("none");
    if (i > 0) expect(f.share).toBeCloseTo(units[i] / units[0], 1);
  }
  expect(fills[0].cls).toContain("bg-seg-lost");
  expect(fills[1].cls).toContain("bg-seg-risk");

  // Days already gone: the quiet no-action line.
  await expect(rows.nth(0).locator("[data-answer=none]")).toHaveText("No action can make these on time: their day has passed. Build them as soon as the parts allow.");
  // A part with a plan step: one line, "Best action · step N:", the gain in lime, and a link to the step.
  const step = rows.nth(1).locator("[data-answer=step]");
  await expect(step).toContainText(/Best action · step \d+:/);
  await expect(step).toContainText(/\+\d+ units/);
  await expect(step.getByRole("link", { name: /See step \d+ in the action plan/ })).toBeVisible();
  // No boxed callouts: the answer has no border or fill.
  const box = await step.evaluate((el) => ({ border: getComputedStyle(el).borderTopWidth, bg: getComputedStyle(el).backgroundColor }));
  expect(box.border).toBe("0px");
  expect(box.bg).toBe("rgba(0, 0, 0, 0)");
});

test("no hatching or stripes are left on any screen", async ({ page }) => {
  for (const path of [`/?${VIEW}`, `/?${VIEW}&day=2026-12-22&order=SO-168&line=PL-00516&po=PO-4785`, `/actions?${VIEW}`, `/inbox?${VIEW}`, `/suppliers?${VIEW}`, `/how-it-works?${VIEW}`]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const striped = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("body *")].filter((el) => /repeating-linear-gradient|linear-gradient|radial-gradient/.test(getComputedStyle(el).backgroundImage)).length +
      document.querySelectorAll("svg pattern, svg linearGradient, svg radialGradient").length,
    );
    expect(striped, path).toBe(0);
  }
});

test("My work: the Call first cards show each supplier's whole name at 1,440 and 1,920 px (D-082)", async ({ page }) => {
  for (const width of [1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/inbox?${VIEW}&mode=work&owner=Rohan+Mehta`);
    const cards = page.getByTestId("call-first").locator("> li");
    await expect(cards).toHaveCount(5);
    await expect(cards.nth(1)).toBeVisible();
    // One card per row beside the list: each is as wide as the column.
    const boxes = await Promise.all([0, 1].map(async (i) => (await cards.nth(i).boundingBox())!));
    expect(boxes[1].y).toBeGreaterThan(boxes[0].y);
    expect(boxes[0].width).toBeGreaterThan(300);
    // No name is cut off with "…".
    const cut = await cards.locator("span.truncate").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
    expect(cut).toEqual([]);
  }
});
