import { expect, test, type Page } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";

// #381: save a masseur from the catalog, see it in the Favorites mode and on the profile.
const ADD = /^(Add to favorites|Додати до обраних): /;
const REMOVE = /^(Remove from favorites|Прибрати з обраних): /;

// Other specs create and change masseurs at the same time, so each test works on its own masseur.
function catalogUrl(masseurName: string) {
  return `/client/dashboard?city=all&q=${encodeURIComponent(masseurName)}`;
}

async function removeLeftovers(page: Page) {
  // The fixture client is shared between runs: start from an empty list.
  for (let guard = 0; guard < 25; guard += 1) {
    const saved = page.getByRole("button", { name: REMOVE });
    if ((await saved.count()) === 0) return;
    const before = await saved.count();
    const removed = page.waitForResponse(
      (response) =>
        response.url().includes("/api/client/favorites/") &&
        response.request().method() === "DELETE",
    );
    await saved.first().click();
    expect((await removed).ok()).toBe(true);
    await expect(saved).toHaveCount(before - 1);
  }
}

// One shared client: the tests of this file run one after another.
test.describe.configure({ mode: "serial" });

for (const viewport of [
  { name: "phone", width: 390, height: 800 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  for (const locale of ["en", "uk"] as const) {
    test(`favorites: save, list, profile and remove (#381, ${locale}, ${viewport.name})`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(150_000);
      const fixture = await ensureBookingFixture("favorites");
      await page.context().addCookies([
        { name: "serein-locale", value: locale, url: baseURL! },
      ]);
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      await page.goto(catalogUrl(fixture.masseurName), { waitUntil: "domcontentloaded" });
      await expect(page.locator("[data-catalog-card]").first()).toBeVisible({ timeout: 20_000 });
      await removeLeftovers(page);

      // Save the first masseur.
      const add = page.getByRole("button", { name: ADD }).first();
      const addLabel = (await add.getAttribute("aria-label"))!;
      const masseurName = addLabel.split(": ").slice(1).join(": ");
      const saveResponse = page.waitForResponse(
        (response) =>
          response.url().includes("/api/client/favorites/") &&
          response.request().method() === "PUT",
      );
      await add.click();
      expect((await saveResponse).ok()).toBe(true);
      const savedName = new RegExp(
        `^(Remove from favorites|Прибрати з обраних): ${masseurName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
      );
      const saved = page.getByRole("button", { name: savedName });
      await expect(saved).toHaveAttribute("aria-pressed", "true");

      // It survives a reload and is the same in the table view.
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(saved).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("button", { name: /^(Table|Таблиця)$/ }).click();
      await expect(saved).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("button", { name: /^(Grid|Сітка)$/ }).click();

      // The Favorites mode lists only the saved masseur.
      await page.getByRole("button", { name: /^(Favorites|Обрані)$/ }).click();
      await expect(page).toHaveURL(/fav=1/);
      await expect(page.locator("[data-catalog-card]")).toHaveCount(1, { timeout: 15_000 });

      // The profile shows the same state; the way back keeps the mode.
      await page.locator('a[href^="/client/masseur/"]').first().click();
      await expect(page).toHaveURL(/\/client\/masseur\//);
      await expect(saved).toHaveAttribute("aria-pressed", "true");
      const back = page.getByRole("link", { name: /Back to masseurs|До списку масажистів/ }).first();
      expect(await back.getAttribute("href")).toContain("fav=1");
      await back.click();
      // The profile address carries fav=1 too: wait for the catalog itself.
      await expect(page).toHaveURL(/\/client\/dashboard\?.*fav=1/);
      await expect(page.locator("[data-catalog-card]")).toHaveCount(1);

      // Removing the last favorite leaves the empty state with a way out.
      const finalDelete = page.waitForResponse(
        (response) => response.request().method() === "DELETE" && response.url().includes("/api/client/favorites/"),
      );
      await saved.click();
      expect((await finalDelete).ok()).toBe(true);
      await expect(
        page.getByText(/no favorite masseurs yet|None of your favorites match|ще немає обраних масажистів|Жоден з обраних/),
      ).toBeVisible({ timeout: 15_000 });
      await page.getByRole("button", { name: /Show all masseurs|Показати всіх масажистів/ }).click();
      await expect(page).not.toHaveURL(/fav=1/);

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });
  }
}

test("favorites: a failed save is rolled back with a message (#381)", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("favorites");
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto(catalogUrl(fixture.masseurName), { waitUntil: "domcontentloaded" });
  await expect(page.locator("[data-catalog-card]").first()).toBeVisible({ timeout: 20_000 });
  await removeLeftovers(page);

  const add = page.getByRole("button", { name: ADD }).first();
  const label = (await add.getAttribute("aria-label"))!;

  await page.route("**/api/client/favorites/*", (route) =>
    route.fulfill({ status: 500, json: { error: "server_error" } }),
  );
  await add.click();
  await expect(page.getByText(/Could not save the change|Не вдалося зберегти зміну/)).toBeVisible();
  await expect(page.getByRole("button", { name: label })).toHaveAttribute("aria-pressed", "false");

  await page.unroute("**/api/client/favorites/*");
  await page.route("**/api/client/favorites/*", (route) =>
    route.fulfill({ status: 409, json: { error: "limit_reached" } }),
  );
  await page.getByRole("button", { name: label }).click();
  await expect(page.getByText(/Favorites are full: 20|Обране заповнене: 20/)).toBeVisible();
  await expect(page.getByRole("button", { name: label })).toHaveAttribute("aria-pressed", "false");
});
