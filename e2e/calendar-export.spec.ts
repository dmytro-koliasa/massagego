import { expect, test } from "@playwright/test";
import { DateTime } from "luxon";
import { randomUUID } from "node:crypto";
import { signInAsClient } from "./helpers/client-auth";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { createE2EPrismaClient } from "./helpers/prisma";

// #385: a confirmed future session can be added to a calendar as an .ics file.
const ZONE = "Europe/Kyiv";
const LINK = /^(Add to calendar|Додати до календаря)$/;
const SECRETS = ["Secret Lane 7", "private note text", "380509990001"];

const prisma = createE2EPrismaClient();
test.afterAll(async () => {
  await prisma.$disconnect();
});

// The fixture recreates the masseur's rows, so the tests of this file run one after another.
test.describe.configure({ mode: "serial" });

async function seed(fixture: Awaited<ReturnType<typeof ensureBookingFixture>>, status: "confirmed" | "cancelled" = "confirmed") {
  const masseur = await prisma.user.findUniqueOrThrow({
    where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
    select: { id: true },
  });
  const client = await prisma.user.findUniqueOrThrow({
    where: { phone_portal: { phone: fixture.clientPhone, portal: "client" } },
    select: { id: true },
  });
  const start = DateTime.now().setZone(ZONE).plus({ weeks: 1 }).startOf("week").set({ hour: 10 });
  const group = randomUUID();
  const rows = [];
  for (const offset of [0, 1]) {
    rows.push(
      await prisma.booking.create({
        data: {
          masseurId: masseur.id,
          clientUserId: client.id,
          bookingGroupId: group,
          bookingGroupSize: 2,
          clientName: "E2E Client",
          clientPhone: "+380509990001",
          clientAddress: "Secret Lane 7",
          note: "private note text",
          slotStart: start.plus({ hours: offset }).toUTC().toJSDate(),
          massageType: "classic",
          servicePlace: "private_office",
          status,
          ...(status === "cancelled"
            ? { cancelledBy: "client" as const, cancelledAt: new Date(), cancelReason: "cant_make_it" as const }
            : {}),
        },
      }),
    );
  }
  return rows[0]!;
}

for (const viewport of [
  { name: "phone", width: 390, height: 800 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  for (const locale of ["en", "uk"] as const) {
    test(`a client can download the session as a calendar file (#385, ${locale}, ${viewport.name})`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(150_000);
      const fixture = await ensureBookingFixture("calendarExport");
      const booking = await seed(fixture);
      await page.context().addCookies([{ name: "serein-locale", value: locale, url: baseURL! }]);
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(`/client/sessions/${booking.id}`);

      const box = page.getByTestId("calendar-export");
      await expect(box).toBeVisible({ timeout: 30_000 });
      const link = box.getByRole("link", { name: LINK });
      await expect(link).toBeVisible();
      // The two hours go into one event, and the note about updating is shown.
      await expect(box).toContainText(/10:00.12:00/);
      await expect(box).toContainText(/does not update by itself|не оновлюється сама/);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);

      const href = await link.getAttribute("href");
      expect(href).toContain(`/api/bookings/${booking.id}/calendar.ics`);
      const response = await page.request.get(href!);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toContain("text/calendar");
      expect(response.headers()["content-disposition"]).toContain("attachment");
      const body = await response.text();
      expect(body).toContain("BEGIN:VCALENDAR");
      expect(body.match(/BEGIN:VEVENT/g)).toHaveLength(1);
      expect(body).toContain("TZID=Europe/Kyiv");
      for (const secret of SECRETS) expect(body).not.toContain(secret);
    });
  }
}

test("a cancelled session has no calendar link and the file is refused (#385)", async ({ page }) => {
  test.setTimeout(150_000);
  const fixture = await ensureBookingFixture("calendarExport");
  const booking = await seed(fixture, "cancelled");
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto(`/client/sessions/${booking.id}`);
  await expect(page.getByRole("heading", { name: /Session details|Деталі сеансу/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("link", { name: LINK })).toHaveCount(0);
  const response = await page.request.get(`/api/bookings/${booking.id}/calendar.ics?portal=client`);
  expect(response.status()).toBe(409);
});

test("the masseur can download the same session (#385)", async ({ page }) => {
  test.setTimeout(150_000);
  const fixture = await ensureBookingFixture("calendarExport");
  const booking = await seed(fixture);
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword, { skipChrome: true });
  await page.goto(`/masseur/dashboard/sessions/${booking.id}`);
  const link = page.getByTestId("calendar-export").getByRole("link", { name: LINK });
  await expect(link).toBeVisible({ timeout: 30_000 });
  const response = await page.request.get((await link.getAttribute("href"))!);
  expect(response.status()).toBe(200);
  const body = await response.text();
  expect(body).toContain("SUMMARY:");
  expect(body).toContain("E2E Client");
  for (const secret of SECRETS) expect(body).not.toContain(secret);
});
