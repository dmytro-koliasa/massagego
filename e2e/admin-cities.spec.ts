import { expect, test } from "@playwright/test";
import { signInAsAdmin } from "./helpers/admin-auth";
import { ensureAdminForE2E } from "./helpers/ensure-admin";

test("admin sees the city matching report (#403)", async ({ page }) => {
  test.setTimeout(90_000);
  const admin = await ensureAdminForE2E();
  await signInAsAdmin(page, admin.email, admin.password);
  await page.setViewportSize({ width: 360, height: 800 });

  await page.goto("/admin/cities", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: /City matching|Зіставлення міст/ }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole("heading", { name: /Merged groups|Об’єднані групи/ }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole("heading", { name: /not merged|не об’єднано/ }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
});
