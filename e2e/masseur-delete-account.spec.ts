import { expect, test } from "@playwright/test";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { clearOrphanNotifications } from "./helpers/ensure-client-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";

test("masseur cannot delete while a future booking exists, then can delete", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("bulkCancel");
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await page.goto("/masseur/dashboard?tab=profile");

  await page
    .getByRole("button", { name: /^Delete account$|^Видалити акаунт$/i })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  // Other specs leave pending notifications without a booking; they block every deletion.
  await clearOrphanNotifications();
  await dialog.getByRole("button", { name: /^Delete$|^Видалити$/i }).click();

  await expect(
    page.getByText(
      /Cancel your future bookings before deleting your account|Спочатку скасуйте майбутні бронювання/i,
    ),
  ).toBeVisible({ timeout: 15_000 });
  // The link leads to the Schedule tab, where the bulk cancel section lives.
  await page
    .getByRole("link", { name: /Cancel all future bookings|Скасувати всі майбутні бронювання/ })
    .click();
  await expect(page).toHaveURL(/\/masseur\/dashboard.*#bulk-cancel/);

  const section = page.locator("#bulk-cancel");
  await section.scrollIntoViewIfNeeded();
  await expect(
    section.getByText(/Upcoming bookings:|Майбутніх бронювань:/),
  ).toBeVisible({ timeout: 20_000 });
  // Following the link opens the confirmation by itself.
  const cancelDialog = page.getByRole("dialog");
  await expect(cancelDialog).toBeVisible();
  await cancelDialog
    .getByRole("button", { name: /^Cancel all$|^Скасувати всі$/ })
    .click();
  await expect(
    page.getByText(
      /Cancelled \d+ booking\(s\)|Скасовано бронювань:/,
    ),
  ).toBeVisible({ timeout: 15_000 });

  await page.goto("/masseur/dashboard?tab=profile");
  await page
    .getByRole("button", { name: /^Delete account$|^Видалити акаунт$/i })
    .click();
  const confirm = page.getByRole("dialog");
  await confirm.getByRole("button", { name: /^Delete$|^Видалити$/i }).click();

  await expect(page).toHaveURL(/\/account-deleted(\/pending)?$/, {
    timeout: 20_000,
  });
  await expect(
    page.getByRole("heading", { name: /Account deleted|Акаунт видалено/ }),
  ).toBeVisible();

  await page.goto("/masseur/login", { waitUntil: "domcontentloaded" });
  const loginTab = page.getByRole("tab", {
    name: /I am registered already|Я вже зареєстрований/i,
  });
  if ((await loginTab.getAttribute("aria-selected")) !== "true") {
    await loginTab.click();
  }
  await expect(page.locator("form[data-hydrated='true']")).toBeVisible({
    timeout: 30_000,
  });
  await page.locator('input[type="email"]').first().fill(fixture.masseurEmail);
  await page.locator('input[type="password"]').first().fill(fixture.masseurPassword);
  await page.getByRole("button", { name: /Sign in|Увійти/i }).click();

  await expect(
    page.getByRole("button", { name: /Account menu|Меню акаунта/ }),
  ).toHaveCount(0, { timeout: 15_000 });
  await expect(page).toHaveURL(/\/masseur\/login/);
});
