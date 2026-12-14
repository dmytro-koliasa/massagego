import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import "./mock-rate-limit";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (databaseUrl) process.env.DATABASE_URL = databaseUrl;
const account = vi.hoisted(() => ({ id: "", portal: "client" }));
const sender = vi.hoisted(() => vi.fn<typeof import("@/lib/email/sender").sendEmail>());
vi.mock("@/lib/email/sender", () => ({ sendEmail: sender }));
vi.mock("@/lib/client-session.server", () => ({
  requireClientSession: async () => ({ ok: true, userId: account.id }),
}));
vi.mock("@/lib/portal-session.server", () => ({
  requirePortalUser: async () => ({ ok: true, userId: account.id, portal: account.portal }),
}));

describe.skipIf(!databaseUrl)("verification email delivery (#373)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  const users: string[] = [];
  const suffix = Date.now().toString();
  beforeAll(async () => {
    vi.stubEnv("AUTH_URL", "https://massage.test");
    ({ prisma } = await import("@/lib/prisma"));
  });
  afterAll(async () => {
    await prisma?.verificationToken.deleteMany({
      where: { identifier: { in: users.map(id => `email-verify:${id}`) } },
    });
    await prisma?.user.deleteMany({ where: { id: { in: users } } });
    await prisma?.$disconnect();
    vi.unstubAllEnvs();
  });

  function request(method: string, data?: object) {
    return new Request("https://massage.test", { method, body: data && JSON.stringify(data) });
  }

  it.each(["client", "masseur"])("creates a %s account when email fails and verifies after resend", async portal => {
    sender.mockReset().mockResolvedValueOnce({ ok: false, error: "send_failed" });
    const { POST: register } = await import("@/app/api/auth/register/route");
    const { POST: resend } = await import("@/app/api/auth/verify-email/resend/route");
    const { consumeVerificationToken } = await import("@/lib/email/verification");
    const password = "ExamplePass42!";
    const response = await register(request("POST", {
      name: "Verification Fixture",
      email: `${portal}-delivery-${suffix}@test.local`,
      phone: `+38050${suffix.slice(-7)}`,
      password, passwordConfirm: password, portal, role: portal,
      city: { placeId: "verify-kyiv", countryCode: "UA", nameUk: "Київ", nameEn: "Kyiv" },
    }));
    const body = await response.json();
    expect(response.status).toBe(201);
    account.id = body.user.id;
    account.portal = portal;
    users.push(account.id);
    expect(body.verification).toEqual({ sent: false, retryAfterSec: 60 });
    expect(await prisma.user.findUnique({ where: { id: account.id } }))
      .toMatchObject({ emailVerified: null, emailVerifySendCount: 1 });
    const limited = await resend(request("POST"));
    expect(limited.status).toBe(429);
    expect((await limited.json()).retryAfterSec).toBeGreaterThan(0);
    expect(sender).toHaveBeenCalledTimes(1);

    await prisma.user.update({
      where: { id: account.id }, data: { emailVerifyLastSentAt: new Date(Date.now() - 61_000) },
    });
    sender.mockResolvedValueOnce({ ok: true, mode: "provider" });
    expect((await resend(request("POST"))).status).toBe(200);
    const token = sender.mock.lastCall?.[0].text.match(/token=([a-f0-9]+)/)?.[1] ?? "";
    expect(await consumeVerificationToken(token)).toEqual({ ok: true, userId: account.id });
    expect(await consumeVerificationToken(token)).toEqual({ ok: false, error: "invalid_token" });
  });

  it("keeps a changed address and invalidates the previous link even when delivery cannot start", async () => {
    const { PATCH } = await import("@/app/api/client/profile/route");
    const { createAndSendVerificationLink, consumeVerificationToken } = await import("@/lib/email/verification");
    const client = await prisma.user.create({
      data: { email: `old-delivery-${suffix}@test.local`, portal: "client", name: "Email Change Fixture" },
    });
    users.push(client.id);
    account.id = client.id;
    account.portal = "client";
    sender.mockReset().mockResolvedValueOnce({ ok: true, mode: "provider" });
    await createAndSendVerificationLink({ userId: client.id, email: client.email, locale: "en" });
    const previous = sender.mock.lastCall?.[0].text.match(/token=([a-f0-9]+)/)?.[1] ?? "";
    expect(previous).toHaveLength(64);
    const email = `new-delivery-${suffix}@test.local`;
    const response = await PATCH(request("PATCH", { email }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      user: { email, emailVerified: false },
      verification: { sent: false },
    });
    expect(await consumeVerificationToken(previous)).toEqual({ ok: false, error: "invalid_token" });
    expect(sender).toHaveBeenCalledTimes(1);
  });

  it("returns the remaining hourly wait after five rejected attempts", async () => {
    const { POST: resend } = await import("@/app/api/auth/verify-email/resend/route");
    const client = await prisma.user.create({
      data: {
        email: `limited-delivery-${suffix}@test.local`, portal: "client",
        emailVerifySendWindowStart: new Date(Date.now() - 10 * 60_000),
        emailVerifyLastSentAt: new Date(Date.now() - 61_000), emailVerifySendCount: 5,
      },
    });
    users.push(client.id);
    account.id = client.id;
    account.portal = "client";
    sender.mockReset();
    const response = await resend(request("POST"));
    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.error).toBe("rate_limited");
    expect(body.retryAfterSec).toBeGreaterThan(2900);
    expect(body.retryAfterSec).toBeLessThanOrEqual(3000);
    expect(sender).not.toHaveBeenCalled();
  });
});
