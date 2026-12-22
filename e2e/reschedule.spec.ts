import { expect, test } from "@playwright/test";
import { DateTime } from "luxon";
import { randomUUID } from "node:crypto";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { goToNextWeek } from "./helpers/calendar";
import { createE2EPrismaClient } from "./helpers/prisma";

// #387: moving a booking keeps the old one until the new time is confirmed.
const ZONE = "Europe/Kyiv";
const RESCHEDULE = /^(Reschedule|Перенести)$/;
const CONFIRM = /^(Confirm reschedule|Підтвердити перенесення)$/;

const prisma = createE2EPrismaClient();
test.afterAll(async () => {
  await prisma.$disconnect();
});

// The fixture recreates the masseur's rows, so the tests of this file run one after another.
test.describe.configure({ mode: "serial" });

async function seed(fixture: Awaited<ReturnType<typeof ensureBookingFixture>>) {
  const masseur = await prisma.user.findUniqueOrThrow({
    where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
    select: { id: true },
  });
  const client = await prisma.user.findUniqueOrThrow({
    where: { phone_portal: { phone: fixture.clientPhone, portal: "client" } },
    select: { id: true, name: true, phone: true },
  });
  const monday = DateTime.now().setZone(ZONE).plus({ weeks: 1 }).startOf("week");
  const oldStart = monday.set({ hour: 10 }).toUTC().toJSDate();
  const newStart = monday.plus({ weeks: 1 }).set({ hour: 11 }).toUTC().toJSDate();
  const hour = 60 * 60 * 1000;
  await prisma.availabilitySlot.createMany({
    data: [oldStart, newStart].map((start) => ({
      masseurId: masseur.id,
      start,
      end: new Date(start.getTime() + hour),
    })),
    skipDuplicates: true,
  });
  const booking = await prisma.booking.create({
    data: {
      masseurId: masseur.id,
      clientUserId: client.id,
      bookingGroupId: randomUUID(),
      bookingGroupSize: 1,
      clientName: client.name ?? "E2E Client",
      clientPhone: client.phone ?? "+380501000107",
      slotStart: oldStart,
      massageType: "classic",
      servicePlace: "private_office",
      status: "confirmed",
    },
  });
  return { masseurId: masseur.id, booking, newStart };
}

for (const viewport of [
  { name: "phone", width: 390, height: 800 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  for (const locale of ["en", "uk"] as const) {
    test(`a booking can be moved to another week (#387, ${locale}, ${viewport.name})`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(180_000);
      const fixture = await ensureBookingFixture("reschedule");
      const { booking } = await seed(fixture);
      await page.context().addCookies([{ name: "serein-locale", value: locale, url: baseURL! }]);
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      await page.goto(`/client/sessions/${booking.id}`);
      await page.getByRole("link", { name: RESCHEDULE }).click();
      await expect(page).toHaveURL(new RegExp(`/client/sessions/${booking.id}/reschedule$`));

      const confirm = page.getByRole("button", { name: CONFIRM });
      await expect(confirm).toBeDisabled();
      await expect(page.getByTestId("reschedule-current").locator("li")).toHaveCount(1);

      await goToNextWeek(page);
      await goToNextWeek(page);
      const free = page.locator(".fc-event-available");
      await expect(free).toHaveCount(1, { timeout: 15_000 });
      await free.first().click();
      await expect(page.getByTestId("selected-hours-count")).toHaveText(/: 1$/);
      await expect(page.getByTestId("reschedule-compare").locator("li")).toHaveCount(2);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);

      // Nothing changes until the move is confirmed.
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe("confirmed");

      await expect(confirm).toBeEnabled();
      await confirm.click();
      await expect(page).toHaveURL(/\/client\/sessions\/(?!.*reschedule)[^/]+$/, { timeout: 20_000 });
      await expect(page).not.toHaveURL(new RegExp(booking.id));

      expect((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe("cancelled");
      const fresh = await prisma.booking.findMany({
        where: { clientUserId: booking.clientUserId, status: "confirmed" },
      });
      expect(fresh).toHaveLength(1);
      expect(fresh[0]!.slotStart!.getTime()).toBeGreaterThan(booking.slotStart!.getTime());
    });

    test(`a taken hour keeps the old booking and leaving changes nothing (#387, ${locale}, ${viewport.name})`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(180_000);
      const fixture = await ensureBookingFixture("reschedule");
      const { booking, masseurId, newStart } = await seed(fixture);
      await page.context().addCookies([{ name: "serein-locale", value: locale, url: baseURL! }]);
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      await page.goto(`/client/sessions/${booking.id}/reschedule`);
      await goToNextWeek(page);
      await goToNextWeek(page);
      const free = page.locator(".fc-event-available");
      await expect(free).toHaveCount(1, { timeout: 15_000 });
      await free.first().click();

      // The masseur withdraws that hour before the client confirms.
      await prisma.availabilitySlot.deleteMany({ where: { masseurId, start: newStart } });
      await page.getByRole("button", { name: CONFIRM }).click();

      await expect(page.getByTestId("selected-hours-lost")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole("button", { name: CONFIRM })).toBeDisabled();
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe("confirmed");
      expect(await prisma.booking.count({ where: { masseurId, status: "confirmed" } })).toBe(1);

      // Leaving the page leaves the booking as it was.
      await page.getByRole("link", { name: /^(Keep the current time|Залишити поточний час)$/ }).click();
      await expect(page).toHaveURL(new RegExp(`/client/sessions/${booking.id}$`));
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe("confirmed");
    });
  }
}

test("a booking that cannot be moved shows a neutral message (#387)", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("reschedule");
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto(`/client/sessions/${randomUUID()}/reschedule`);
  await expect(
    page.getByText(/can no longer be moved|уже не можна перенести/),
  ).toBeVisible({ timeout: 20_000 });
});
