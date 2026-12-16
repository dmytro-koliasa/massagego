import { createHash, randomUUID } from "node:crypto";
import { hash } from "bcryptjs";
import { expect, test } from "@playwright/test";
import { clearAuthRateLimits } from "./helpers/clear-auth-rate-limits";
import { testDecryptMfaSecret, testMfaCode } from "./helpers/admin-mfa";
import { createE2EPrismaClient } from "./helpers/prisma";

test("admin enrollment requires a second factor and recovery cannot access admin data", async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  const db = createE2EPrismaClient();
  const email = `e2e-mfa-${randomUUID()}@test.local`;
  const password = `E2e-${randomUUID()}!`;
  const setup = process.env.ADMIN_MFA_SETUP_CODE!;
  let id = "";
  try {
    await clearAuthRateLimits();
    await db.adminMfaSetupUse.deleteMany({ where: { digest: createHash("sha256").update(setup).digest("hex") } });
    const admin = await db.user.create({ data: { email, passwordHash: await hash(password, 12), portal: "admin", name: "E2E MFA", emailVerified: new Date() } });
    id = admin.id;
    const sessionReady = page.waitForResponse(res => res.url().includes("/api/auth/admin/session") && res.status() < 500);
    await page.goto("/admin/login");
    await sessionReady;
    await page.locator("#admin-email").fill(email);
    await page.locator("#admin-password").fill(password);
    await page.locator("#admin-mfa-code").fill(setup);
    await page.getByRole("button", { name: /Sign in|Увійти/i }).click();
    await expect(page).toHaveURL(/\/admin\/mfa/, { timeout: 20_000 });
    const denied = await page.evaluate(async () => (await fetch("/api/admin/users")).status);
    expect(denied).toBe(401);
    await page.getByRole("button", { name: /Create setup key|Створити ключ налаштування/ }).click();
    await expect(page.locator("#admin-mfa-confirm")).toBeVisible();
    const state = await db.adminMfa.findUniqueOrThrow({ where: { userId: id } });
    const secret = testDecryptMfaSecret(state.pendingSecretCiphertext!);
    await expect(page.locator("main svg[role=img]")).toBeVisible();
    const secretElements = [page.locator("main svg[role=img]"), page.getByText(/Manual setup key|Ключ для ручного введення/).locator("..")];
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("mfa-desktop.png"), fullPage: true, mask: secretElements });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: testInfo.outputPath("mfa-mobile.png"), fullPage: true, mask: secretElements });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.locator("#admin-mfa-confirm").fill(testMfaCode(secret));
    await page.getByRole("button", { name: /Confirm authenticator|Підтвердити автентифікатор/ }).click();
    const codeList = page.getByRole("list", { name: /Save your recovery codes|Збережіть резервні коди/ });
    await expect(codeList.getByRole("listitem")).toHaveCount(10);
    const recovery = (await codeList.getByRole("listitem").first().textContent())!.trim();
    await page.getByRole("button", { name: /Return to sign in|Повернутися до входу/ }).click();
    await expect(page).toHaveURL(/\/admin\/login/);
    const loginAgainReady = page.waitForResponse(res => res.url().includes("/api/auth/admin/session") && res.status() < 500);
    await page.goto("/admin/login");
    await loginAgainReady;
    await page.locator("#admin-email").fill(email);
    await page.locator("#admin-password").fill(password);
    await page.locator("#admin-mfa-code").fill(testMfaCode(secret, 1));
    await page.getByRole("button", { name: /Sign in|Увійти/i }).click();
    await expect(page).toHaveURL(/\/admin\/?$/, { timeout: 20_000 });

    const second = await browser.newContext();
    try {
      const otherPage = await second.newPage();
      const secondSessionReady = otherPage.waitForResponse(res => res.url().includes("/api/auth/admin/session") && res.status() < 500);
      await otherPage.goto("/admin/login");
      await secondSessionReady;
      await otherPage.locator("#admin-email").fill(email);
      await otherPage.locator("#admin-password").fill(password);
      await otherPage.locator("#admin-mfa-code").fill(recovery);
      await otherPage.getByRole("button", { name: /Sign in|Увійти/i }).click();
      await expect(otherPage).toHaveURL(/\/admin\/mfa/, { timeout: 20_000 });
      expect(await otherPage.evaluate(async () => (await fetch("/api/admin/users")).status)).toBe(401);
      expect(await page.evaluate(async () => (await fetch("/api/admin/users")).status)).toBe(401);
      await otherPage.getByRole("button", { name: /Create setup key|Створити ключ налаштування/ }).click();
      await expect(otherPage.locator("#admin-mfa-confirm")).toBeVisible();
      const pending = await db.adminMfa.findUniqueOrThrow({ where: { userId: id } });
      const replacement = testDecryptMfaSecret(pending.pendingSecretCiphertext!);
      await otherPage.locator("#admin-mfa-confirm").fill(testMfaCode(replacement));
      await otherPage.getByRole("button", { name: /Confirm authenticator|Підтвердити автентифікатор/ }).click();
      await expect(otherPage.getByRole("list", { name: /Save your recovery codes|Збережіть резервні коди/ }).getByRole("listitem")).toHaveCount(10);
      const oldDigest = createHash("sha256").update(recovery).digest("hex");
      expect(await db.adminMfaRecoveryCode.count({ where: { userId: id, digest: oldDigest } })).toBe(0);
    } finally { await second.close(); }
  } finally {
    if (id) await db.user.deleteMany({ where: { id } });
    await db.adminMfaSetupUse.deleteMany({ where: { digest: createHash("sha256").update(setup).digest("hex") } });
    await db.$disconnect();
  }
});
