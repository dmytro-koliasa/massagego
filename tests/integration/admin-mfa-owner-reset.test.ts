import { createHash, randomBytes, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const execute = promisify(execFile);
const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;
describeDb("owner-controlled MFA reset", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let id = "";
  const setup = randomBytes(32).toString("hex");
  const digest = createHash("sha256").update(setup).digest("hex");
  const run = (confirm: string) => execute(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/admin-mfa-owner-reset.ts"], {
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL!, ADMIN_MFA_RESET_ADMIN_ID: id, ADMIN_MFA_SETUP_CODE: setup, ADMIN_MFA_RESET_CONFIRM: confirm },
    timeout: 20_000,
  });
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    const admin = await prisma.user.create({ data: { email: `mfa-reset-${randomUUID()}@test.local`, portal: "admin", name: "Fixture" } });
    id = admin.id;
    await prisma.adminMfa.create({ data: { userId: id, version: 2, secretCiphertext: "fixture-ciphertext", recoveryCodes: { create: { digest: randomUUID() } } } });
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({ where: { id } });
    await prisma.adminMfaSetupUse.deleteMany({ where: { digest } });
    await prisma.$disconnect();
  });
  it("refuses missing confirmation and previously consumed setup codes", async () => {
    await expect(run("")).rejects.toThrow();
    await prisma.adminMfaSetupUse.create({ data: { digest } });
    await expect(run("RESET")).rejects.toThrow();
    expect((await prisma.adminMfa.findUniqueOrThrow({ where: { userId: id } })).version).toBe(2);
    await prisma.adminMfaSetupUse.delete({ where: { digest } });
  });
  it("revokes the factor, codes and old sessions, and audits the owner operation", async () => {
    await run("RESET");
    const state = await prisma.adminMfa.findUniqueOrThrow({ where: { userId: id }, include: { recoveryCodes: true } });
    expect(state.secretCiphertext).toBeNull();
    expect(state.recoveryCodes).toHaveLength(0);
    expect(state.version).toBe(3);
    const audit = await prisma.adminAuditLog.findFirstOrThrow({ where: { actorUserId: id, action: "admin_mfa_owner_reset" } });
    expect(audit.metaJson).toContain("owner_server");
    expect(JSON.stringify(audit)).not.toContain(setup);
  });
});
