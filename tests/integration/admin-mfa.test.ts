import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { hash } from "bcryptjs";
import { decryptMfaSecret, totpAtStep } from "@/lib/admin-mfa/crypto";

const current = vi.hoisted(() => ({ id: "", version: 0, scope: "enroll" as "enroll" | "recovery" | "full" }));
vi.mock("@/auth/admin", () => ({ auth: async () => ({ user: { id: current.id, email: "admin-mfa-fixture@test.local", portal: "admin", adminMfaScope: current.scope, adminMfaVersion: current.version } }) }));

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;
describeDb("admin MFA enrollment and replay protection", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let authenticate: typeof import("@/lib/admin-mfa/authenticate").authenticateAdminFactor;
  let enroll: typeof import("@/app/api/admin/mfa/enrollment/route").POST;
  let rotateCodes: typeof import("@/app/api/admin/mfa/recovery-codes/route").POST;
  let requireAdmin: typeof import("@/lib/admin-session.server").requireAdmin;
  const key = randomBytes(32);
  const setup = randomBytes(32).toString("hex");
  let adminId = "";
  let recovery = "";
  let secret: Buffer;
  const env = { key: process.env.ADMIN_MFA_ENCRYPTION_KEY, setup: process.env.ADMIN_MFA_SETUP_CODE, url: process.env.AUTH_URL };
  const request = (body: object, origin = "http://localhost:3000") => new Request("http://localhost:3000/api/admin/mfa/enrollment", { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(body) });

  beforeAll(async () => {
    process.env.ADMIN_MFA_ENCRYPTION_KEY = key.toString("base64");
    process.env.ADMIN_MFA_SETUP_CODE = setup;
    process.env.AUTH_URL = "http://localhost:3000";
    ({ prisma } = await import("@/lib/prisma"));
    ({ authenticateAdminFactor: authenticate } = await import("@/lib/admin-mfa/authenticate"));
    ({ POST: enroll } = await import("@/app/api/admin/mfa/enrollment/route"));
    ({ POST: rotateCodes } = await import("@/app/api/admin/mfa/recovery-codes/route"));
    ({ requireAdmin } = await import("@/lib/admin-session.server"));
    const user = await prisma.user.create({ data: { email: `mfa-${randomUUID()}@test.local`, portal: "admin", name: "Test Admin", passwordHash: await hash("test-only-password-1!", 12) } });
    adminId = user.id; current.id = user.id;
  });
  afterAll(async () => {
    if (prisma) {
      await prisma.user.deleteMany({ where: { id: adminId } });
      const { createHash } = await import("node:crypto");
      await prisma.adminMfaSetupUse.deleteMany({ where: { digest: createHash("sha256").update(setup).digest("hex") } });
      const { rateLimitKey } = await import("@/lib/rate-limit");
      await prisma.rateLimitBucket.deleteMany({ where: { key: { in: [rateLimitKey("admin-mfa:account", adminId), rateLimitKey("admin-mfa:ip", "unknown"), rateLimitKey("admin-mfa:ip", "test")] } } });
      await prisma.$disconnect();
    }
    if (env.key === undefined) delete process.env.ADMIN_MFA_ENCRYPTION_KEY; else process.env.ADMIN_MFA_ENCRYPTION_KEY = env.key;
    if (env.setup === undefined) delete process.env.ADMIN_MFA_SETUP_CODE; else process.env.ADMIN_MFA_SETUP_CODE = env.setup;
    if (env.url === undefined) delete process.env.AUTH_URL; else process.env.AUTH_URL = env.url;
  });

  it("allows a setup code only once even concurrently and grants only enrollment scope", async () => {
    const results = await Promise.all([authenticate({ userId: adminId, ip: "test", code: setup }), authenticate({ userId: adminId, ip: "test", code: setup })]);
    const grants = results.filter(value => value !== null);
    expect(grants).toHaveLength(1);
    expect(grants[0]?.scope).toBe("enroll");
    current.version = grants[0]!.version;
    expect((await requireAdmin()).ok).toBe(false);
    current.scope = "recovery";
    expect((await requireAdmin()).ok).toBe(false);
    current.scope = "enroll";
  });

  it("rejects cross-origin setup and confirms an encrypted secret before issuing recovery codes", async () => {
    expect((await enroll(request({ action: "start" }, "https://attacker.test"))).status).toBe(403);
    expect((await enroll(request({ action: "start", padding: "x".repeat(5000) }))).status).toBe(403);
    const started = await enroll(request({ action: "start" }));
    expect(started.status).toBe(200);
    expect(started.headers.get("cache-control")).toContain("no-store");
    const state = await prisma.adminMfa.findUniqueOrThrow({ where: { userId: adminId } });
    secret = decryptMfaSecret(state.pendingSecretCiphertext!, key);
    const code = totpAtStep(secret, Math.floor(Date.now() / 30_000));
    const confirmed = await enroll(request({ action: "confirm", code }));
    expect(confirmed.status).toBe(200);
    const result = await confirmed.json();
    expect(result.recoveryCodes).toHaveLength(10);
    recovery = result.recoveryCodes[0];
    const stored = await prisma.adminMfa.findUniqueOrThrow({ where: { userId: adminId }, include: { recoveryCodes: true } });
    expect(stored.secretCiphertext).not.toContain(secret.toString("hex"));
    expect(stored.recoveryCodes.every(row => row.digest !== recovery)).toBe(true);
    expect(stored.version).toBe(current.version + 1);
    expect((await enroll(request({ action: "start" }))).status).toBe(403);
  });

  it("accepts the next TOTP step only once across concurrent attempts", async () => {
    const step = Math.floor(Date.now() / 30_000) + 1;
    const now = new Date(step * 30_000);
    const code = totpAtStep(secret, step);
    const grants = await Promise.all([authenticate({ userId: adminId, ip: "test", code, now }), authenticate({ userId: adminId, ip: "test", code, now })]);
    expect(grants.filter(Boolean)).toHaveLength(1);
    expect(grants.find(Boolean)?.scope).toBe("full");
  });

  it("consumes a recovery code once and revokes prior sessions", async () => {
    const before = await prisma.adminMfa.findUniqueOrThrow({ where: { userId: adminId } });
    const grants = await Promise.all([authenticate({ userId: adminId, ip: "test", code: recovery }), authenticate({ userId: adminId, ip: "test", code: recovery })]);
    expect(grants.filter(Boolean)).toHaveLength(1);
    expect(grants.find(Boolean)?.scope).toBe("recovery");
    expect(grants.find(Boolean)?.version).toBe(before.version + 1);
    current.scope = "recovery";
    current.version = grants.find(Boolean)!.version;
    const events = await prisma.adminAuditLog.findMany({ where: { actorUserId: adminId } });
    expect(JSON.stringify(events)).not.toContain(recovery);
    expect(JSON.stringify(events)).not.toContain(setup);
  });

  it("confirms a replacement, revokes old recovery codes and protects regeneration with both factors", async () => {
    const { rateLimitKey } = await import("@/lib/rate-limit");
    await prisma.rateLimitBucket.deleteMany({ where: { key: { in: [rateLimitKey("admin-mfa:account", adminId), rateLimitKey("admin-mfa:ip", "unknown")] } } });
    expect((await enroll(request({ action: "start" }))).status).toBe(200);
    const pending = await prisma.adminMfa.findUniqueOrThrow({ where: { userId: adminId } });
    const replacement = decryptMfaSecret(pending.pendingSecretCiphertext!, key);
    const step = Math.floor(Date.now() / 30_000);
    const confirmed = await enroll(request({ action: "confirm", code: totpAtStep(replacement, step) }));
    expect(confirmed.status).toBe(200);
    const issued = await confirmed.json();
    expect(issued.recoveryCodes).toHaveLength(10);
    const stored = await prisma.adminMfa.findUniqueOrThrow({ where: { userId: adminId }, include: { recoveryCodes: true } });
    expect(stored.recoveryCodes.every(item => item.digest !== recovery)).toBe(true);
    current.scope = "full"; current.version = stored.version;
    const wrong = await rotateCodes(request({ password: "wrong-password", code: totpAtStep(replacement, step + 1) }));
    expect(wrong.status).toBe(403);
    const rotated = await rotateCodes(request({ password: "test-only-password-1!", code: totpAtStep(replacement, step + 1) }));
    expect(rotated.status).toBe(200);
    expect((await rotated.json()).recoveryCodes).toHaveLength(10);
    expect((await rotateCodes(request({ password: "test-only-password-1!", code: totpAtStep(replacement, step + 1) }))).status).toBe(403);
    const after = await prisma.adminMfaRecoveryCode.findMany({ where: { userId: adminId } });
    const { recoveryCodeDigest } = await import("@/lib/admin-mfa/crypto");
    expect(after.some(item => item.digest === recoveryCodeDigest(issued.recoveryCodes[0]))).toBe(false);
  });

  it("rate-limits factor guesses even when the correct code follows", async () => {
    const { encryptMfaSecret } = await import("@/lib/admin-mfa/crypto");
    const { rateLimitKey } = await import("@/lib/rate-limit");
    const factor = randomBytes(20);
    const extra = await prisma.user.create({ data: { email: `mfa-limit-${randomUUID()}@test.local`, portal: "admin" } });
    try {
      await prisma.adminMfa.create({ data: { userId: extra.id, secretCiphertext: encryptMfaSecret(factor, key), version: 1 } });
      for (let index = 0; index < 10; index++) {
        expect(await authenticate({ userId: extra.id, ip: "rate-test", code: "not-a-code" })).toBeNull();
      }
      expect(await authenticate({ userId: extra.id, ip: "rate-test", code: totpAtStep(factor, Math.floor(Date.now() / 30_000)) })).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: extra.id } });
      await prisma.rateLimitBucket.deleteMany({ where: { key: { in: [rateLimitKey("admin-mfa:account", extra.id), rateLimitKey("admin-mfa:ip", "rate-test")] } } });
    }
  });
});
