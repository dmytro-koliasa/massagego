import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { goToNextWeek } from "./helpers/calendar";

test("client can cancel their own booking", async ({ page }) => {
  const fixture = await ensureBookingFixture("cancel");

  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);

  await page.goto(`/client/masseur/${fixture.masseurSlug}`);
  await expect(
    page.getByRole("heading", { level: 1, name: fixture.masseurName }),
  ).toBeVisible({ timeout: 15_000 });

  if (fixture.needsNextWeek) {
    await goToNextWeek(page);
  }

  const available = page.locator(".fc-event-available").first();
  await expect(available).toBeVisible({ timeout: 15_000 });
  await available.click();
  await page.getByLabel(/Massage type|Вид масажу/).selectOption("classic");
  await page.getByRole("button", { name: /^Book now$|^Забронювати$/ }).click();
  await expect(
    page.getByRole("heading", { name: /Booking result|Результат бронювання/ }),
  ).toBeVisible({ timeout: 15_000 });

  const resultUrl = page.url();
  await page.getByRole("link", { name: /Session details|Деталі сеансу/ }).first().click();
  await page.getByRole("button", { name: /Cancel booking|Скасувати бронювання/ }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.locator("select").selectOption("cant_make_it");
  await dialog
    .getByRole("button", { name: /Cancel booking|Скасувати бронювання/ })
    .click();

  await expect(
    page.getByText(/Booking cancelled\.|Бронювання скасовано\./),
  ).toBeVisible({ timeout: 15_000 });
  await page.goto(resultUrl);
  await expect(page.getByText(/Cancelled|Скасовано/)).toBeVisible();
});
