import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const dbUrl = process.env.TEST_DATABASE_URL;
if (dbUrl) process.env.DATABASE_URL = dbUrl;
const state = vi.hoisted(() => ({ client: "", masseur: "", portal: "", sendOk: true, sent: [] as string[] }));
vi.mock("@/auth/client", () => ({ auth: async () => (state.client ? { user: { id: state.client } } : null) }));
vi.mock("@/auth/masseur", () => ({ auth: async () => (state.masseur ? { user: { id: state.masseur } } : null) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(state.portal ? { "x-portal": state.portal } : {}) }));
vi.mock("@/lib/email/sender", () => ({
  localInboxAvailable: async () => true,
  sendEmail: async ({ to }: { to: string }) => {
    state.sent.push(to);
    return state.sendOk ? { ok: true } : { ok: false, error: "send_failed" };
  },
}));

const describeDb = dbUrl ? describe : describe.skip;
describeDb("account password link", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let route: typeof import("@/app/api/account/password-link/route");
  const ids: string[] = [];
  const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  async function user(portal: "client" | "masseur", data: Record<string, unknown> = {}) {
    const row = await prisma.user.create({
      data: { portal, email: `link-${ids.length}-${tag}@test.local`, passwordHash: "x", emailVerified: new Date(), ...data },
    });
    ids.push(row.id);
    return row;
  }
  function signIn(portal: "client" | "masseur", id: string) {
    state.client = state.masseur = "";
    state[portal] = id;
    state.portal = portal;
    state.sent = [];
    state.sendOk = true;
  }
  const request = (method: "GET" | "POST") =>
    new Request("http://test/api/account/password-link", {
      method,
      headers: state.portal ? { "x-portal": state.portal } : {},
    });
  const send = () => route.POST(request("POST"));
  const tokens = (id: string) => prisma.verificationToken.findMany({ where: { identifier: { endsWith: id } } });

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    route = await import("@/app/api/account/password-link/route");
    process.env.AUTH_URL ||= "http://localhost:3000";
  });
  afterAll(async () => {
    if (!prisma) return;
    for (const id of ids) await prisma.verificationToken.deleteMany({ where: { identifier: { endsWith: id } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it.each(["client", "masseur"] as const)("mails a %s only at the account address", async (portal) => {
    const me = await user(portal);
    signIn(portal, me.id);
    expect((await send()).status).toBe(200);
    expect(state.sent).toEqual([me.email]);
    expect(await tokens(me.id)).toHaveLength(1);
    const info = await (await route.GET(request("GET"))).json();
    expect(info).toMatchObject({ hasPassword: true, hasGoogle: false, email: me.email, emailVerified: true });
    expect(info).not.toHaveProperty("passwordHash");
  });

  it("sends a reclaim link while the address is unverified", async () => {
    const me = await user("client", { emailVerified: null });
    signIn("client", me.id);
    expect((await send()).status).toBe(200);
    expect((await tokens(me.id))[0]?.identifier).toContain("reclaim");
  });

  it("refuses a missing portal, a wrong portal, a blocked account and a guest", async () => {
    const me = await user("client");
    signIn("client", me.id);
    state.portal = "";
    expect((await send()).status).toBe(409);
    state.portal = "masseur";
    expect((await send()).status).toBe(401);
    signIn("client", (await user("client", { blockedAt: new Date() })).id);
    expect((await send()).status).toBe(403);
    signIn("client", "");
    expect((await send()).status).toBe(401);
    expect(state.sent).toEqual([]);
  });

  it("offers no password link to a Google-only account", async () => {
    const me = await user("masseur", { passwordHash: null, accounts: { create: { type: "oidc", provider: "google", providerAccountId: `g-${tag}` } } });
    signIn("masseur", me.id);
    expect(await (await route.GET(request("GET"))).json()).toMatchObject({ hasPassword: false, hasGoogle: true });
    expect((await send()).status).toBe(400);
    expect(state.sent).toEqual([]);
  });

  it("reports a failed delivery and then rate limits", async () => {
    const me = await user("client");
    signIn("client", me.id);
    state.sendOk = false;
    expect((await send()).status).toBe(502);
    let status = 502;
    for (let i = 0; i < 30 && status !== 429; i++) status = (await send()).status;
    expect(status).toBe(429);
  });
});
