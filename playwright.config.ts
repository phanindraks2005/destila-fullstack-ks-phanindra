import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests against the dev server (reused if it is already running).
 * The score engine runs for real, so tests run one at a time with generous timeouts.
 * PW_CHANNEL=chrome uses the installed Chrome instead of Playwright's own Chromium.
 * E2E_BASE_URL points the tests at another server (e.g. `next start -p 3001` on a fresh database);
 * then no server is started for you.
 */
const baseURL = process.env.E2E_BASE_URL || "http://localhost:3000";

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 45_000 },
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    channel: process.env.PW_CHANNEL || undefined,
    locale: "en-IN",
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run dev",
        url: baseURL,
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
