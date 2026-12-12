/**
 * #226 — localized 404 pages on public and portal routes.
 */
import { expect, test, type Page } from "@playwright/test";
import { dictionaries } from "../src/lib/i18n";
import { localizeMarketingPath } from "../src/lib/i18n/routing";
import { scanPageWcagAa } from "./helpers/axe";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
];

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

async function checkNotFoundPage(
  page: Page,
  path: string,
  expected: { title: string; action: string; href: string },
) {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    const response = await page.goto(path, { waitUntil: "networkidle" });

    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: expected.title }),
    ).toBeVisible();
    await expect(
      page.getByRole("main").getByRole("link", { name: expected.action }),
    ).toHaveAttribute("href", expected.href);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    const scan = await scanPageWcagAa(page, `404 ${path} ${viewport.width}`);
    expect(scan.seriousOrCritical).toEqual([]);
  }
}

for (const locale of ["en", "uk"] as const) {
  for (const theme of ["light", "dark"] as const) {
    const t = dictionaries[locale];

    test(`unknown public URL shows the 404 page (${locale}, ${theme})`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await page.goto(localizeMarketingPath("/privacy", locale));
      await setPreferences(page, locale, theme);

      await checkNotFoundPage(
        page,
        localizeMarketingPath("/no-such-page", locale),
        {
          title: t.notFoundTitle,
          action: t.statusHomeLink,
          href: localizeMarketingPath("/", locale),
        },
      );
    });

    test(`unknown portal URLs show 404 pages (${locale}, ${theme})`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      const fixture = await ensureBookingFixture("errorPages");
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await setPreferences(page, locale, theme);

      await checkNotFoundPage(page, "/client/masseur/no-such-masseur", {
        title: t.masseurNotFoundTitle,
        action: t.masseurNotFoundAction,
        href: "/client/dashboard?focus=client-masseurs",
      });
      // The portal shell stays around the missing profile.
      await expect(page.getByRole("banner")).toBeVisible();
      await expect(page.getByRole("contentinfo")).toBeVisible();

      await checkNotFoundPage(page, "/client/no/such/page", {
        title: t.notFoundTitle,
        action: t.statusHomeLink,
        href: "/",
      });
    });
  }
}
