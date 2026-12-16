import { expect, test } from "@playwright/test";
import { ensureAdminForE2E } from "./helpers/ensure-admin";
import { signInAsAdmin } from "./helpers/admin-auth";
import { testMfaCode } from "./helpers/admin-mfa";
import { createE2EPrismaClient } from "./helpers/prisma";

test("administrator can rotate recovery codes after password and fresh OTP", async ({ page }) => {
  test.setTimeout(90_000);
  const admin = await ensureAdminForE2E();
  await signInAsAdmin(page, admin.email, admin.password);
  await page.goto("/admin/password");
  await page.locator("#admin-mfa-manage-password").fill(admin.password);
  await page.locator("#admin-mfa-manage-code").fill(testMfaCode(undefined, 1));
  await page.getByRole("button", { name: /Generate new recovery codes|Створити нові резервні коди/ }).click();
  const codes = page.getByRole("list", { name: /Save your recovery codes|Збережіть резервні коди/ });
  await expect(codes.getByRole("listitem")).toHaveCount(10);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await expect(codes).toHaveCount(0);
});

test("replacing the authenticator revokes the old session and requires enrollment", async ({ page }) => {
  test.setTimeout(90_000);
  const admin = await ensureAdminForE2E();
  const db = createE2EPrismaClient();
  try {
    await signInAsAdmin(page, admin.email, admin.password);
    const state = await db.user.findUniqueOrThrow({ where: { email_portal: { email: admin.email, portal: "admin" } }, select: { adminMfa: { select: { version: true } } } });
    await page.goto("/admin/password");
    await page.locator("#admin-mfa-manage-password").fill(admin.password);
    await page.locator("#admin-mfa-manage-code").fill(testMfaCode(undefined, 1));
    await page.getByRole("button", { name: /Replace authenticator|Замінити автентифікатор/ }).click();
    await expect(page).toHaveURL(/\/admin\/mfa/, { timeout: 20_000 });
    expect(await page.evaluate(async () => (await fetch("/api/admin/users")).status)).toBe(401);
    const after = await db.user.findUniqueOrThrow({ where: { email_portal: { email: admin.email, portal: "admin" } }, select: { adminMfa: { select: { version: true } } } });
    expect(after.adminMfa!.version).toBe(state.adminMfa!.version + 1);
  } finally { await db.$disconnect(); }
});

test("a session loses access if the encrypted factor becomes unreadable", async ({ page }) => {
  const admin = await ensureAdminForE2E();
  const db = createE2EPrismaClient();
  try {
    await signInAsAdmin(page, admin.email, admin.password);
    const account = await db.user.findUniqueOrThrow({ where: { email_portal: { email: admin.email, portal: "admin" } }, select: { id: true } });
    await db.adminMfa.update({ where: { userId: account.id }, data: { secretCiphertext: "invalid" } });
    expect(await page.evaluate(async () => (await fetch("/api/admin/users")).status)).toBe(401);
  } finally { await db.$disconnect(); }
});
