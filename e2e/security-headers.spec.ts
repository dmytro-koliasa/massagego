import { openDashboardTab } from "./helpers/dashboard-tabs";
/**
 * #224 — security headers are sent, and the Content Security Policy does not
 * block anything on the main flows.
 */
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";

const SAMPLE_PNG = path.join(__dirname, "fixtures", "gallery-sample.png");

/** Collect CSP violations from every document the page loads. */
async function trackViolations(page: Page) {
  const violations: string[] = [];
  await page.exposeFunction("reportCspViolation", (entry: string) => {
    violations.push(entry);
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      void (
        window as unknown as { reportCspViolation: (entry: string) => void }
      ).reportCspViolation(
        `${event.violatedDirective} ${event.blockedURI} on ${location.pathname}`,
      );
    });
  });
  return violations;
}

for (const route of ["/", "/privacy", "/admin", "/api/masseurs"]) {
  test(`sends security headers on ${route}`, async ({ request }) => {
    const response = await request.get(route, { maxRedirects: 0 });
    const headers = response.headers();

    expect(headers["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
  });
}

for (const locale of ["en", "uk"] as const) {
  test(`public and login pages have no CSP violations (${locale})`, async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    await context.addCookies([
      { name: "serein-locale", value: locale, url: baseURL! },
    ]);
    await page.addInitScript((value) => {
      localStorage.setItem("serein-locale", value);
    }, locale);
    const violations = await trackViolations(page);

    for (const route of [
      "/",
      "/privacy",
      "/terms",
      "/client/login",
      "/masseur/login",
      "/admin/login",
    ]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page.locator("h1").first()).toBeVisible();
    }

    // Phone field with country flags on the registration form.
    await page.goto("/client/login", { waitUntil: "networkidle" });
    await expect(page.locator('input[type="tel"]').first()).toBeVisible();

    expect(violations).toEqual([]);
  });
}

test("dashboard, image crop and calendar have no CSP violations", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("headers");
  const violations = await trackViolations(page);

  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await openDashboardTab(page, "schedule");
  await expect(page.locator(".fc").first()).toBeVisible({ timeout: 20_000 });
  await openDashboardTab(page, "profile");

  await page
    .getByRole("button", {
      name: /Add photo to gallery|Додати фото в галерею/i,
    })
    .click();
  const cropDialog = page.getByRole("dialog");
  await cropDialog.locator('input[type="file"]').setInputFiles(SAMPLE_PNG);
  // The preview is a blob: image; saving draws it to a canvas.
  const savePhoto = cropDialog.getByRole("button", {
    name: /Save photo|Зберегти фото/i,
  });
  await expect(savePhoto).toBeEnabled({ timeout: 15_000 });
  await savePhoto.click();
  await expect(cropDialog).toBeHidden({ timeout: 20_000 });
  await expect(
    page.getByRole("button", { name: /^Photo 1$|^Фото 1$/i }),
  ).toBeVisible({ timeout: 15_000 });

  expect(violations).toEqual([]);
});
