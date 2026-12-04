import { expect, test, type Page } from "@playwright/test";
import { signInAsAdmin } from "./helpers/admin-auth";
import {
  auditSnapshot,
  untranslated,
} from "./helpers/aria-audit";
import { signInAsClient } from "./helpers/client-auth";
import { ensureAdminForE2E } from "./helpers/ensure-admin";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";

/**
 * #243 — what a screen reader reads, checked without a person.
 *
 * Each page is opened in English and Ukrainian and its accessibility tree
 * (`ariaSnapshot`, the tree NVDA reads) is checked: landmarks, skip link, one
 * h1, no skipped heading levels, a name on every control, and no English left
 * in the Ukrainian page. This does not run NVDA and does not judge how the
 * page sounds or how easy it is to use; see docs/quality/screen-reader-243.md.
 *
 * KNOWN lists findings that exist today, each with its issue. The test fails
 * on a new finding and also when a listed one is gone, so fixing a page
 * means deleting its line here.
 */
const THEME_AND_TOAST = [
  // #263
  '[uk] button "Switch to dark theme" is not translated',
  '[uk] region "Notifications alt+T" is not translated',
];

const KNOWN: Record<string, string[]> = {
  home: THEME_AND_TOAST,
  privacy: THEME_AND_TOAST,
  terms: THEME_AND_TOAST,
  "client-login": [
    ...THEME_AND_TOAST,
    // #264
    '[en] textbox has no accessible name (value "+380")',
    '[uk] textbox has no accessible name (value "+380")',
    '[uk] combobox "Phone number country" is not translated',
  ],
  "masseur-login": THEME_AND_TOAST,
  "admin-login": THEME_AND_TOAST,
  "client-catalog": [
    ...THEME_AND_TOAST,
    // #266
    "[en] heading level jumps from h2 to h4",
    "[uk] heading level jumps from h2 to h4",
    // #265
    '[uk] link "Nearest: today, 00:00 (Kyiv, UTC+00:00)" is not translated',
  ],
  "client-masseur": [
    ...THEME_AND_TOAST,
    // #266
    "[en] first heading is h2, not h1",
    "[uk] first heading is h2, not h1",
    "[en] heading level jumps from h2 to h4",
    "[uk] heading level jumps from h2 to h4",
  ],
  "client-notifications": THEME_AND_TOAST,
  "masseur-dashboard": [
    ...THEME_AND_TOAST,
    // #264
    '[en] textbox has no accessible name (value "+380 50 100 0002")',
    '[uk] textbox has no accessible name (value "+380 50 100 0002")',
    '[uk] combobox "Phone number country" is not translated',
  ],
  "masseur-notifications": THEME_AND_TOAST,
  "admin-users": THEME_AND_TOAST,
  "admin-complaints": THEME_AND_TOAST,
};

/**
 * Findings that depend on which masseurs the shared test database holds
 * (#265): left out of the comparison, so they do not make a run flaky.
 */
const MAYBE: string[] = ['[uk] link "No free time" is not translated'];

type Locale = "en" | "uk";
const LOCALES: Locale[] = ["en", "uk"];

async function setLocale(page: Page, locale: Locale) {
  // The client provider prefers localStorage over the cookie, so set both.
  await page.evaluate((next) => {
    localStorage.setItem("serein-locale", next);
    document.cookie = `serein-locale=${next};path=/;max-age=31536000;samesite=lax`;
  }, locale);
}

async function open(page: Page, path: string, locale: Locale) {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await setLocale(page, locale);
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await expect(page.locator("h1").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
}

/**
 * Calendars and profiles fill in after the first paint: wait until the tree
 * stops changing and no heading is still empty (the week heading of a calendar
 * is empty while it loads).
 */
async function stableSnapshot(page: Page) {
  let previous = "";
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const current = await page.locator("body").ariaSnapshot();
    if (current === previous && !/^\s*- heading \[level=\d\]/m.test(current)) {
      return current;
    }
    previous = current;
    await page.waitForTimeout(500);
  }
  return previous;
}

async function audit(page: Page, key: string, path: string) {
  const yaml: Record<Locale, string> = { en: "", uk: "" };
  const findings: string[] = [];
  for (const locale of LOCALES) {
    await open(page, path, locale);
    yaml[locale] = await stableSnapshot(page);
    const lang = await page.locator("html").getAttribute("lang");
    for (const finding of auditSnapshot(yaml[locale], locale, lang)) {
      findings.push(`[${locale}] ${finding}`);
    }
  }
  for (const finding of untranslated(yaml.en, yaml.uk)) {
    findings.push(`[uk] ${finding}`);
  }
  const actual = [...new Set(findings)]
    .filter((finding) => !MAYBE.includes(finding))
    .sort();
  expect.soft(actual, `${key} (${path}) findings differ from KNOWN`).toEqual(
    [...(KNOWN[key] ?? [])].sort(),
  );
}

test.describe("screen reader tree (#243)", () => {
  test.setTimeout(240_000);

  test("public and sign-in pages", async ({ page }) => {
    for (const [key, path] of [
      ["home", "/"],
      ["privacy", "/privacy"],
      ["terms", "/terms"],
      ["client-login", "/client/login"],
      ["masseur-login", "/masseur/login"],
      ["admin-login", "/admin/login"],
    ] as const) {
      await audit(page, key, path);
    }
  });

  test("client pages", async ({ page }) => {
    const fixture = await ensureBookingFixture("book");
    await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
    for (const [key, path] of [
      ["client-catalog", "/client"],
      ["client-masseur", `/client/masseur/${fixture.masseurSlug}`],
      ["client-notifications", "/client/notifications"],
    ] as const) {
      await audit(page, key, path);
    }
  });

  test("masseur pages", async ({ page }) => {
    const fixture = await ensureBookingFixture("book");
    await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
    for (const [key, path] of [
      ["masseur-dashboard", "/masseur/dashboard"],
      ["masseur-notifications", "/masseur/notifications"],
    ] as const) {
      await audit(page, key, path);
    }
  });

  test("admin pages", async ({ page }) => {
    const admin = await ensureAdminForE2E();
    await signInAsAdmin(page, admin.email, admin.password);
    for (const [key, path] of [
      ["admin-users", "/admin"],
      ["admin-complaints", "/admin/complaints"],
    ] as const) {
      await audit(page, key, path);
    }
  });
});
