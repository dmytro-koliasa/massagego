import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { goToNextWeek } from "./helpers/calendar";
import { createE2EPrismaClient } from "./helpers/prisma";

const prisma = createE2EPrismaClient();

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("home visit shows travel notice and requires consecutive hours (#298)", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const fixture = await ensureBookingFixture("homeVisitTravel");

  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);

  await page.goto(`/client/masseur/${fixture.masseurSlug}`);
  await expect(
    page.getByRole("heading", { level: 1, name: fixture.masseurName }),
  ).toBeVisible({ timeout: 15_000 });

  if (fixture.needsNextWeek) {
    await goToNextWeek(page);
  }

  await page
    .getByLabel(/Place of service|Місце сеансу/)
    .selectOption("home_visit");

  await expect(
    page.getByText(/please call the masseur|зателефонуйте масажисту/i),
  ).toBeVisible({ timeout: 10_000 });
  await expect(
    page.getByText(/Call me about travel time|Зателефонуйте щодо часу в дорозі/),
  ).toBeVisible();
  await expect(
    page.getByText(/Minimum 2 consecutive hours|Мінімум 2 години підряд/),
  ).toBeVisible();

  const available = page.locator(".fc-event-available");
  await expect(available.first()).toBeVisible({ timeout: 15_000 });
  await available.nth(0).click();

  await page
    .getByLabel(/Massage type|Вид масажу/)
    .selectOption("classic");
  await page
    .getByLabel(/Your address|Ваша адреса/)
    .fill("42 Home Visit Lane");

  await page
    .getByRole("button", { name: /^Book now$|^Забронювати$/ })
    .click();

  await expect(
    page.getByText(
      /Select at least 2 consecutive hours|Для виїзду оберіть щонайменше 2 години/,
    ),
  ).toBeVisible({ timeout: 10_000 });

  await available.nth(1).click();

  await page
    .getByRole("button", { name: /^Book now$|^Забронювати$/ })
    .click();

  await expect(
    page.getByRole("heading", { name: /Booking result|Результат бронювання/ }),
  ).toBeVisible({ timeout: 15_000 });

  const result = page.locator('section[aria-labelledby="booking-result-title"]');
  await expect(result).toContainText(/Total hours: 2|Усього годин: 2/);
  await expect(result).toContainText("42 Home Visit Lane");
  await expect(result).not.toContainText("1 E2E Street");
  await expect(result.getByRole("link", { name: /Session details|Деталі сеансу/ })).toHaveCount(2);
  const count = await prisma.booking.count({
    where: {
      masseur: { email: fixture.masseurEmail },
      servicePlace: "home_visit",
      clientAddress: "42 Home Visit Lane",
      status: { not: "cancelled" },
    },
  });
  expect(count).toBe(2);
});
