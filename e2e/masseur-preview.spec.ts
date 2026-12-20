/**
 * #384 — preview of the public card before and after publishing.
 */
import { hash } from "bcryptjs";
import { expect, test } from "@playwright/test";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";

const PASSWORD = "E2eMasseur123!";

for (const width of [390, 1280]) {
  test(`public profile preview at ${width}px`, async ({ page, browser }) => {
    test.setTimeout(120_000);
    const prisma = createE2EPrismaClient();
    const tag = `${width}-${Date.now()}`;
    const email = `e2e-preview-${tag}@test.local`;
    const slug = `e2e-preview-${tag}`;
    const masseur = await prisma.user.create({
      data: {
        portal: "masseur",
        name: "E2E Preview Masseur",
        email,
        slug,
        phone: `+38050${String(width).padStart(4, "0")}${String(Date.now()).slice(-3)}`,
        emailVerified: new Date(),
        passwordHash: await hash(PASSWORD, 10),
      },
    });

    try {
      await signInAsMasseur(page, email, PASSWORD);
      await page.goto("/masseur/dashboard?tab=profile");
      await page.setViewportSize({ width, height: 800 });
      const section = page.locator("section").filter({
        has: page.getByRole("heading", { name: "Видимість профілю" }),
      });
      const link = section.getByRole("textbox", { name: "Посилання на вашу публічну сторінку" });

      // Incomplete and switched off.
      await expect(section.getByText("Публічна сторінка: вимкнена.")).toBeVisible();
      await expect(section.getByText("Каталог: вашого профілю ще немає в каталозі.")).toBeVisible();
      await expect(section.locator('a[href="#profile-address"]').first()).toBeVisible();
      await expect(link).toHaveCount(0);

      await section.getByRole("link", { name: "Попередній перегляд" }).click();
      await expect(page).toHaveURL(/\/masseur\/preview$/);
      await expect(page.getByRole("note")).toContainText("Цю сторінку бачите лише ви.");
      await expect(page.getByRole("heading", { name: "E2E Preview Masseur" })).toBeVisible();
      await expect(page.locator("main")).not.toContainText(masseur.phone!);
      await expect(page.locator(`main a[href="/client/masseur/${slug}"]`)).toHaveCount(0);

      // Nobody else gets the preview, and the page stays closed to guests.
      const guest = await browser.newContext();
      const guestPage = await guest.newPage();
      await guestPage.goto("/masseur/preview");
      await expect(guestPage).toHaveURL(/\/masseur\/login/);
      expect((await guestPage.goto(`/masseur/${slug}`))?.status()).toBe(404);
      await guest.close();

      // Complete and switched on: the link appears.
      await prisma.user.update({
        where: { id: masseur.id },
        data: {
          publicProfileEnabled: true,
          cityPlaceId: "e2e-city",
          cityNameUk: "Київ",
          cityNameEn: "Kyiv",
          servicePlaces: '["private_office"]',
          massageTypes: '["classic"]',
          professionLabels: '["masseur"]',
          addresses: { create: { text: "Secret street 1", sortOrder: 0 } },
          availabilitySlots: {
            create: { start: new Date("2030-01-01T10:00:00Z"), end: new Date("2030-01-01T11:00:00Z") },
          },
        },
      });
      await page.goto("/masseur/dashboard?tab=profile", { waitUntil: "domcontentloaded" });
      await expect(section.getByText("Публічна сторінка: відкрита для всіх.")).toBeVisible();
      await expect(link).toHaveValue(new RegExp(`/masseur/${slug}$`));

      // Switching it off hides the link again.
      await section.getByRole("switch", { name: "Публічна сторінка" }).click();
      await expect(section.getByText("Публічна сторінка: вимкнена.")).toBeVisible();
      await expect(link).toHaveCount(0);

      await page.evaluate(() => {
        localStorage.setItem("serein-locale", "en");
        document.cookie = "serein-locale=en;path=/";
      });
      await page.goto("/masseur/preview");
      await expect(page.getByRole("note")).toContainText("Only you can see this page.");
      await expect(page.locator("main")).not.toContainText("Secret street");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
    } finally {
      await prisma.user.delete({ where: { id: masseur.id } });
      await prisma.$disconnect();
    }
  });
}
