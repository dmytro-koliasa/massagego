import { expect, test } from "@playwright/test";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";

/**
 * #278 — the masseur sets years of experience and the public card shows the label.
 * Clearing the field is covered by the integration test.
 */
const prisma = createE2EPrismaClient();

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("masseur sets years of experience and the public card shows the label", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("yearsOfExperience");
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await page.goto("/masseur/dashboard?tab=profile");

  const years = page.getByLabel(/Years of experience|Стаж, років/i);
  await years.fill("5");
  await page
    .getByRole("button", { name: /Save changes|Зберегти зміни/ })
    .click();
  await expect(
    page.getByText(/Profile saved\.|Профіль збережено\./),
  ).toBeVisible({ timeout: 20_000 });

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByLabel(/Years of experience|Стаж, років/i)).toHaveValue("5");

  await prisma.user.update({
    where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
    data: { publicProfileEnabled: true },
  });

  await page.goto(`/masseur/${fixture.masseurSlug}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page.getByText(/5 years of experience|5 років досвіду/),
  ).toBeVisible({ timeout: 20_000 });
});
