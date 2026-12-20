import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";

const NO_RESULTS = /No masseurs match these conditions|Немає масажистів за цими умовами/;
const RESET_ALL = /Reset all|Скинути все/;
const FOUND = /Found: \d+|Знайдено: \d+/;

for (const viewport of [
  { name: "phone", width: 390, height: 800 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  for (const locale of ["en", "uk"] as const) {
    test(`catalog filters: narrow, remove and reset (#391, ${locale}, ${viewport.name})`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(120_000);
      const fixture = await ensureBookingFixture("book");
      await page.context().addCookies([
        { name: "serein-locale", value: locale, url: baseURL! },
      ]);
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      await page.goto("/client/dashboard?city=all", { waitUntil: "domcontentloaded" });
      await expect(page.getByText(FOUND)).toBeVisible({ timeout: 20_000 });
      const everyone = (await page.getByText(FOUND).textContent())!.replace(/\D/g, "");
      expect(Number(everyone)).toBeGreaterThan(0);

      // A name nobody has: nothing found, the condition stays, the action is explicit.
      await page.goto("/client/dashboard?city=all&q=zzzzqq&kids=1");
      await expect(page.getByText(NO_RESULTS)).toBeVisible({ timeout: 20_000 });
      const chips = page.getByRole("group", { name: /Active filters|Активні фільтри/ });
      await expect(chips.getByRole("button")).toHaveCount(3); // name, kids, reset all

      // Remove one condition: the URL keeps the other.
      await chips.getByRole("button", { name: /zzzzqq/ }).click();
      await expect(page).not.toHaveURL(/q=zzzzqq/);
      await expect(page).toHaveURL(/kids=1/);

      // Reset all returns to the unfiltered list.
      await page.getByRole("button", { name: RESET_ALL }).click();
      await expect(page).not.toHaveURL(/kids=1/);
      await expect(page.getByText(`${FOUND.source.split(":")[0].replace("Found", locale === "en" ? "Found" : "Знайдено")}: ${everyone}`)).toBeVisible({ timeout: 20_000 });

      // A filter from the panel puts itself in the URL and starts on page one.
      await page.goto("/client/dashboard?city=all&page=2");
      await page.getByText(/^Filters|^Фільтри/).click();
      await page.getByLabel(/Accepts children|Приймає дітей/).click();
      await expect(page).toHaveURL(/kids=1/);
      await expect(page).not.toHaveURL(/page=2/);

      // No sideways scroll.
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });
  }
}
