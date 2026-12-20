import { expect, test } from "@playwright/test";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";

test("masseur edits communication languages and reloads the saved selection", async ({ page }) => {
  test.setTimeout(180_000);
  const fixture = await ensureBookingFixture("communicationLanguages");
  const prisma = createE2EPrismaClient();
  try {
    await prisma.user.update({
      where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
      data: { communicationLanguages: "[]" },
    });
  } finally {
    await prisma.$disconnect();
  }
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await page.goto("/masseur/dashboard?tab=profile");
  const search = page.getByRole("combobox", {
    name: /Preferred language for communication|Бажана мова спілкування/,
  });
  await search.fill("Italian");
  await page.getByRole("option", { name: /Italian|Італійська/ }).click();
  await search.fill("Polish");
  await search.press("Enter");
  const italian = page.getByRole("button", { name: /Remove Italian|Прибрати Італійська/ });
  const polish = page.getByRole("button", { name: /Remove Polish|Прибрати Польська/ });
  await expect(polish).toBeVisible();
  await italian.click();
  await expect(italian).toHaveCount(0);
  await page.getByRole("button", { name: /Save changes|Зберегти зміни/ }).click();
  await expect(page.getByText(/Profile saved\.|Профіль збережено\./)).toBeVisible({ timeout: 20_000 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(polish).toBeVisible();
  await expect(italian).toHaveCount(0);
});
