/**
 * #227 — "skip to content" is the first Tab stop and moves focus to <main>.
 */
import { expect, test, type Page } from "@playwright/test";
import { dictionaries } from "../src/lib/i18n";
import { localizeMarketingPath } from "../src/lib/i18n/routing";
import { signInAsAdmin } from "./helpers/admin-auth";
import { scanPageWcagAa } from "./helpers/axe";
import { signInAsClient } from "./helpers/client-auth";
import { ensureAdminForE2E } from "./helpers/ensure-admin";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";

async function setPreferences(
  page: Page,
  locale: "en" | "uk",
  theme: "light" | "dark",
) {
  await page.evaluate(
    ([nextLocale, nextTheme]) => {
      localStorage.setItem("serein-locale", nextLocale);
      localStorage.setItem("serein-theme", nextTheme);
      document.cookie = `serein-locale=${nextLocale};path=/`;
      document.cookie = `serein-theme=${nextTheme};path=/`;
    },
    [locale, theme],
  );
}

async function expectSkipLink(
  page: Page,
  route: string,
  locale: "en" | "uk" = "uk",
) {
  await test.step(route, async () => {
    await page.goto(route, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    const main = page.locator("main#main-content");
    await expect(main).toBeVisible();
    await expect(page.locator("main")).toHaveCount(1);

    const link = page.getByRole("link", {
      name: dictionaries[locale].skipToContent,
    });
    await expect(link).not.toBeInViewport();

    // The Next.js dev tools button exists only on the dev server; on a 404 it
    // can come first in the Tab order.
    await page.evaluate(() => document.querySelector("nextjs-portal")?.remove());

    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 1 });

    await page.keyboard.press("Enter");
    await expect(main).toBeFocused();
    await expect(link).not.toBeInViewport();

    // The start of the content is not covered by the sticky header (the home
    // hero deliberately runs underneath it).
    if (route !== "/" && route !== "/en") {
      const header = await page.getByRole("banner").boundingBox();
      const heading = await page
        .getByRole("heading", { level: 1 })
        .first()
        .boundingBox();
      expect(heading!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
    }

    // Tabbing continues inside the content, not back in the header.
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() =>
        Boolean(document.activeElement?.closest("header")),
      ),
    ).toBe(false);
  });
}

for (const locale of ["en", "uk"] as const) {
  for (const theme of ["light", "dark"] as const) {
    for (const width of [390, 1280]) {
      test(`skip link on a public page (${locale}, ${theme}, ${width})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 800 });
        const termsPath = localizeMarketingPath("/terms", locale);
        const privacyPath = localizeMarketingPath("/privacy", locale);
        await page.goto(termsPath);
        await setPreferences(page, locale, theme);
        await expectSkipLink(page, privacyPath, locale);

        // The visible link meets contrast requirements.
        await page.goto(privacyPath, { waitUntil: "networkidle" });
        await page.keyboard.press("Tab");
        const scan = await scanPageWcagAa(page, "skip link");
        expect(
          scan.seriousOrCritical.filter((v) => v.id === "color-contrast"),
        ).toEqual([]);
      });
    }
  }
}

test("skip link on public and sign-in pages", async ({ page }) => {
  test.setTimeout(120_000);
  for (const route of [
    "/",
    "/privacy",
    "/terms",
    "/client/login",
    "/masseur/login",
    "/admin/login",
  ]) {
    await expectSkipLink(page, route);
  }
});

test("skip link on client pages", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("skipLink");
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);

  for (const route of [
    "/client/dashboard",
    `/client/masseur/${fixture.masseurSlug}`,
    "/client/notifications",
    "/client/masseur/no-such-masseur",
  ]) {
    await expectSkipLink(page, route);
  }
});

test("skip link on masseur pages", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("skipLink");
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);

  for (const route of ["/masseur/dashboard", "/masseur/notifications"]) {
    await expectSkipLink(page, route);
  }
});

test("skip link on admin pages", async ({ page }) => {
  test.setTimeout(120_000);
  const admin = await ensureAdminForE2E();
  await signInAsAdmin(page, admin.email, admin.password);

  for (const route of [
    "/admin",
    "/admin/audit",
    "/admin/complaints",
    "/admin/password",
  ]) {
    await expectSkipLink(page, route);
  }
});
