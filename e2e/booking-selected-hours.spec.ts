import { expect, test, type Page } from "@playwright/test";
import { DateTime } from "luxon";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { goToNextWeek } from "./helpers/calendar";
import { createE2EPrismaClient } from "./helpers/prisma";

// #389, second part: the list of chosen hours, removing a conflicting hour, the home-visit hint.
const ZONE = "Europe/Kyiv";
const COUNT = (n: number) => new RegExp(`(Hours chosen|Обрано годин): ${n}$`);

const prisma = createE2EPrismaClient();
test.afterAll(async () => {
  await prisma.$disconnect();
});

// The fixture recreates the masseur's slots, so the tests of this file run one after another.
test.describe.configure({ mode: "serial" });

/** Two hours in a row next week and two separate hours the week after. */
function chosenHours() {
  const nextMonday = DateTime.now().setZone(ZONE).plus({ weeks: 1 }).startOf("week");
  const laterMonday = nextMonday.plus({ weeks: 1 });
  const at = (day: DateTime, hour: number) => day.set({ hour }).toUTC().toJSDate();
  return {
    nextMonday: nextMonday.toISODate()!,
    laterMonday: laterMonday.toISODate()!,
    starts: [at(nextMonday, 10), at(nextMonday, 11), at(laterMonday, 10), at(laterMonday, 14)],
  };
}

async function seed(masseurEmail: string) {
  const masseur = await prisma.user.findUniqueOrThrow({
    where: { email_portal: { email: masseurEmail, portal: "masseur" } },
    select: { id: true },
  });
  const { starts, nextMonday, laterMonday } = chosenHours();
  await prisma.availabilitySlot.createMany({
    data: starts.map((start) => ({
      masseurId: masseur.id,
      start,
      end: new Date(start.getTime() + 60 * 60 * 1000),
    })),
    skipDuplicates: true,
  });
  return { masseurId: masseur.id, starts, nextMonday, laterMonday };
}

async function firstVisibleDay(page: Page) {
  return page.locator(".fc-col-header-cell[data-date]").first().getAttribute("data-date");
}

/** Choose the free hours of next week, then of the week after. */
async function chooseAll(page: Page) {
  await goToNextWeek(page);
  const free = page.locator(".fc-event-available");
  await expect(free).toHaveCount(2, { timeout: 15_000 });
  await free.nth(0).click();
  await free.nth(1).click();
  await goToNextWeek(page);
  await expect(free).toHaveCount(2, { timeout: 15_000 });
  await free.nth(0).click();
  await free.nth(1).click();
}

for (const viewport of [
  { name: "phone", width: 390, height: 800 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  for (const locale of ["en", "uk"] as const) {
    test(`chosen hours can be listed, removed and cleared (#389, ${locale}, ${viewport.name})`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(180_000);
      const fixture = await ensureBookingFixture("selectedHours");
      const { nextMonday, laterMonday } = await seed(fixture.masseurEmail);
      await page.context().addCookies([{ name: "serein-locale", value: locale, url: baseURL! }]);
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(`/client/masseur/${fixture.masseurSlug}`);
      await expect(page.getByRole("heading", { level: 1, name: fixture.masseurName })).toBeVisible({
        timeout: 20_000,
      });

      await chooseAll(page);
      const list = page.getByTestId("selected-hours");
      await expect(page.getByTestId("selected-hours-count")).toHaveText(COUNT(4));
      const rows = list.locator("li");
      await expect(rows).toHaveCount(4);
      // The rows are in time order: two next week, then two the week after.
      const texts = await rows.locator("span").filter({ hasText: /:/ }).allTextContents();
      expect(texts[0]).toContain("10:00");
      expect(texts[1]).toContain("11:00");
      expect(texts[3]).toContain("14:00");

      // "Go to week" shows the week of the first hour while the calendar is on a later one.
      expect(await firstVisibleDay(page)).toBe(laterMonday);
      await rows.nth(0).getByRole("button", { name: /^(Go to week|До тижня)/ }).click();
      await expect.poll(() => firstVisibleDay(page)).toBe(nextMonday);

      // Removing one hour keeps the others.
      await rows.nth(3).getByRole("button", { name: /^(Remove|Прибрати)/ }).click();
      await expect(page.getByTestId("selected-hours-count")).toHaveText(COUNT(3));
      await expect(rows).toHaveCount(3);

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);

      await page.getByRole("button", { name: /^(Clear all|Очистити все)$/ }).click();
      await expect(list).toHaveCount(0);
    });

    test(`a short home visit run is explained without blocking (#389, ${locale}, ${viewport.name})`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(180_000);
      const fixture = await ensureBookingFixture("selectedHours");
      await seed(fixture.masseurEmail);
      await page.context().addCookies([{ name: "serein-locale", value: locale, url: baseURL! }]);
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(`/client/masseur/${fixture.masseurSlug}`);
      await expect(page.getByRole("heading", { level: 1, name: fixture.masseurName })).toBeVisible({
        timeout: 20_000,
      });

      await page.getByRole("combobox", { name: /Place of service|Місце сеансу/ }).selectOption("home_visit");
      const hint = page.getByText(/needs at least 2 hours in a row|щонайменше 2 год поспіль/);
      await goToNextWeek(page);
      const free = page.locator(".fc-event-available");
      await expect(free).toHaveCount(2, { timeout: 15_000 });
      await free.nth(0).click();
      await expect(hint).toBeVisible();
      await free.nth(1).click();
      await expect(hint).toHaveCount(0);
      // Removing one of the two brings the hint back; the submit button is never disabled for it.
      await page
        .getByTestId("selected-hours")
        .locator("li")
        .first()
        .getByRole("button", { name: /^(Remove|Прибрати)/ })
        .click();
      await expect(hint).toBeVisible();
      await expect(page.getByRole("button", { name: /^(Book now|Забронювати)$/ })).toBeEnabled();
    });

    test(`an hour taken meanwhile is named and removed, the others stay (#389, ${locale}, ${viewport.name})`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(180_000);
      const fixture = await ensureBookingFixture("selectedHours");
      const { masseurId, starts } = await seed(fixture.masseurEmail);
      await page.context().addCookies([{ name: "serein-locale", value: locale, url: baseURL! }]);
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(`/client/masseur/${fixture.masseurSlug}`);
      await expect(page.getByRole("heading", { level: 1, name: fixture.masseurName })).toBeVisible({
        timeout: 20_000,
      });

      await chooseAll(page);
      await expect(page.getByTestId("selected-hours-count")).toHaveText(COUNT(4));
      await page.getByRole("combobox", { name: /Massage type|Вид масажу/ }).selectOption("classic");
      await page.getByRole("combobox", { name: /Place of service|Місце сеансу/ }).selectOption("private_office");

      // The masseur withdraws the second hour of next week and the later 14:00 one.
      await prisma.availabilitySlot.deleteMany({
        where: { masseurId, start: { in: [starts[1]!, starts[3]!] } },
      });
      await page.getByRole("button", { name: /^(Book now|Забронювати)$/ }).click();

      const lost = page.getByTestId("selected-hours-lost");
      await expect(lost).toBeVisible({ timeout: 15_000 });
      await expect(lost).toContainText("11:00");
      await expect(lost).toContainText("14:00");
      await expect(lost).not.toContainText("10:00");
      await expect(page.getByTestId("selected-hours-count")).toHaveText(COUNT(2));
      await expect(page.getByTestId("selected-hours").locator("li")).toHaveCount(2);
      // Nothing was booked for the failed attempt.
      expect(
        await prisma.booking.count({ where: { masseurId, status: "confirmed" } }),
      ).toBe(0);
    });
  }
}
