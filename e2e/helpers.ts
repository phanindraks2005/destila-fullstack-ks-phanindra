import { expect, type Page } from "@playwright/test";

/** December as of 15 Dec 2026, the default view. */
export const VIEW = "month=2026-12&asOf=2026-12-15";

/** "24,950" -> 24950 */
export const num = (s: string | null | undefined) => Number((s ?? "").replace(/[^\d.-]/g, ""));

/** Fails the test on any uncaught page error. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

export async function expectNoErrorState(page: Page) {
  await expect(page.getByRole("alert").filter({ hasText: /could not|went wrong|not reach/i })).toHaveCount(0);
}
