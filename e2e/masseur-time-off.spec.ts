/**
 * #383 — time off: conflicts first, hidden hours, removal.
 */
import { hash } from "bcryptjs";
import { DateTime } from "luxon";
import { expect, test } from "@playwright/test";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";

const PASSWORD = "E2eMasseur123!";
const ZONE = "Europe/Kyiv";

for (const width of [390, 1280]) {
  test(`time off at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    const prisma = createE2EPrismaClient();
    const tag = `${width}-${Date.now()}`;
    const email = `e2e-time-off-${tag}@test.local`;
    const day = DateTime.now().setZone(ZONE).plus({ days: 10 }).startOf("day");
    const at = (hour: number) => day.set({ hour }).toJSDate();
    const masseur = await prisma.user.create({
      data: {
        portal: "masseur",
        name: "E2E Time Off Masseur",
        email,
        emailVerified: new Date(),
        passwordHash: await hash(PASSWORD, 10),
        timezone: ZONE,
      },
    });

    try {
      await prisma.availabilitySlot.createMany({
        data: [10, 11].map((hour) => ({ masseurId: masseur.id, start: at(hour), end: at(hour + 1) })),
      });
      const booking = await prisma.booking.create({
        data: { masseurId: masseur.id, clientName: "Busy Guest", clientPhone: "+380501000555", slotStart: at(11) },
      });
      await signInAsMasseur(page, email, PASSWORD);
      await page.goto("/masseur/dashboard?tab=schedule");
      await page.setViewportSize({ width, height: 800 });
      const block = page.locator("#time-off");
      await expect(block.getByText("Перерв не заплановано.")).toBeVisible();

      const check = async () => {
        await block.getByLabel("З дати").fill(day.toISODate()!);
        await block.getByLabel("По дату").fill(day.toISODate()!);
        await block.getByRole("button", { name: "Перевірити" }).click();
      };
      await check();
      await expect(block.getByRole("status")).toContainText("вільних годин: 1");
      await expect(block.getByRole("link", { name: /Busy Guest/ })).toHaveAttribute(
        "href",
        `/masseur/dashboard/sessions/${booking.id}`,
      );
      await expect(block.getByRole("button", { name: "Увімкнути перерву" })).toHaveCount(0);

      await prisma.booking.update({ where: { id: booking.id }, data: { status: "cancelled" } });
      await block.getByRole("button", { name: "Перевірити" }).click();
      await block.getByRole("button", { name: "Увімкнути перерву" }).click();
      const list = block.getByRole("list", { name: "Заплановані перерви" });
      await expect(list.getByRole("listitem")).toHaveCount(1);
      expect(await prisma.availabilitySlot.count({ where: { masseurId: masseur.id } })).toBe(2);

      // The calendar shows the period instead of the hidden hours.
      await page.goto(`/masseur/dashboard?slot=${encodeURIComponent(at(10).toISOString())}`);
      const calendar = page.locator("#masseur-availability");
      await expect(calendar.locator(".fc-event-time-off").first()).toBeVisible();
      await expect(calendar.locator(".fc-event-available")).toHaveCount(0);
      await expect(calendar.getByText("Цього тижня ще немає слотів")).toHaveCount(0);

      await list.getByRole("button", { name: "Прибрати" }).click();
      await expect(block.getByText("Перерв не заплановано.")).toBeVisible();
      await expect(calendar.locator(".fc-event-time-off")).toHaveCount(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);

      await page.evaluate(() => {
        localStorage.setItem("serein-locale", "en");
        document.cookie = "serein-locale=en;path=/";
      });
      await page.reload();
      await expect(page.getByRole("heading", { name: "Time off and breaks" })).toBeVisible();
    } finally {
      await prisma.booking.deleteMany({ where: { masseurId: masseur.id } });
      await prisma.user.delete({ where: { id: masseur.id } });
      await prisma.$disconnect();
    }
  });
}
