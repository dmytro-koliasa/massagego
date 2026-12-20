import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";

test("client writes, edits, and deletes a review and the masseur replies", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("book");
  const body = `E2E review ${Date.now()}`;
  const edited = `${body} edited`;
  const reply = `E2E reply ${Date.now()}`;

  const prisma = createE2EPrismaClient();
  try {
    const masseur = await prisma.user.findFirst({
      where: { email: fixture.masseurEmail, portal: "masseur" },
      select: { id: true },
    });
    if (masseur) {
      await prisma.masseurReview.deleteMany({ where: { masseurId: masseur.id } });
    }
    await prisma.user.updateMany({
      where: { email: fixture.masseurEmail, portal: "masseur" },
      data: { publicProfileEnabled: true },
    });
  } finally {
    await prisma.$disconnect();
  }

  await page.goto(`/masseur/${fixture.masseurSlug}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator("#new-review")).toHaveCount(0);

  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto(`/client/masseur/${fixture.masseurSlug}`, {
    waitUntil: "domcontentloaded",
  });
  const form = page.locator("#new-review");
  await expect(form).toBeVisible({ timeout: 20_000 });
  await form.getByLabel(/Text|Текст/i).fill(body);
  await form.locator('input[value="5"]').check({ force: true });
  await form.getByRole("button", { name: /^Save$|^Зберегти$/i }).click();
  await expect(page.getByText(body)).toBeVisible({ timeout: 15_000 });

  const row = page.locator("li", { hasText: body });
  await row.getByRole("button", { name: /^Edit$|^Редагувати$/i }).click();
  await row.getByLabel(/Text|Текст/i).fill(edited);
  await row.getByRole("button", { name: /^Save$|^Зберегти$/i }).click();
  await expect(page.getByText(edited)).toBeVisible({ timeout: 15_000 });

  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await page.goto("/masseur/dashboard?tab=profile");
  const masseurRow = page.locator("li", { hasText: edited });
  await expect(masseurRow).toBeVisible({ timeout: 20_000 });
  await masseurRow.getByRole("button", { name: /^Reply$|^Відповісти$/i }).click();
  await masseurRow.getByLabel(/Text|Текст/i).fill(reply);
  await masseurRow.getByRole("button", { name: /^Save$|^Зберегти$/i }).click();
  await expect(page.getByText(reply)).toBeVisible({ timeout: 15_000 });

  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto(`/client/masseur/${fixture.masseurSlug}`, {
    waitUntil: "domcontentloaded",
  });
  const editedRow = page.locator("li", { hasText: edited });
  await editedRow.getByRole("button", { name: /^Delete$|^Видалити$/i }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /^Delete$|^Видалити$/i }).click();
  await expect(page.getByText(edited)).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByText(reply)).toHaveCount(0);
});
