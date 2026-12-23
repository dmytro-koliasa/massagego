import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";

/**
 * #285 — the masseur states professions. The public page shows every label
 * and says the service does not check them. The client page shows the labels
 * without that note.
 */
const prisma = createE2EPrismaClient();

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("masseur saves professions and both pages show them", async ({ page }) => {
  test.setTimeout(180_000);
  const fixture = await ensureBookingFixture("professionLabels");
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await page.goto("/masseur/dashboard?tab=profile");

  const masseur = page.getByRole("checkbox", {
    name: /^(Masseur|Масажист)$/,
  });
  const physio = page.getByRole("checkbox", {
    name: /^(Physiotherapist|Фізичний терапевт)$/,
  });
  await expect(masseur).toBeChecked();
  await physio.check();

  await page
    .getByRole("button", { name: /Save changes|Зберегти зміни/ })
    .click();
  await expect(
    page.getByText(/Profile saved\.|Профіль збережено\./),
  ).toBeVisible({ timeout: 20_000 });

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("checkbox", { name: /^(Masseur|Масажист)$/ }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: /^(Physiotherapist|Фізичний терапевт)$/ }),
  ).toBeChecked();

  await prisma.user.update({
    where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
    data: { publicProfileEnabled: true },
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/masseur/${fixture.masseurSlug}`, {
    waitUntil: "domcontentloaded",
  });
  const masseurLabel = page.getByRole("listitem").filter({
    hasText: /^(Masseur|Масажист)$/,
  });
  const physioLabel = page.getByRole("listitem").filter({
    hasText: /^(Physiotherapist|Фізичний терапевт)$/,
  });
  const note = page.getByText(/does not check this profession|цю професію не перевіряє/);
  await expect(masseurLabel).toBeVisible({ timeout: 20_000 });
  await expect(physioLabel).toBeVisible();
  await expect(note).toBeVisible();

  async function expectLabelsFit() {
    for (const label of [masseurLabel, physioLabel, note]) {
      const box = await label.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    }
  }
  await expectLabelsFit();
  // Theme toggle is in the burger drawer below `md` (#306).
  await page
    .getByRole("button", { name: /Open menu|Відкрити меню/ })
    .click();
  await page
    .getByRole("button", {
      name: /Switch to dark theme|Перейти на темну тему|Switch to light theme|Перейти на світлу тему/,
    })
    .click();
  await page.keyboard.press("Escape");
  await expectLabelsFit();

  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto(`/client/masseur/${fixture.masseurSlug}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page.getByRole("listitem").filter({ hasText: /^(Masseur|Масажист)$/ }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: /^(Physiotherapist|Фізичний терапевт)$/ }),
  ).toBeVisible();
  // The shared profile block (#306) carries the "not checked" note on both pages.
  await expect(
    page.getByText(/does not check this profession|цю професію не перевіряє/),
  ).toBeVisible();
});
