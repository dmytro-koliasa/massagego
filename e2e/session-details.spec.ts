import { expect, test } from "@playwright/test";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsClient } from "./helpers/client-auth";
import { signInAsMasseur } from "./helpers/masseur-auth";

test("session details are available to each participant on mobile and desktop", async ({ browser }, testInfo) => {
  test.setTimeout(240_000);
  const fixture = await ensureBookingFixture("sessionsCancel");
  expect(fixture.bookingId).toBeTruthy();
  const client = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const masseur = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    const clientPage = await client.newPage();
    await signInAsClient(clientPage, fixture.clientPhone, fixture.clientPassword);
    await clientPage.setViewportSize({ width: 390, height: 844 });
    await clientPage.goto(`/client/sessions/${fixture.bookingId}`);
    await expect(async () => {
      const retry = clientPage.getByRole("button", { name: /Try again|\u0421\u043f\u0440\u043e\u0431\u0443\u0432\u0430\u0442\u0438 \u0449\u0435 \u0440\u0430\u0437/i });
      if (await retry.isVisible()) await retry.click();
      await expect(clientPage.getByRole("heading", { name: /Session details|\u0414\u0435\u0442\u0430\u043b\u0456 \u0441\u0435\u0430\u043d\u0441\u0443/i })).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 90_000 });
    await expect(clientPage.getByText(fixture.masseurName).first()).toBeVisible();
    await clientPage.screenshot({ path: testInfo.outputPath("client-session-mobile.png"), fullPage: true });
    const masseurPage = await masseur.newPage();
    await signInAsMasseur(masseurPage, fixture.masseurEmail, fixture.masseurPassword, { skipChrome: true });
    await masseurPage.goto(`/masseur/dashboard/sessions/${fixture.bookingId}`);
    await expect(masseurPage.getByRole("heading", { name: /Session details|\u0414\u0435\u0442\u0430\u043b\u0456 \u0441\u0435\u0430\u043d\u0441\u0443/i })).toBeVisible({ timeout: 30_000 });
    await expect(masseurPage.getByRole("button", { name: /Make available|\u0417\u0440\u043e\u0431\u0438\u0442\u0438 \u0434\u043e\u0441\u0442\u0443\u043f\u043d\u0438\u043c/i })).toBeVisible({ timeout: 30_000 });
    await masseurPage.screenshot({ path: testInfo.outputPath("masseur-session-desktop.png"), fullPage: true });
  } finally { await client.close(); await masseur.close(); }
});
