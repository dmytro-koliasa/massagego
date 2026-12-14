import { expect, test } from "@playwright/test";
import { insertEmailVerifyToken } from "./helpers/auth-tokens";
import { signInAsClient } from "./helpers/client-auth";
import { clearAuthRateLimits } from "./helpers/clear-auth-rate-limits";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { createE2EPrismaClient } from "./helpers/prisma";

test("a new masseur stays out of the catalog until the email is verified", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await clearAuthRateLimits();
  const fixture = await ensureBookingFixture("book");
  const stamp = `${Date.now()}${Math.floor(Math.random() * 900) + 100}`;
  const name = `E2E Catalog ${stamp.slice(-6)}`;
  const email = `e2e-catalog-${stamp}@test.local`;
  const password = "E2eMasseur123!";
  const phone = `+38063${stamp.slice(-7).padStart(7, "0")}`;

  await page.goto("/masseur/login", { waitUntil: "domcontentloaded" });
  const registerTab = page.getByRole("tab", {
    name: /Register new user|Зареєструвати нового користувача/i,
  });
  if ((await registerTab.getAttribute("aria-selected")) !== "true") {
    await registerTab.click();
  }
  await expect(page.locator("form[data-hydrated='true']")).toBeVisible({
    timeout: 30_000,
  });
  await page.locator("#name").fill(name);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("#passwordConfirm").fill(password);
  const registerResponse = page.waitForResponse(
    (res) =>
      res.url().includes("/api/auth/register") &&
      res.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: /Create account|Створити акаунт/i })
    .click();
  const registration = await registerResponse;
  expect(registration.ok()).toBeTruthy();
  await expect(page).toHaveURL(/\/masseur\/dashboard/, { timeout: 30_000 });
  if (!(await registration.json()).verification.sent) {
    await expect(page.locator("#email-verification")).toContainText(/account was created|Акаунт створено/);
  }

  const prisma = createE2EPrismaClient();
  let masseurId = "";
  try {
    const masseur = await prisma.user.findFirstOrThrow({
      where: { email, portal: "masseur" },
      select: { id: true, emailVerified: true },
    });
    masseurId = masseur.id;
    expect(masseur.emailVerified).toBeNull();
    const start = new Date();
    start.setUTCDate(start.getUTCDate() + 14);
    start.setUTCMinutes(0, 0, 0);
    await prisma.user.update({
      where: { id: masseur.id },
      data: {
        phone,
        slug: `e2e-catalog-${stamp.slice(-6)}`,
        cityPlaceId: "e2e-place-kyiv",
        cityCountryCode: "UA",
        cityNameEn: "Kyiv",
        cityNameUk: "Київ",
        servicePlaces: '["private_office"]',
        massageTypes: '["classic"]',
        professionLabels: '["masseur"]',
        addresses: { create: [{ text: "9 Catalog Lane", sortOrder: 0 }] },
        availabilitySlots: {
          create: [{ start, end: new Date(start.getTime() + 60 * 60 * 1000) }],
        },
      },
    });
  } finally {
    await prisma.$disconnect();
  }

  const client = await browser.newPage();
  await signInAsClient(client, fixture.clientPhone, fixture.clientPassword);
  await client.goto("/client/dashboard?city=all", {
    waitUntil: "domcontentloaded",
  });
  await expect(client.getByText(name)).toHaveCount(0);

  const token = await insertEmailVerifyToken(masseurId);
  await page.goto(`/api/auth/verify-email?token=${token}`, {
    waitUntil: "domcontentloaded",
  });

  await client.reload({ waitUntil: "domcontentloaded" });
  await expect(client.getByText(name)).toBeVisible({ timeout: 20_000 });
  await client.close();
});
