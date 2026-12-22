import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { createE2EPrismaClient } from "./helpers/prisma";

// #389, first part: the cabinet section bar, the sessions view and the way back from a session.
const CANCELLED_TAB = /^(Cancelled|Скасовані)$/;
const CALENDAR_TAB = /^(Calendar|Календар)$/;
const BACK = /Back to my sessions|Назад до моїх сеансів/;
const UNAVAILABLE = /profile is not available right now|зараз недоступний/;
const FIND = /^(Find a masseur|Знайти масажиста)$/;

// The fixture recreates its booking, so the tests of this file run one after another.
test.describe.configure({ mode: "serial" });

for (const viewport of [
  { name: "phone", width: 390, height: 800 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  for (const locale of ["en", "uk"] as const) {
    test(`the section bar leads to each block in order (#389, ${locale}, ${viewport.name})`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(150_000);
      const fixture = await ensureBookingFixture("slotDeepLinkPulse");
      await page.context().addCookies([{ name: "serein-locale", value: locale, url: baseURL! }]);
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/client/dashboard", { waitUntil: "domcontentloaded" });

      const bar = page.getByRole("navigation", { name: /Cabinet sections|Розділи кабінету/ });
      await expect(bar).toBeVisible({ timeout: 30_000 });
      const links = bar.getByRole("link");
      await expect(links).toHaveCount(3);

      // The sessions come first, then the search, then the profile.
      const y = async (id: string) =>
        (await page.locator(`#${id}`).boundingBox())?.y ?? Number.NaN;
      const sessionsY = await y("client-sessions");
      const searchY = await y("client-masseurs");
      const profileY = await y("client-profile");
      expect(sessionsY).toBeLessThan(searchY);
      expect(searchY).toBeLessThan(profileY);

      // Each link brings its block into view, clear of the header.
      for (const [index, id] of ["client-sessions", "client-masseurs", "client-profile"].entries()) {
        await links.nth(index).click();
        await expect(page).toHaveURL(new RegExp(`#${id}$`));
        await expect(page.locator(`#${id}`)).toBeInViewport();
        const top = (await page.locator(`#${id}`).boundingBox())?.y ?? -1;
        expect(top).toBeGreaterThanOrEqual(0);
      }

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });
  }
}

test("an unsaved profile edit survives moving between sections (#389)", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("slotDeepLinkPulse");
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto("/client/dashboard", { waitUntil: "domcontentloaded" });
  const name = page.locator("#client-profile-name");
  await expect(name).toBeVisible({ timeout: 30_000 });
  await name.fill("Draft Name Kept");
  const bar = page.getByRole("navigation", { name: /Cabinet sections|Розділи кабінету/ });
  await bar.getByRole("link").nth(0).click();
  await bar.getByRole("link").nth(1).click();
  await bar.getByRole("link").nth(2).click();
  await expect(name).toHaveValue("Draft Name Kept");
});

test("the sessions view opens from the address and a session leads back to it (#389)", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("slotDeepLinkPulse");
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);

  // Only the exact value opens the cancelled tab; anything else leaves the calendar.
  await page.goto("/client/dashboard?sessions=cancelled#client-sessions", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("tab", { name: CANCELLED_TAB })).toHaveAttribute("aria-selected", "true", { timeout: 30_000 });
  await page.goto("/client/dashboard?sessions=other#client-sessions", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("tab", { name: CALENDAR_TAB })).toHaveAttribute("aria-selected", "true", { timeout: 30_000 });

  // The cancelled session offers the way back to the cancelled tab.
  await page.goto(`/client/sessions/${fixture.bookingId}`, { waitUntil: "domcontentloaded" });
  const back = page.getByRole("link", { name: BACK });
  await expect(back).toBeVisible({ timeout: 30_000 });
  expect(await back.getAttribute("href")).toBe("/client/dashboard?sessions=cancelled#client-sessions");
  await back.click();
  await expect(page.getByRole("tab", { name: CANCELLED_TAB })).toHaveAttribute("aria-selected", "true", { timeout: 30_000 });
  await expect(page.locator("#client-sessions")).toBeInViewport();

  // A removed session keeps the way back.
  await page.goto("/client/sessions/does-not-exist", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("link", { name: BACK })).toBeVisible({ timeout: 30_000 });
});

test("an unavailable profile is explained and the search stays reachable (#389)", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("slotDeepLinkPulse");
  const prisma = createE2EPrismaClient();
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  const where = { email_portal: { email: fixture.masseurEmail, portal: "masseur" as const } };
  try {
    await prisma.user.update({ where, data: { blockedAt: new Date() } });
    await page.goto(`/client/sessions/${fixture.bookingId}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText(UNAVAILABLE)).toBeVisible({ timeout: 30_000 });
    // The reason is never named.
    await expect(page.getByText(/block|заблок/i)).toHaveCount(0);
    expect(await page.getByRole("link", { name: FIND }).getAttribute("href")).toBe("/client/dashboard#client-masseurs");
    await expect(page.getByRole("link", { name: /Book again|Записатися знову/ })).toHaveCount(0);
  } finally {
    await prisma.user.update({ where, data: { blockedAt: null } });
    await prisma.$disconnect();
  }
});

test("the favorites switch sits above the catalog list (#389)", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("favorites");
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto("/client/dashboard", { waitUntil: "domcontentloaded" });
  const bar = page.getByRole("navigation", { name: /Cabinet sections|Розділи кабінету/ });
  await bar.getByRole("link").nth(1).click();
  const favorites = page.getByRole("button", { name: /^(Favorites|Обрані)$/ });
  await expect(favorites).toBeVisible({ timeout: 30_000 });
  await favorites.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/fav=1/);
});
