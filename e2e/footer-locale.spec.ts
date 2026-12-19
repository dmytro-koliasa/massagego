/**
 * #401 — footer links keep the interface language; portal tab titles follow it.
 */
import { expect, test, type Page } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";

const documents = [
  { path: "/about", uk: "Про Нас", en: "About Us" },
  { path: "/privacy", uk: "Політика конфіденційності", en: "Privacy Policy" },
  { path: "/terms", uk: "Умови використання", en: "Terms of Service" },
];

const loginPages = [
  {
    path: "/client/login",
    uk: "Вхід для клієнта — MassageGo",
    en: "Client sign in — MassageGo",
  },
  {
    path: "/masseur/login",
    uk: "Вхід для масажиста — MassageGo",
    en: "Masseur sign in — MassageGo",
  },
];

/** The switcher sits in the header on wide screens and in the menu on phones. */
async function switchLanguage(page: Page, option: "УКР" | "ENG") {
  const button = page
    .getByRole("group", { name: /^(Language|Мова)$/ })
    .getByRole("button", { name: option, exact: true })
    .filter({ visible: true });
  const inMenu = (await button.count()) === 0;
  if (inMenu) {
    await page.locator("header button[aria-controls]").last().click();
  }
  await button.click();
  if (inMenu) {
    await page.keyboard.press("Escape");
  }
}

async function expectFooter(page: Page, locale: "uk" | "en") {
  const prefix = locale === "en" ? "/en" : "";
  for (const { path } of documents) {
    await expect(
      page.locator(`footer a[href="${prefix}${path}"]`),
    ).toBeVisible();
  }
}

for (const width of [390, 1280]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const login of loginPages) {
      test(`${login.path} keeps the language through footer links`, async ({
        page,
      }) => {
        test.setTimeout(90_000);
        await page.goto(login.path);
        await expect(page).toHaveTitle(login.uk);
        await expectFooter(page, "uk");

        await switchLanguage(page, "ENG");
        await expect(page).toHaveTitle(login.en);
        await expectFooter(page, "en");

        for (const document of documents) {
          await page.locator(`footer a[href="/en${document.path}"]`).click();
          await expect(page).toHaveURL(new RegExp(`/en${document.path}$`));
          await expect(
            page.getByRole("heading", { level: 1, name: document.en }),
          ).toBeVisible();
          await expectFooter(page, "en");
          await page.goBack();
          await expect(page).toHaveURL(new RegExp(`${login.path}$`));
          await expect(page).toHaveTitle(login.en);
          await expectFooter(page, "en");
        }

        // Switching on a document also switches the portal.
        await page.locator('footer a[href="/en/about"]').click();
        await expect(page).toHaveURL(/\/en\/about$/);
        await switchLanguage(page, "УКР");
        await expect(page).toHaveURL(/(?<!\/en)\/about$/);
        await expectFooter(page, "uk");
        await page.goto(login.path);
        await expect(page).toHaveTitle(login.uk);
        await expectFooter(page, "uk");

        // So does opening an English page. It saves its language once it has
        // loaded, so wait for that before leaving.
        await page.goto("/en/terms");
        await expect
          .poll(() => page.evaluate(() => localStorage.getItem("serein-locale")))
          .toBe("en");
        await page.goto(login.path);
        await expect(page).toHaveTitle(login.en);
      });
    }
  });
}

test("cabinet tab titles follow the interface language", async ({ page }) => {
  test.setTimeout(90_000);
  const client = await ensureBookingFixture("book");
  await signInAsClient(page, client.clientPhone, client.clientPassword);
  await expect(page).toHaveTitle("Клієнт — MassageGo");
  await switchLanguage(page, "ENG");
  await expect(page).toHaveTitle("Client — MassageGo");
  await expectFooter(page, "en");

  await page.context().clearCookies();
  await page.evaluate(() => window.localStorage.clear());
  const masseur = await ensureBookingFixture("masseurWalkIn");
  await signInAsMasseur(page, masseur.masseurEmail, masseur.masseurPassword);
  await expect(page).toHaveTitle("Масажист — MassageGo");
  await switchLanguage(page, "ENG");
  await expect(page).toHaveTitle("Masseur — MassageGo");
  await expectFooter(page, "en");
});
