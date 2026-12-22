import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";

// #388: the "Cancelled" tab of "My sessions" lists recent cancellations.
const TAB = /^(Cancelled|Скасовані)$/;
const REBOOK = /Book again|Записатися знову/;
const NOTE = /kept for 7 days|зберігаються 7 днів/;
const EMPTY = /No cancellations in the last 7 days|За останні 7 днів скасувань немає/;
const BY_YOU = /by you|вами/;
const REASON = /I can’t make it|Не можу прийти/;

// The fixture recreates its booking, so the tests of this file run one after another.
test.describe.configure({ mode: "serial" });

for (const viewport of [
  { name: "phone", width: 390, height: 800 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  for (const locale of ["en", "uk"] as const) {
    test(`the Cancelled tab lists a cancellation and opens its details (#388, ${locale}, ${viewport.name})`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(150_000);
      const fixture = await ensureBookingFixture("slotDeepLinkPulse");
      await page.context().addCookies([{ name: "serein-locale", value: locale, url: baseURL! }]);
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/client", { waitUntil: "domcontentloaded" });

      const tab = page.getByRole("tab", { name: TAB });
      await expect(tab).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("tab", { selected: true })).not.toHaveText(TAB);
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");

      // The note names the period and the card shows who cancelled and why.
      await expect(page.getByText(NOTE)).toBeVisible({ timeout: 20_000 });
      const card = page.getByRole("tabpanel").getByRole("button", { name: /Pulse Masseur/ }).first();
      await expect(card).toBeVisible({ timeout: 20_000 });
      await expect(card).toContainText(BY_YOU);
      await expect(card).toContainText(REASON);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);

      // The details open and offer to book again, without a second cancellation.
      await card.click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("link", { name: REBOOK })).toBeVisible({ timeout: 20_000 });
      await expect(dialog.getByRole("button", { name: /^(Cancel booking|Скасувати)/ })).toHaveCount(0);
    });
  }
}

test("an empty history explains the period (#388)", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("favorites");
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto("/client", { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: TAB }).click({ timeout: 30_000 });
  await expect(page.getByText(EMPTY)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(NOTE)).toBeVisible();
});
