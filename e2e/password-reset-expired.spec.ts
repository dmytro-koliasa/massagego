import { expect, test } from "@playwright/test";

test("an expired reset link offers a new link, sign-in and support", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/client/login?resetToken=" + "0".repeat(64), { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: /Set a New Password|Новий пароль/i })).toBeVisible({ timeout: 20_000 });
  await page.locator("#password").fill("E2eReset123!");
  await page.locator("#passwordConfirm").fill("E2eReset123!");
  await page.getByRole("button", { name: /Save New Password|Зберегти новий пароль/i }).click();

  await expect(page.getByRole("button", { name: /Request a new link|Надіслати нове посилання/i })).toBeVisible();
  await expect(page).not.toHaveURL(/resetToken/);
  await expect(page.getByRole("link", { name: /Contact support|Напишіть у підтримку/i }))
    .toHaveAttribute("href", "mailto:massagego@gmail.com");
  await page.getByRole("button", { name: /Back To Sign In|входу/i }).click();
  await expect(page.getByRole("link", { name: /Contact support|Напишіть у підтримку/i })).toBeVisible();
});
