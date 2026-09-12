import { test, expect } from "@playwright/test";

/**
 * These specs drive a real Chromium browser against a real `next start`
 * server, over real HTTP, hitting the real /api/diagnose route — no mocks
 * anywhere in this file. This is the layer the RTL integration tests
 * (tests/page.test.tsx) intentionally don't cover: real Next.js routing,
 * real serialization over the wire, real CSS/layout.
 *
 * NOT executed as part of `npm test` (that stays fast and mock-free of
 * browsers). Run explicitly with `npm run test:e2e`, which requires
 * `npx playwright install chromium` once beforehand.
 */

test("running the clear-weak-signal preset shows the real diagnosis end to end", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: /clearly weak signal/i }).click();
  await page.getByRole("button", { name: /run diagnosis/i }).click();

  await expect(page.getByText(/move the device closer to the router/i).first()).toBeVisible();
  await expect(page.getByText("CF").first()).toBeVisible();
  await expect(page.getByText("Bayes").first()).toBeVisible();
});

test("no symptoms enabled shows the explicit no-match state, not a blank or broken report", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /run diagnosis/i }).click();
  await expect(page.getByText(/no rule cleared the 50% certainty threshold/i)).toBeVisible();
});

test("switching device clears stale symptom state", async ({ page }) => {
  await page.goto("/");

  const disconnected = page.getByRole("checkbox", { name: /app shows the device as disconnected/i });
  await disconnected.check();
  await expect(disconnected).toBeChecked();

  await page.getByRole("combobox", { name: /^device$/i }).selectOption("multiple_devices");
  await page.getByRole("combobox", { name: /^device$/i }).selectOption("smart_light");

  await expect(page.getByRole("checkbox", { name: /app shows the device as disconnected/i })).not.toBeChecked();
});

test("the reasoning trace expands and shows the fired rule", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /clearly weak signal/i }).click();
  await page.getByRole("button", { name: /run diagnosis/i }).click();

  await page.getByText(/reasoning trace/i).click();
  await expect(page.getByText("RULE_WEAK_SIGNAL_SENSOR")).toBeVisible();
});
