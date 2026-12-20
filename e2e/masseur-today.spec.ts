/**
 * #378 — the "Today" block on the masseur dashboard.
 */
import { hash } from "bcryptjs";
import { DateTime } from "luxon";
import { expect, test } from "@playwright/test";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";

const PASSWORD = "E2eMasseur123!";

/** A fixed-offset zone where it is about noon, so "today" has a past and a future. */
function noonZone() {
  const offset = 12 - new Date().getUTCHours();
  return offset === 0 ? "Etc/GMT" : `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`;
}

for (const width of [390, 1280]) {
  test(`today block at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    const prisma = createE2EPrismaClient();
    const tag = `${width}-${Date.now()}`;
    const zone = noonZone();
    const dayStart = DateTime.now().setZone(zone).startOf("day");
    const at = (hour: number) => dayStart.plus({ hours: hour }).toJSDate();
    const email = `e2e-today-${tag}@test.local`;
    const masseur = await prisma.user.create({
      data: {
        portal: "masseur",
        name: "E2E Today Masseur",
        email,
        emailVerified: new Date(),
        passwordHash: await hash(PASSWORD, 10),
        timezone: zone,
      },
    });
    const client = await prisma.user.create({
      data: { portal: "client", name: "Today Client", email: `e2e-today-client-${tag}@test.local` },
    });

    try {

      await signInAsMasseur(page, email, PASSWORD);
      const block = page.locator("#today");
      await expect(block.getByRole("heading", { name: "Сьогодні" })).toBeVisible();
      await expect(block.getByText("На сьогодні немає опублікованих годин.")).toBeVisible();

      const refresh = block.getByRole("button", { name: "Оновити" });
      await prisma.availabilitySlot.createMany({
        data: [9, 14, 15, 17, 18].map((hour) => ({
          masseurId: masseur.id,
          start: at(hour),
          end: at(hour + 1),
        })),
      });
      await refresh.click();
      await expect(block.getByText("Сьогодні записів немає.")).toBeVisible();

      const base = { masseurId: masseur.id, clientPhone: "+380501000099" };
      await prisma.booking.create({
        data: { ...base, clientName: "Walk Guest", slotStart: at(9) },
      });
      for (const hour of [14, 15]) {
        await prisma.booking.create({
          data: {
            ...base,
            clientUserId: client.id,
            clientName: "Today Client",
            bookingGroupId: `today-${tag}`,
            servicePlace: "home_visit",
            slotStart: at(hour),
          },
        });
      }
      await refresh.click();

      const schedule = block.getByRole("list", { name: "Розклад на сьогодні" });
      const rows = schedule.getByRole("listitem");
      await expect(rows).toHaveCount(3);
      await expect(rows.nth(0)).toContainText("09:00–10:00");
      await expect(rows.nth(0)).toContainText("Ручний запис");
      await expect(rows.nth(0)).toContainText("(завершено)");
      await expect(rows.nth(1)).toContainText("14:00–16:00");
      await expect(rows.nth(1)).toContainText("Today Client");
      await expect(rows.nth(2)).toContainText("17:00–19:00");
      await expect(rows.nth(2)).toContainText("Вільно");
      await expect(
        block.getByRole("list", { name: "Зміни за останні 24 години" }),
      ).toContainText("Новий запис: Today Client");

      await rows.nth(2).getByRole("link", { name: "Показати в календарі" }).click();
      await expect(page.locator("#masseur-availability")).toBeInViewport();
      await expect(page).toHaveURL(/\/masseur\/dashboard\?tab=schedule$/);
      await page.goBack();

      await rows.nth(1).getByRole("link", { name: "Картка сеансу" }).click();
      await expect(page).toHaveURL(/\/masseur\/dashboard\/sessions\//);
      await page.goBack();

      await page.context().addCookies([
        { name: "serein-locale", value: "en", url: page.url() },
      ]);
      await page.evaluate(() => localStorage.setItem("serein-locale", "en"));
      await page.reload();
      await expect(block.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
      await expect(block.getByRole("list", { name: "Today’s schedule" })).toContainText("Manual booking");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
    } finally {
      await prisma.booking.deleteMany({ where: { masseurId: masseur.id } });
      await prisma.user.deleteMany({ where: { id: { in: [masseur.id, client.id] } } });
      await prisma.$disconnect();
    }
  });
}
