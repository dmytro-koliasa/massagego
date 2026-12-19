import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const dbUrl = process.env.TEST_DATABASE_URL;
if (dbUrl) process.env.DATABASE_URL = dbUrl;
const state = vi.hoisted(() => ({ client: "", masseur: "", portal: "" }));
vi.mock("@/auth/client", () => ({ auth: async () => (state.client ? { user: { id: state.client } } : null) }));
vi.mock("@/auth/masseur", () => ({ auth: async () => (state.masseur ? { user: { id: state.masseur } } : null) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(state.portal ? { "x-portal": state.portal } : {}) }));

const describeDb = dbUrl ? describe : describe.skip;
describeDb("own complaint history", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let route: typeof import("@/app/api/complaints/route");
  const ids: string[] = [];
  const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  async function user(portal: "client" | "masseur", name: string) {
    const row = await prisma.user.create({
      data: { portal, name, email: `history-${ids.length}-${tag}@test.local` },
    });
    ids.push(row.id);
    return row;
  }
  function signIn(portal: "client" | "masseur", id: string) {
    state.client = state.masseur = "";
    state[portal] = id;
    state.portal = portal;
  }
  async function list(cursor?: string) {
    const response = await route.GET(
      new Request(`http://test/api/complaints${cursor ? `?cursor=${cursor}` : ""}`, {
        headers: state.portal ? { "x-portal": state.portal } : {},
      }),
    );
    return { status: response.status, body: await response.json() };
  }
  const complaint = (reporterId: string, targetId: string, data: Record<string, unknown> = {}) =>
    prisma.complaint.create({
      data: { reporterId, targetId, category: "rude", body: "private text", adminNote: "internal", ...data },
    });

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    route = await import("@/app/api/complaints/route");
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it.each(["client", "masseur"] as const)("shows a %s only their own complaints", async (portal) => {
    const me = await user(portal, "Me");
    const other = await user(portal === "client" ? "masseur" : "client", "Other");
    const mine = await complaint(me.id, other.id, { status: "resolved" });
    await complaint(other.id, me.id);
    signIn(portal, me.id);

    const { status, body } = await list();
    expect(status).toBe(200);
    expect(body).toEqual({
      nextCursor: null,
      complaints: [{
        reference: mine.id.slice(-8).toUpperCase(),
        status: "resolved",
        category: "rude",
        createdAt: mine.createdAt.toISOString(),
        // Neither the booking nor the review is left, so the type is unknown.
        type: null,
        targetName: "Other",
        targetDeleted: false,
      }],
    });
  });

  it("refuses a missing portal and a portal without a session", async () => {
    const me = await user("client", "Me");
    signIn("client", me.id);
    state.portal = "";
    expect((await list()).status).toBe(409);
    state.portal = "masseur";
    expect((await list()).status).toBe(401);
  });

  it("shows a reopened complaint as open and hides a deleted account's name", async () => {
    const me = await user("client", "Me");
    const other = await user("masseur", "Gone");
    const row = await complaint(me.id, other.id, { status: "dismissed", category: "no_show" });
    await prisma.complaint.update({ where: { id: row.id }, data: { status: "open" } });
    await prisma.user.update({ where: { id: other.id }, data: { deletedAt: new Date() } });
    signIn("client", me.id);

    expect((await list()).body.complaints[0]).toMatchObject({
      status: "open", type: "user", targetName: null, targetDeleted: true,
    });
  });

  it("pages ten at a time, newest first", async () => {
    const me = await user("client", "Me");
    const other = await user("masseur", "Other");
    for (let i = 0; i < 11; i += 1) await complaint(me.id, other.id, { createdAt: new Date(2026, 0, i + 1) });
    signIn("client", me.id);

    const first = (await list()).body;
    expect(first.complaints).toHaveLength(10);
    expect(first.complaints[0].createdAt).toBe(new Date(2026, 0, 11).toISOString());
    const second = (await list(first.nextCursor)).body;
    expect(second.complaints.map((c: { createdAt: string }) => c.createdAt)).toEqual([new Date(2026, 0, 1).toISOString()]);
    expect(second.nextCursor).toBeNull();
  });
});
