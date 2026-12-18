import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { VIEW } from "./helpers";

// axe-core (WCAG 2.0/2.1 A and AA) on the v3 Overview in both themes, in its main states.
const AXE = readFileSync("node_modules/axe-core/axe.min.js", "utf8");

async function axe(page: Page) {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const r = await (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }).axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  });
}

for (const theme of ["dark", "presentation"] as const) {
  test.describe(`${theme} theme`, () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } });
    test.beforeEach(async ({ context }) => {
      await context.addInitScript((t) => {
        try {
          if (t === "presentation") localStorage.setItem("pr-theme", t);
          else localStorage.removeItem("pr-theme");
        } catch {}
      }, theme);
    });

    test("Overview: no axe violations (calendar, hover, order list)", async ({ page }) => {
      await page.goto(`/?${VIEW}`);
      await expect(page.getByTestId("trend")).toBeVisible();
      await expect(page.getByTestId("do-first-step").first()).toBeVisible();
      expect(await axe(page)).toEqual([]);
      await page.locator("[data-testid=ring-seg][data-seg=atRisk]").focus();
      await page.locator('[data-day="2026-12-23"]').hover();
      expect(await axe(page)).toEqual([]);
      await page.locator("[data-testid=ring-seg][data-seg=atRisk]").focus();
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("segment-orders")).toBeVisible();
      expect(await axe(page)).toEqual([]);
    });

    // Every other screen, restyled to v3 in part 2.
    for (const [name, path, ready] of [
      ["Suppliers", `/suppliers?${VIEW}`, "[data-testid=supplier-table]"],
      ["Suppliers, one opened", `/suppliers?${VIEW}&vendor=V01`, "[data-testid=supplier-pos]"],
      ["Drill-down, line", `/?${VIEW}&day=2026-12-22&order=SO-167&line=PL-00508`, "[role=dialog] h2"],
      ["Drill-down, PO", `/?${VIEW}&day=2026-12-22&order=SO-168&line=PL-00516&po=PO-4785`, "[data-testid=po-timeline]"],
      ["Action plan", `/actions?${VIEW}`, "[data-testid=plan-steps]"],
      ["What-if", `/what-if?${VIEW}`, "h1"],
      ["How it works", `/how-it-works?${VIEW}`, "[data-testid=backtest-table]"],
      ["Data quality", `/data-quality?${VIEW}`, "[data-testid=issue-groups]"],
      ["Problems inbox", `/inbox?${VIEW}`, "[data-testid=bars-stage]"],
      ["My work", `/inbox?${VIEW}&mode=work&owner=Rohan+Mehta`, "[data-testid=call-first]"],
    ] as const)
      test(`${name}: no axe violations`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator(ready).first()).toBeAttached();
        await page.waitForTimeout(500);
        expect(await axe(page)).toEqual([]);
      });

    test("Search: no axe violations with results open", async ({ page }) => {
      await page.goto(`/suppliers?${VIEW}`);
      await expect(page.getByTestId("supplier-table")).toBeVisible();
      await page.waitForLoadState("networkidle");
      await page.keyboard.press("Control+k");
      await page.getByTestId("search-input").fill("sunrise");
      await expect(page.getByRole("option").first()).toBeVisible();
      await page.keyboard.press("ArrowDown");
      expect(await axe(page)).toEqual([]);
    });
  });
}
