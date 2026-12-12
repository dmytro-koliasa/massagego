/**
 * #236 — header controls never overlap on narrow screens.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signInAsAdmin } from "./helpers/admin-auth";
import { WCAG_AA_TAGS, isSeriousOrCritical } from "./helpers/axe";
import { signInAsClient } from "./helpers/client-auth";
import { ensureAdminForE2E } from "./helpers/ensure-admin";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";

const ROUTES = [
  "/masseur/login",
  "/client/login",
  "/admin/login",
  "/privacy",
  "/terms",
];
// 1023 and 1024 are the two sides of the two-row breakpoint.
const WIDTHS = [360, 390, 640, 768, 1023, 1024, 1280];

/** Pairs of header controls whose boxes intersect or leave the viewport. */
function headerLayoutProblems(page: Page) {
  return page.evaluate(() => {
    const boxes = [
      ...document.querySelectorAll<HTMLElement>("header a, header button"),
    ]
      .map((element) => ({
        name: element.textContent?.trim() || element.ariaLabel || "control",
        rect: element.getBoundingClientRect(),
      }))
      .filter(({ rect }) => rect.width > 0 && rect.height > 0);
    const problems: string[] = [];
    for (const [index, a] of boxes.entries()) {
      if (a.rect.left < 0 || a.rect.right > window.innerWidth + 0.5) {
        problems.push(`${a.name} is outside the viewport`);
      }
      for (const b of boxes.slice(index + 1)) {
        const x =
          Math.min(a.rect.right, b.rect.right) -
          Math.max(a.rect.left, b.rect.left);
        const y =
          Math.min(a.rect.bottom, b.rect.bottom) -
          Math.max(a.rect.top, b.rect.top);
        if (x > 0.5 && y > 0.5) problems.push(`${a.name} overlaps ${b.name}`);
      }
    }
    return problems;
  });
}

for (const locale of ["en", "uk"] as const) {
  for (const theme of ["light", "dark"] as const) {
    test(`signed-out header has no overlaps (${locale}, ${theme})`, async ({
      page,
      context,
      baseURL,
    }) => {
      test.setTimeout(180_000);
      await context.addCookies([
        { name: "serein-locale", value: locale, url: baseURL! },
        { name: "serein-theme", value: theme, url: baseURL! },
      ]);
      await page.addInitScript(
        ([nextLocale, nextTheme]) => {
          localStorage.setItem("serein-locale", nextLocale);
          localStorage.setItem("serein-theme", nextTheme);
        },
        [locale, theme],
      );

      for (const route of ROUTES) {
        await page.goto(route, { waitUntil: "networkidle" });
        for (const width of WIDTHS) {
          await test.step(`${route} at ${width}px`, async () => {
            await page.setViewportSize({ width, height: 800 });
            const nav = page.getByRole("banner").getByRole("navigation");
            await expect(nav.getByRole("link").first()).toBeVisible();

            expect(await headerLayoutProblems(page)).toEqual([]);

            const { violations } = await new AxeBuilder({ page })
              .include("header")
              .withTags([...WCAG_AA_TAGS])
              .analyze();
            expect(
              violations.filter(isSeriousOrCritical).map((v) => v.id),
            ).toEqual([]);
          });
        }
      }
    });
  }
}

test("portal links work on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/masseur/login", { waitUntil: "networkidle" });
  await page
    .getByRole("banner")
    .getByRole("navigation")
    .getByRole("link")
    .nth(1)
    .click();
  // Header Client CTA goes to the dashboard; guests then bounce to login?next= (#332).
  await expect(page).toHaveURL(/\/client\/login/);
  expect(new URL(page.url()).searchParams.get("next")).toBe(
    "/client/dashboard",
  );
});

for (const portal of ["client", "masseur", "admin"] as const) {
  test(`signed-in ${portal} header has no overlaps`, async ({ page }) => {
    test.setTimeout(120_000);
    if (portal === "admin") {
      const admin = await ensureAdminForE2E();
      await signInAsAdmin(page, admin.email, admin.password);
    } else {
      const fixture = await ensureBookingFixture("narrowHeader");
      if (portal === "client") {
        await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      } else {
        await signInAsMasseur(
          page,
          fixture.masseurEmail,
          fixture.masseurPassword,
        );
      }
    }

    for (const width of WIDTHS) {
      await test.step(`${width}px`, async () => {
        await page.setViewportSize({ width, height: 800 });
        expect(await headerLayoutProblems(page)).toEqual([]);
      });
    }
  });
}
