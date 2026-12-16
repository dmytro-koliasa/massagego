import { expect, test } from "@playwright/test";
import { ensureAdminForE2E } from "./helpers/ensure-admin";
import { testMfaCode } from "./helpers/admin-mfa";

test("admin login page is reachable", async ({ page }) => {
  // Wait for portal SessionProvider hydration — cold CI starts can miss the
  // heading if we assert before the client shell finishes mounting.
  const sessionReady = page.waitForResponse(
    (res) =>
      res.url().includes("/api/auth/admin/session") && res.status() < 500,
  );
  await page.goto("/admin/login");
  await sessionReady;
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /Admin sign-in|Вхід адміністратора/,
    }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('input[type="email"]')).toBeVisible();
  await expect(page.locator('input[type="password"]')).toBeVisible();
  await expect(page.locator("#admin-email").locator("xpath=ancestor::form")).toHaveAttribute("method", "post");
});

test("administrator signs in to /admin with both factors", async ({ page }) => {
  const { email, password } = await ensureAdminForE2E();

  // Wait for portal SessionProvider hydration so React handles submission.
  const sessionReady = page.waitForResponse(
    (res) =>
      res.url().includes("/api/auth/admin/session") && res.status() < 500,
  );
  await page.goto("/admin/login");
  await sessionReady;

  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.locator("#admin-mfa-code").fill(testMfaCode());
  await page.getByRole("button", { name: /Sign in|Увійти/i }).click();

  await expect(page).toHaveURL(/\/admin\/?$/, { timeout: 15_000 });
  await expect(
    page.getByRole("heading", { name: /Users|Користувачі/ }),
  ).toBeVisible();
});
