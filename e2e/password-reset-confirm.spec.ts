import { expect, test, type Page } from "@playwright/test";
import { hash } from "bcryptjs";
import { insertPasswordResetToken } from "./helpers/auth-tokens";
import { signInAsClient } from "./helpers/client-auth";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";

const NEW_PASSWORD = "E2eReset123!";

async function seedPortalUser(portal: "client" | "masseur") {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 900) + 100}`;
  const passwordHash = await hash("E2eOld123!", 12);
  const prisma = createE2EPrismaClient();
  try {
    if (portal === "client") {
      const phone = `+38067${stamp.slice(-7).padStart(7, "0")}`;
      const user = await prisma.user.create({
        data: {
          email: `e2e-reset-client-${stamp}@test.local`,
          portal: "client",
          name: "E2E Reset Client",
          phone,
          passwordHash,
          emailVerified: new Date(),
          cityPlaceId: "e2e-place-kyiv",
          cityCountryCode: "UA",
          cityNameEn: "Kyiv",
          cityNameUk: "Київ",
        },
        select: { id: true },
      });
      return { id: user.id, phone, email: "" };
    }
    const email = `e2e-reset-masseur-${stamp}@test.local`;
    const user = await prisma.user.create({
      data: {
        email,
        portal: "masseur",
        name: "E2E Reset Masseur",
        phone: `+38068${stamp.slice(-7).padStart(7, "0")}`,
        passwordHash,
        emailVerified: new Date(),
        cityPlaceId: "e2e-place-kyiv",
        cityCountryCode: "UA",
        cityNameEn: "Kyiv",
        cityNameUk: "Київ",
      },
      select: { id: true },
    });
    return { id: user.id, phone: "", email };
  } finally {
    await prisma.$disconnect();
  }
}

async function saveNewPassword(page: Page, tokenUrl: string) {
  await page.goto(tokenUrl, { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: /Set a New Password|Новий пароль/i }),
  ).toBeVisible({ timeout: 20_000 });
  await page.locator("#password").fill(NEW_PASSWORD);
  await page.locator("#passwordConfirm").fill(NEW_PASSWORD);
  await page
    .getByRole("button", { name: /Save New Password|Зберегти новий пароль/i })
    .click();
  await expect(
    page.getByText(
      /Password updated\. Sign in with your new password\.|Пароль оновлено\./i,
    ),
  ).toBeVisible({ timeout: 15_000 });
}

test("client and masseur can set a new password from the reset link and sign in", async ({
  page,
}) => {
  test.setTimeout(120_000);

  const client = await seedPortalUser("client");
  const clientToken = await insertPasswordResetToken(client.id);
  await saveNewPassword(page, `/client/login?resetToken=${clientToken}`);
  await signInAsClient(page, client.phone, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/client\/dashboard/);

  const masseur = await seedPortalUser("masseur");
  const masseurToken = await insertPasswordResetToken(masseur.id);
  await saveNewPassword(page, `/masseur/login?resetToken=${masseurToken}`);
  await signInAsMasseur(page, masseur.email, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/masseur\/dashboard/);
});
