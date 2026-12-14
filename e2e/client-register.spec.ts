import { expect, test } from "@playwright/test";
import {
  mockCityGeocodeKyiv,
  registerClientViaUi,
  uniqueClientCredentials,
} from "./helpers/client-register";

test("new client can register and reach the client shell", async ({ page }) => {
  test.setTimeout(90_000);
  await mockCityGeocodeKyiv(page);
  await page.route("**/api/auth/register", async route => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...await response.json(), verification: { sent: false, retryAfterSec: 45 } },
    });
  });

  const creds = uniqueClientCredentials("register");
  await registerClientViaUi(page, creds);

  await expect(page).toHaveURL(/\/client\/dashboard\/?$/);
  await expect(
    page.getByRole("button", { name: /Account menu|Меню акаунта/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Client space|Простір клієнта/i }),
  ).toBeVisible();
  const notice = page.locator("#email-verification");
  await expect(notice).toContainText(/account was created|Акаунт створено/);
  await expect(notice.getByRole("button")).toBeDisabled();
  await expect(notice).toContainText(/You can resend in|Повторне надсилання доступне через/);
});
