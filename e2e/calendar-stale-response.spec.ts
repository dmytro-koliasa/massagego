import { expect, test } from "@playwright/test";
import { DateTime } from "luxon";
import { signInAsClient } from "./helpers/client-auth";
import { goToNextWeek } from "./helpers/calendar";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { createE2EPrismaClient } from "./helpers/prisma";

// #453: an answer for an old week that arrives last must not replace the current week.
const ZONE = "Europe/Kyiv";
const prisma = createE2EPrismaClient();
test.afterAll(async () => {
  await prisma.$disconnect();
});

test("a late answer for an earlier week does not hide the free hours of the current week (#453)", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const fixture = await ensureBookingFixture("staleCalendar");
  const masseur = await prisma.user.findUniqueOrThrow({
    where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
    select: { id: true },
  });
  // Free hours only two weeks ahead; the week in between is empty.
  const monday = DateTime.now().setZone(ZONE).plus({ weeks: 2 }).startOf("week");
  const starts = [10, 11].map((hour) => monday.set({ hour }).toUTC().toJSDate());
  await prisma.availabilitySlot.createMany({
    data: starts.map((start) => ({ masseurId: masseur.id, start, end: new Date(start.getTime() + 3_600_000) })),
    skipDuplicates: true,
  });

  const weekOneFrom = DateTime.now().setZone(ZONE).plus({ weeks: 1 }).startOf("week").toUTC().toISO()!;
  const weekTwoFrom = monday.toUTC().toISO()!;
  let heldOnce = false;
  let releaseHeld!: () => void;
  const released = new Promise<void>((resolve) => {
    releaseHeld = resolve;
  });
  let weekTwoAnswered = false;

  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.route("**/api/masseurs/*/availability*", async (route) => {
    const from = new URL(route.request().url()).searchParams.get("from");
    if (from === weekOneFrom && !heldOnce) {
      // Answer for the earlier week: ready at once, delivered after the later week.
      heldOnce = true;
      const response = await route.fetch();
      await released;
      await route.fulfill({ response });
      return;
    }
    await route.continue();
    if (from === weekTwoFrom && !weekTwoAnswered) {
      weekTwoAnswered = true;
      // Let the later week's answer reach the page first.
      setTimeout(releaseHeld, 1500);
    }
  });

  await page.goto(`/client/masseur/${fixture.masseurSlug}`);
  await goToNextWeek(page);
  await goToNextWeek(page);

  await expect.poll(() => weekTwoAnswered, { timeout: 15_000 }).toBe(true);
  await expect(page.locator(".fc-event-available")).toHaveCount(2, { timeout: 15_000 });
  // The held answer has been delivered by now and the hours are still there.
  await page.waitForTimeout(2500);
  await expect(page.locator(".fc-event-available")).toHaveCount(2);
});
