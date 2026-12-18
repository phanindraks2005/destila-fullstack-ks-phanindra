import { expect, test, type Page } from "@playwright/test";
import { VIEW } from "./helpers";

// Screenshots at 1440x900, reduced motion so numbers are final.
//  - docs/screenshots/v3/<theme>/01-09: every screen in UI v3's frame, dark and light ("presentation").
//    The Overview is also taken at 1280x800 (01-overview-1280.png), to compare with docs/design-v3.
//  - The README's set (docs/screenshots/01-09) is the dark theme's copy of the same shots (UI v3 part 2).
//    The v2 set (docs/screenshots/v2/) is a record of the earlier build and is no longer rewritten.
test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: "reduce" } });

// After the network is quiet, give hydration a moment to put the plan bar and charts in their final state.
const settle = async (page: Page) => {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo(0, 0));
};

const SCREENS: { v2: string; readme?: string; path: string; ready: (page: Page) => Promise<void> }[] = [
  { v2: "01-overview", readme: "01-month-overview", path: `/?${VIEW}`, ready: (p) => expect(p.getByRole("heading", { level: 1 })).toBeVisible() },
  {
    v2: "02-drilldown",
    readme: "02-drilldown-parts-po",
    path: `/?${VIEW}&day=2026-12-22&order=SO-167&line=PL-00508`,
    ready: (p) => expect(p.getByRole("dialog").getByRole("link", { name: "PO-4858" }).first()).toBeVisible(),
  },
  {
    v2: "03-drilldown-po",
    path: `/?${VIEW}&day=2026-12-22&order=SO-168&line=PL-00516&po=PO-4785`,
    ready: (p) => expect(p.getByRole("dialog").getByTestId("po-timeline")).toBeVisible(),
  },
  { v2: "04-action-plan", readme: "03-action-plan", path: `/actions?${VIEW}`, ready: (p) => expect(p.getByTestId("plan-steps")).toBeVisible() },
  {
    v2: "05-what-if",
    readme: "04-what-if",
    path: `/what-if?${VIEW}&kind=arrives&po=PO-4827&date=2026-12-18`,
    ready: async (p) => {
      await p.getByRole("button", { name: "Work out the new score" }).click();
      await expect(p.getByTestId("whatif-result")).toBeVisible();
      await expect(p.getByRole("heading", { level: 1 })).toHaveText(/would be at/);
    },
  },
  { v2: "06-how-it-works", readme: "05-how-the-score-works", path: `/how-it-works?${VIEW}`, ready: (p) => expect(p.getByTestId("backtest-table")).toBeAttached() },
  { v2: "07-data-quality", path: `/data-quality?${VIEW}`, ready: (p) => expect(p.getByTestId("issue-groups")).toBeVisible() },
  { v2: "08-inbox", readme: "06-inbox-overview", path: `/inbox?${VIEW}`, ready: (p) => expect(p.getByTestId("bars-stage")).toBeVisible() },
  { v2: "09-inbox-my-work", readme: "07-inbox-my-work", path: `/inbox?${VIEW}&mode=work&owner=Rohan+Mehta`, ready: (p) => expect(p.getByTestId("call-first")).toBeVisible() },
  { v2: "10-suppliers", readme: "08-suppliers", path: `/suppliers?${VIEW}`, ready: (p) => expect(p.getByTestId("supplier-table")).toBeVisible() },
  {
    v2: "11-search",
    readme: "09-search",
    path: `/?${VIEW}`,
    ready: async (p) => {
      await expect(p.getByTestId("trend")).toBeVisible();
      await p.waitForLoadState("networkidle");
      await p.keyboard.press("Control+k");
      await p.getByTestId("search-input").fill("sunrise");
      await expect(p.getByRole("option", { name: /PO-4827/ })).toBeVisible();
      await p.keyboard.press("ArrowDown");
    },
  },
];

for (const theme of ["dark", "presentation"] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ context }) => {
      await context.addInitScript((t) => {
        try {
          localStorage.setItem("pr-theme", t);
        } catch {}
      }, theme);
    });
    for (const s of SCREENS) {
      test(`${s.v2}`, async ({ page }) => {
        await page.goto(s.path);
        await s.ready(page);
        await settle(page);
        if (s.v2 === "01-overview") await expect(page.getByTestId("trend")).toBeVisible();
        await page.screenshot({ path: `docs/screenshots/v3/${theme}/${s.v2}.png` });
        if (theme === "dark" && s.readme) await page.screenshot({ path: `docs/screenshots/${s.readme}.png` });
        if (s.v2 === "01-overview") {
          await page.setViewportSize({ width: 1280, height: 800 });
          await settle(page);
          await page.screenshot({ path: `docs/screenshots/v3/${theme}/01-overview-1280.png` });
        }
      });
    }
  });
}
