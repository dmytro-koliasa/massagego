import { expect, test } from "@playwright/test";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsClient } from "./helpers/client-auth";
import { createE2EPrismaClient } from "./helpers/prisma";

test("client can see, expand and manage upcoming sessions", async ({ page, browser }, testInfo) => {
  test.setTimeout(180_000);
  const fixture = await ensureBookingFixture("upcomingSessions");
  const db = createE2EPrismaClient();
  try {
    const client = await db.user.findUniqueOrThrow({ where: { email_portal: { email: "e2e-client-upcoming@test.local", portal: "client" } } });
    const masseur = await db.user.findUniqueOrThrow({ where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } } });
    const start = Date.parse(fixture.slotStartIso);
    await db.booking.createMany({ data: [1, 2, 3, 4].map(day => ({
      masseurId: masseur.id, clientUserId: client.id, clientName: "E2E Client", clientPhone: fixture.clientPhone,
      slotStart: new Date(start + day * 86_400_000), status: "confirmed" as const, massageType: "classic",
    })) });

    await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
    await page.goto("/client/dashboard", { waitUntil: "domcontentloaded" });
    const section = page.locator('section[aria-labelledby="upcoming-sessions-title"]');
    await expect(section.getByRole("heading", { name: /Next session|Найближчий сеанс/ })).toBeVisible({ timeout: 30_000 });
    await expect(section.getByRole("button", { name: /View session|Переглянути сеанс/ })).toHaveCount(4, { timeout: 30_000 });
    await page.screenshot({ path: testInfo.outputPath("upcoming-desktop.png"), fullPage: true });
    await page.getByRole("button", { name: "ENG", exact: true }).click();
    await expect(section.getByRole("heading", { name: "Next session" })).toBeVisible();
    await page.getByRole("button", { name: "\u0423\u041a\u0420", exact: true }).click();
    const otherZone = await browser.newContext({ timezoneId: "America/New_York", viewport: { width: 1280, height: 900 } });
    try {
      const otherPage = await otherZone.newPage();
      await signInAsClient(otherPage, fixture.clientPhone, fixture.clientPassword);
      const otherSection = otherPage.locator('section[aria-labelledby="upcoming-sessions-title"]');
      await expect(otherSection.getByText(/America\/New_York/).first()).toBeVisible({ timeout: 30_000 });
      await expect(otherSection.getByText(/Europe\/Kyiv/).first()).toBeVisible();
    } finally { await otherZone.close(); }
    await section.getByRole("button", { name: /Show all|Показати всі/ }).click();
    await expect(section.getByRole("button", { name: /View session|Переглянути сеанс/ })).toHaveCount(5);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: testInfo.outputPath("upcoming-mobile.png"), fullPage: true });
    await section.getByRole("button", { name: /View session|Переглянути сеанс/ }).first().focus();
    await page.keyboard.press("Enter");
    const details = page.getByRole("dialog");
    await expect(details.getByRole("heading", { name: /Session details|Деталі сеансу/ })).toBeVisible({ timeout: 30_000 });
    await details.getByRole("button", { name: /Cancel booking|Скасувати бронювання/ }).click();
    const cancel = page.getByRole("dialog").last();
    await cancel.locator("select").selectOption("changed_mind");
    await page.route("**/api/bookings/upcoming", route => route.abort());
    await cancel.getByRole("button", { name: /Cancel booking|Скасувати бронювання/ }).click();
    await expect(page.getByText(/Booking cancelled\.|Бронювання скасовано\./)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 20_000 });
    await expect(section.getByText(/may be out of date|\u043c\u043e\u0436\u0443\u0442\u044c \u0431\u0443\u0442\u0438 \u043d\u0435\u0430\u043a\u0442\u0443\u0430\u043b\u044c\u043d\u0438\u043c\u0438/)).toBeVisible({ timeout: 20_000 });
    await page.unroute("**/api/bookings/upcoming");
    await section.getByRole("button", { name: /Try again|\u0421\u043f\u0440\u043e\u0431\u0443\u0432\u0430\u0442\u0438 \u0449\u0435 \u0440\u0430\u0437/ }).click();
    await expect(section.getByText(/may be out of date|\u043c\u043e\u0436\u0443\u0442\u044c \u0431\u0443\u0442\u0438 \u043d\u0435\u0430\u043a\u0442\u0443\u0430\u043b\u044c\u043d\u0438\u043c\u0438/)).toHaveCount(0);
    await expect(section.getByRole("button", { name: /View session|\u041f\u0435\u0440\u0435\u0433\u043b\u044f\u043d\u0443\u0442\u0438 \u0441\u0435\u0430\u043d\u0441/ })).toHaveCount(4, { timeout: 20_000 });

    await db.notificationOutbox.deleteMany({ where: { OR: [{ userId: client.id }, { userId: masseur.id }] } });
    await db.booking.deleteMany({ where: { clientUserId: client.id } });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(section.getByText(/no upcoming sessions|немає запланованих сеансів/)).toBeVisible({ timeout: 30_000 });
    await expect(section.getByRole("link", { name: /Find a masseur|Знайти масажиста/ })).toHaveAttribute("href", "#client-masseurs");
    await db.booking.create({ data: { masseurId: masseur.id, clientUserId: client.id, clientName: "E2E Client", clientPhone: fixture.clientPhone, slotStart: new Date(Date.now() - 60 * 60_000 + 25_000), status: "confirmed" } });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(section.getByText(/In progress now|\u0417\u0430\u0440\u0430\u0437 \u0442\u0440\u0438\u0432\u0430\u0454/)).toBeVisible({ timeout: 30_000 });
    await expect(section.getByText(/no upcoming sessions|\u043d\u0435\u043c\u0430\u0454 \u0437\u0430\u043f\u043b\u0430\u043d\u043e\u0432\u0430\u043d\u0438\u0445 \u0441\u0435\u0430\u043d\u0441\u0456\u0432/)).toBeVisible({ timeout: 35_000 });
  } finally {
    await db.$disconnect();
  }
});
