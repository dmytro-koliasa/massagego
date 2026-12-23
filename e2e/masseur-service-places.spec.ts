import { expect, test } from "@playwright/test";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";

/**
 * #282 — the masseur chooses place types and keeps more than one address.
 * A home-visit-only profile with no address is covered by the integration test.
 */
const prisma = createE2EPrismaClient();

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("masseur saves place types and a second address", async ({ page }) => {
  test.setTimeout(180_000);
  const fixture = await ensureBookingFixture("servicePlaces");
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await page.goto("/masseur/dashboard?tab=profile");

  const office = page.getByRole("checkbox", {
    name: /Private office|Приватний кабінет/,
  });
  const sports = page.getByRole("checkbox", {
    name: /Sports center|Спортивний центр/,
  });
  await expect(office).toBeChecked();
  await sports.check();

  // Addresses are always editable inputs now; there is no "Edit address" step.
  await page
    .getByRole("button", { name: /Add address|Додати адресу/ })
    .click();
  await page.getByRole("textbox", { name: /Address 2|Адреса 2/ }).fill("2 E2E Lane");

  await page
    .getByRole("button", { name: /Save changes|Зберегти зміни/ })
    .click();
  await expect(
    page.getByText(/Profile saved\.|Профіль збережено\./),
  ).toBeVisible({ timeout: 20_000 });

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(sports).toBeChecked();
  await expect(page.getByRole("textbox", { name: /Address 1|Адреса 1/ })).toHaveValue("1 E2E Street");
  await expect(page.getByRole("textbox", { name: /Address 2|Адреса 2/ })).toHaveValue("2 E2E Lane");

  await prisma.user.update({
    where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
    data: { publicProfileEnabled: true },
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/masseur/${fixture.masseurSlug}`, {
    waitUntil: "domcontentloaded",
  });
  const placeLabels = page.getByTestId("service-place-labels");
  const sportsLabel = placeLabels.getByText(/Sports center|Спортивний центр/);
  const officeLabel = placeLabels.getByText(/Private office|Приватний кабінет/);
  await expect(sportsLabel).toBeVisible({ timeout: 20_000 });
  await expect(officeLabel).toBeVisible();

  const html = await page.content();
  expect(html).not.toContain("1 E2E Street");
  expect(html).not.toContain("2 E2E Lane");

  async function expectLabelsFit() {
    for (const label of [sportsLabel, officeLabel]) {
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
});
