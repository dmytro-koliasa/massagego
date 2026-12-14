import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { goToNextWeek } from "./helpers/calendar";

test.use({ hasTouch: true });

test("client can book a free masseur slot", async ({ page }) => {
  const fixture = await ensureBookingFixture("book");

  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);

  await page.goto(`/client/masseur/${fixture.masseurSlug}`);
  await expect(
    page.getByRole("heading", { level: 1, name: fixture.masseurName }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole("heading", { name: /Choose time slots|Оберіть час/ }),
  ).toBeVisible();

  const nav = page.locator(".AvailabilityCalendarNavBtn");
  const next = nav.nth(1);
  const today = nav.last();
  await expect(today).toBeDisabled();
  for (let week = 0; week < 19 && await next.isEnabled(); week++) {
    await next.click();
  }
  await expect(next).toBeDisabled();
  await expect(page.locator(".AvailabilityCalendar .max-w-md")).toBeVisible();
  await today.click();
  await expect(today).toBeDisabled();
  await expect(next).toBeEnabled();

  if (fixture.needsNextWeek) {
    await goToNextWeek(page);
  }

  const available = page.locator(".fc-event-available").first();
  await expect(available).toBeVisible({ timeout: 15_000 });
  await available.evaluate(el => el.scrollIntoView({ block: "center" }));
  await available.tap();
  await expect(page.locator(".AvailabilityCalendar [role=tooltip]")).toHaveCount(0);

  await page.getByLabel(/Massage type|Вид масажу/).selectOption("classic");
  await page.getByRole("button", { name: /Request booking|Надіслати заявку/ }).click();

  await expect(
    page.getByText(/Booking request sent\.|Заявку на запис надіслано\./),
  ).toBeVisible({ timeout: 15_000 });
});
