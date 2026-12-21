import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";

// #382: "Book again" from a past session presets what the masseur still offers.
const TYPE = /Massage type|Вид масажу/;
const PLACE = /Place of service|Місце сеансу/;
const NOTE = /^(Note|Нотатка)/;
const REBOOK = /Book again|Записатися знову/;
const DROPPED = /no longer offered|більше не пропонуються/;

// The fixture recreates its booking, so the tests of this file run one after another.
test.describe.configure({ mode: "serial" });

for (const viewport of [
  { name: "phone", width: 390, height: 800 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  for (const locale of ["en", "uk"] as const) {
    test(`book again presets the form and asks for the rest (#382, ${locale}, ${viewport.name})`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(150_000);
      // The fixture seeds a cancelled session with a masseur who offers one type and one place.
      const fixture = await ensureBookingFixture("slotDeepLink");
      await page.context().addCookies([
        { name: "serein-locale", value: locale, url: baseURL! },
      ]);
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      // The cancelled session offers the action; the link carries only type and place.
      await page.goto(`/client/sessions/${fixture.bookingId}`, { waitUntil: "domcontentloaded" });
      const rebook = page.getByRole("link", { name: REBOOK });
      await expect(rebook).toBeVisible({ timeout: 30_000 });
      const href = (await rebook.getAttribute("href")) ?? "";
      expect(href).toContain(`/client/masseur/${fixture.masseurSlug}?`);
      expect(href).toContain("place=private_office");
      expect([...new URL(href, "http://x").searchParams.keys()].sort()).toEqual(["place"]);
      await rebook.click();

      // The form opens with the earlier place; time, note and home address are empty.
      await expect(page).toHaveURL(/\/client\/masseur\//);
      await expect(page.getByRole("combobox", { name: PLACE })).toHaveValue("private_office", { timeout: 20_000 });
      await expect(page.getByRole("combobox", { name: TYPE })).toHaveValue("");
      await expect(page.getByLabel(NOTE)).toHaveValue("");
      await expect(page.getByText(DROPPED)).toHaveCount(0);

      // The earlier type is still offered: it is kept and can be changed.
      await page.goto(`/client/masseur/${fixture.masseurSlug}?type=classic&place=private_office`, {
        waitUntil: "domcontentloaded",
      });
      await expect(page.getByRole("combobox", { name: TYPE })).toHaveValue("classic", { timeout: 20_000 });
      await expect(page.getByText(DROPPED)).toHaveCount(0);

      // A service or place that is gone is dropped, with a notice that goes away on a new choice.
      await page.goto(`/client/masseur/${fixture.masseurSlug}?type=thai&place=home_visit`, {
        waitUntil: "domcontentloaded",
      });
      await expect(page.getByText(DROPPED)).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole("combobox", { name: TYPE })).toHaveValue("");
      // The masseur has a single place, which the form presets by itself as before.
      await expect(page.getByRole("combobox", { name: PLACE })).toHaveValue("private_office");
      await page.getByRole("combobox", { name: TYPE }).selectOption("classic");
      await expect(page.getByText(DROPPED)).toHaveCount(0);

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });
  }
}

test("a repeat home visit asks for the address again (#382)", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("homeVisitTravel");
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto(`/client/masseur/${fixture.masseurSlug}?type=classic&place=home_visit`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByRole("combobox", { name: PLACE })).toHaveValue("home_visit", {
    timeout: 20_000,
  });
  const address = page.getByLabel(/Your address|Ваша адреса/);
  await expect(address).toBeVisible();
  await expect(address).toHaveValue("");
  await expect(page.getByLabel(NOTE)).toHaveValue("");
});
