import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests against the dev server (reused if it is already running).
 * The score engine runs for real, so tests run one at a time with generous timeouts.
 * PW_CHANNEL=chrome uses the installed Chrome instead of Playwright's own Chromium.
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 45_000 },
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3000",
    viewport: { width: 1440, height: 900 },
    channel: process.env.PW_CHANNEL || undefined,
    locale: "en-IN",
  },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
