import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const dbUrl = process.env.TEST_DATABASE_URL;
if (dbUrl) process.env.DATABASE_URL = dbUrl;
const state = vi.hoisted(() => ({ masseur: "" }));
vi.mock("@/auth/masseur", () => ({ auth: async () => (state.masseur ? { user: { id: state.masseur } } : null) }));

const describeDb = dbUrl ? describe : describe.skip;
describeDb("masseur today", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let route: typeof import("@/app/api/masseur/today/route");
  const ids: string[] = [];
  const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  async function user(portal: "client" | "masseur", data: Record<string, unknown> = {}) {
    const row = await prisma.user.create({
      data: { portal, name: "Today", email: `today-${ids.length}-${tag}@test.local`, ...data },
    });
    ids.push(row.id);
    return row;
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    route = await import("@/app/api/masseur/today/route");
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it("refuses a visitor and a blocked masseur", async () => {
    state.masseur = "";
    expect((await route.GET()).status).toBe(401);
    state.masseur = (await user("masseur", { blockedAt: new Date() })).id;
    expect((await route.GET()).status).toBe(403);
  });

  it("returns only the signed-in masseur's sessions, without contacts", async () => {
    const me = await user("masseur");
    const other = await user("masseur");
    const client = await user("client");
    const start = new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000 + 48 * 3_600_000);
    const booking = (masseurId: string, data: Record<string, unknown> = {}) =>
      prisma.booking.create({
        data: {
          masseurId,
          clientUserId: client.id,
          clientName: "Ann",
          clientPhone: "+380501119999",
          clientAddress: "Secret street 1",
          note: "private note",
          servicePlace: "home_visit",
          slotStart: start,
          ...data,
        },
      });
    const mine = await booking(me.id);
    await booking(other.id, { clientUserId: (await user("client")).id });
    state.masseur = me.id;

    const response = await route.GET();
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body.next.bookingId).toBe(mine.id);
    expect(body.changes.map((change: { bookingId: string }) => change.bookingId)).toEqual([mine.id]);
    expect(JSON.stringify(body)).not.toMatch(/380501119999|Secret street|private note/);

    await prisma.booking.update({
      where: { id: mine.id },
      data: { status: "cancelled", cancelledBy: "client", cancelledAt: new Date(), cancelReason: "other", cancelReasonText: "private reason" },
    });
    const after = await (await route.GET()).json();
    expect(after.next).toBeNull();
    expect(after.changes).toMatchObject([{ kind: "cancelled", bookingId: mine.id }]);
    expect(JSON.stringify(after)).not.toContain("private reason");
  });
});
