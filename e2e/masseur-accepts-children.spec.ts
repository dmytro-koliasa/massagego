import { expect, test } from "@playwright/test";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";

/**
 * #279 — the masseur turns on "Accepts children" and the public card shows it.
 * Turning the flag off is covered by the integration test.
 */
const prisma = createE2EPrismaClient();

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("masseur turns on accepts children and the public card shows the label", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const fixture = await ensureBookingFixture("acceptsChildren");
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);

  const checkbox = page.getByRole("checkbox", {
    name: /Accepts children|Приймає дітей/i,
  });
  await expect(checkbox).not.toBeChecked();
  await checkbox.check();
  await page
    .getByRole("button", { name: /Save profile|Зберегти профіль/ })
    .click();
  await expect(
    page.getByText(/Profile saved\.|Профіль збережено\./),
  ).toBeVisible({ timeout: 20_000 });

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("checkbox", { name: /Accepts children|Приймає дітей/i }),
  ).toBeChecked();

  await prisma.user.update({
    where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
    data: { publicProfileEnabled: true },
  });

  await page.goto(`/masseur/${fixture.masseurSlug}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page.getByText(/Accepts children|Приймає дітей/),
  ).toBeVisible({ timeout: 20_000 });
});
