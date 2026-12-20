/**
 * #390 — Today, Schedule and Profile tabs: links, drafts and the save bar.
 */
import { hash } from "bcryptjs";
import { DateTime } from "luxon";
import { expect, test } from "@playwright/test";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";

const PASSWORD = "E2eMasseur123!";
const ZONE = "Europe/Kyiv";

for (const width of [320, 1280]) {
  test(`dashboard tabs at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    const prisma = createE2EPrismaClient();
    const email = `e2e-tabs-${width}-${Date.now()}@test.local`;
    const day = DateTime.now().setZone(ZONE).plus({ days: 10 }).startOf("day");
    const masseur = await prisma.user.create({
      data: {
        portal: "masseur",
        name: "E2E Tabs Masseur",
        email,
        emailVerified: new Date(),
        passwordHash: await hash(PASSWORD, 10),
        timezone: ZONE,
      },
    });

    try {
      await prisma.availabilitySlot.create({
        data: {
          masseurId: masseur.id,
          start: day.set({ hour: 10 }).toJSDate(),
          end: day.set({ hour: 11 }).toJSDate(),
        },
      });
      await signInAsMasseur(page, email, PASSWORD);
      await page.setViewportSize({ width, height: 800 });

      const tab = (name: RegExp) => page.getByRole("tab", { name });
      const today = tab(/^(Сьогодні|Today)/);
      const schedule = tab(/^(Розклад|Schedule)/);
      const profile = tab(/^(Профіль|Profile)/);
      const save = page.getByRole("button", { name: /Save changes|Зберегти зміни/ });
      const calendar = page.locator("#masseur-availability");

      await expect(today).toHaveAttribute("aria-selected", "true");
      await expect(calendar).toBeHidden();
      await expect(save).toHaveCount(0);

      // A draft in the profile is marked on its tab and keeps the save bar on Today.
      await profile.click();
      await expect(page).toHaveURL(/tab=profile/);
      await page.locator("#profile-name").fill("Renamed Masseur");
      await schedule.click();
      await expect(calendar).toBeVisible();
      await expect(profile).toHaveAccessibleName(/незбережені зміни|unsaved changes/);
      await today.click();
      await expect(save).toBeVisible();

      // Back returns to the previous tab; arrow keys move between tabs.
      await page.goBack();
      await expect(schedule).toHaveAttribute("aria-selected", "true");
      await schedule.press("ArrowRight");
      await expect(profile).toHaveAttribute("aria-selected", "true");
      await expect(page.locator("#profile-name")).toHaveValue("Renamed Masseur");

      // A link to an hour opens the schedule on its week.
      await page.goto(`/masseur/dashboard?slot=${encodeURIComponent(day.set({ hour: 10 }).toUTC().toISO()!)}`);
      await expect(schedule).toHaveAttribute("aria-selected", "true");
      await expect(calendar.locator(".fc-event-available").first()).toBeVisible();
      await expect(page).toHaveURL(/tab=schedule/);

      await page.goto("/masseur/dashboard#reviews");
      await expect(profile).toHaveAttribute("aria-selected", "true");
      await expect(page.locator("#reviews")).toBeFocused();
      await page.goto("/masseur/dashboard#bulk-cancel");
      await expect(schedule).toHaveAttribute("aria-selected", "true");
      await expect(page.locator("#bulk-cancel")).toBeInViewport();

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
      await expect(tab(/^Schedule/)).toHaveAttribute("aria-selected", "true");
    } finally {
      await prisma.user.delete({ where: { id: masseur.id } });
      await prisma.$disconnect();
    }
  });
}
