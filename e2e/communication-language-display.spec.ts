import { openDashboardTab } from "./helpers/dashboard-tabs";
import { expect, test } from "@playwright/test";
import { goToNextWeek } from "./helpers/calendar";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";
import { revalidatePublicMasseurCard } from "./helpers/revalidate-public-masseur";

test("communication languages on profiles and both sides of a booking", async ({ page, request }) => {
  test.setTimeout(300_000);
  const fixture = await ensureBookingFixture("languageDisplay");
  const prisma = createE2EPrismaClient();
  try {
    await prisma.user.update({
      where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
      data: {
        publicProfileEnabled: true,
        communicationLanguages: JSON.stringify(["it", "pl", "uk", "en", "de", "es", "fr", "pt"]),
      },
    });
    await prisma.user.update({
      where: { email_portal: { email: "e2e-client-language-display@test.local", portal: "client" } },
      data: { communicationLanguages: '["de"]' },
    });
  } finally {
    await prisma.$disconnect();
  }
  await revalidatePublicMasseurCard(request, fixture.masseurSlug);
  const name = /Communication languages|Мови спілкування/;
  const badges = page.getByRole("list", { name }).getByRole("listitem");
  await page.goto(`/en/masseur/${fixture.masseurSlug}`);
  await expect(badges).toHaveCount(8);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(badges).toHaveText(["Italian", "Polish", "Ukrainian"]);
  const toggle = page.getByRole("button", { name: /Show all languages|Show fewer languages/ });
  await expect(toggle).toContainText("+5");
  await toggle.focus();
  await toggle.press("Enter");
  await expect(badges).toHaveCount(8);
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await expect(badges).toHaveCount(3);

  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto(`/client/masseur/${fixture.masseurSlug}`);
  await expect(badges).toHaveCount(8);
  await page.goto("/client/dashboard");
  await expect(badges).toHaveCount(0);
  if (fixture.needsNextWeek) await goToNextWeek(page, "last");
  await page.locator(".fc-event-booked-mine").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(fixture.masseurName, { exact: true })).toBeVisible();
  await expect(badges).toHaveCount(8);

  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await openDashboardTab(page, "schedule");
  if (fixture.needsNextWeek) await goToNextWeek(page);
  await page.locator(".fc-event-booked").first().click();
  await expect(dialog.getByRole("list", { name })).toHaveText(/German|Німецька/);
});
