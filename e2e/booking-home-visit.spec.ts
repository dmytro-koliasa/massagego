import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { goToNextWeek } from "./helpers/calendar";
import { createE2EPrismaClient } from "./helpers/prisma";

const prisma = createE2EPrismaClient();

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("client can book a home visit with an address", async ({ page }) => {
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

  const available = page.locator(".fc-event-available");
  await expect(available.first()).toBeVisible({ timeout: 15_000 });
  await available.nth(0).click();
  await available.nth(1).click();

  await page
    .getByLabel(/Place of service|Місце сеансу/)
    .selectOption("home_visit");
  await page.getByLabel(/Massage type|Вид масажу/).selectOption("classic");
  await page
    .getByLabel(/Your address|Ваша адреса/)
    .fill("42 Home Visit Lane");

  await page
    .getByRole("button", { name: /^Book now$|^Забронювати$/ })
    .click();

  await expect(
    page.getByRole("heading", { name: /Booking result|Результат бронювання/ }),
  ).toBeVisible({ timeout: 15_000 });

  const booking = await prisma.booking.findFirst({
    where: {
      masseur: { email: fixture.masseurEmail },
      clientAddress: "42 Home Visit Lane",
      status: { not: "cancelled" },
    },
    orderBy: { createdAt: "desc" },
  });
  expect(booking?.servicePlace).toBe("home_visit");

  await page.goto("/client/dashboard");
  // The sessions calendar opens on the current week.
  if (fixture.needsNextWeek) await goToNextWeek(page);
  const mine = page.locator(".fc-event-booked-mine").first();
  await expect(mine).toBeVisible({ timeout: 15_000 });
  await mine.click();
  await expect(page.getByText("42 Home Visit Lane")).toBeVisible({
    timeout: 10_000,
  });
});
