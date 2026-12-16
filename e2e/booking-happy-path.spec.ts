import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { goToNextWeek } from "./helpers/calendar";

test.use({ hasTouch: true });
// Both scenarios reset the same isolated booking fixture.
test.describe.configure({ mode: "default" });

test("a conflict never confirms and a lost response is recovered without another POST", async ({ page, context }) => {
  test.setTimeout(90_000);
  const fixture = await ensureBookingFixture("book");
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto(`/client/masseur/${fixture.masseurSlug}`);
  await page.getByRole("group", { name: /Language|Мова/i })
    .getByRole("button", { name: /^УКР$/i }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "uk");
  if (fixture.needsNextWeek) await goToNextWeek(page);
  await page.locator(".fc-event-available").first().tap();
  await page.getByLabel(/Вид масажу/).selectOption("classic");
  let posts = 0;
  await page.route("**/api/bookings", async route => {
    if (route.request().method() !== "POST") return route.continue();
    posts++;
    if (posts === 1) return route.fulfill({ status: 409, json: { error: "slot_taken" } });
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    await context.setOffline(true);
    await route.abort("connectionreset");
  });
  const submit = page.getByRole("button", { name: "Забронювати", exact: true });
  await submit.click();
  await expect(page.getByText(/Цей слот щойно зайняли/)).toBeVisible();
  const confirmed = page.getByRole("heading", { name: "Результат бронювання" });
  await expect(confirmed).toHaveCount(0);
  await submit.click();
  await expect(page.getByText(/Залиште сторінку відкритою/)).toBeVisible({ timeout: 15_000 });
  await expect(confirmed).toHaveCount(0);
  await context.setOffline(false);
  await expect(confirmed).toBeVisible({ timeout: 15_000 });
  expect(posts).toBe(2);
  await page.getByRole("link", { name: /До кабінету|Повернутися до кабінету/ }).click();
  await expect(page.locator("#client-sessions")).toBeInViewport();
});

test("client can book a free masseur slot", async ({ page }, testInfo) => {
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
  await page.getByRole("button", { name: /^Book now$|^Забронювати$/ }).click();

  await expect(
    page.getByRole("heading", { name: /Booking result|Результат бронювання/ }),
  ).toBeVisible({ timeout: 15_000 });
  const result = page.locator('section[aria-labelledby="booking-result-title"]');
  await expect(result).toContainText("Europe/Kyiv");
  await expect(result).toContainText(/Total hours: 1|Усього годин: 1/);
  await expect(result).not.toContainText("1 E2E Street");
  await expect(result.getByRole("link", { name: /Session details|\u0414\u0435\u0442\u0430\u043b\u0456 \u0441\u0435\u0430\u043d\u0441\u0443/i })).toHaveAttribute("href", /^\/client\/sessions\//);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: testInfo.outputPath("result-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath("result-mobile.png"), fullPage: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("group", { name: /Language|Мова/i }).getByRole("button", { name: /^ENG$/i }).click();
  await expect(page.getByRole("heading", { name: "Booking result" })).toBeVisible();
  const resultUrl = page.url();
  await page.reload();
  await expect(result).toContainText(/Total hours: 1|Усього годин: 1/);
  await page.goto("/client/dashboard");
  await page.locator('a[href^="/client/booking-results/"]').first().click();
  await expect(page).toHaveURL(resultUrl);
});
