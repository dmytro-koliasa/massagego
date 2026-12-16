import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";

const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/client-session.server", () => ({
  requireClientSession: async () => session.userId
    ? { ok: true, userId: session.userId }
    : { ok: false, response: new Response(null, { status: 401 }) },
}));

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;
describeDb("upcoming client sessions", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let get: typeof import("@/app/api/bookings/upcoming/route").GET;
  let masseurId = "";
  let clientId = "";
  let otherId = "";
  const ids: string[] = [];

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ GET: get } = await import("@/app/api/bookings/upcoming/route"));
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const masseur = await prisma.user.create({ data: completeMasseurData({ email: `upcoming-m-${stamp}@test.local`, phone: null, name: "Fixture Masseur" }) });
    const client = await prisma.user.create({ data: completeClientData({ email: `upcoming-c-${stamp}@test.local`, phone: null }) });
    const other = await prisma.user.create({ data: completeClientData({ email: `upcoming-o-${stamp}@test.local`, phone: null }) });
    masseurId = masseur.id; clientId = client.id; otherId = other.id;
    const now = Date.now();
    const examples = [
      { owner: clientId, start: now - 2 * 3_600_000, status: "confirmed" as const },
      { owner: clientId, start: now - 30 * 60_000, status: "confirmed" as const },
      { owner: clientId, start: now + 2 * 3_600_000, status: "confirmed" as const },
      { owner: clientId, start: now + 4 * 3_600_000, status: "cancelled" as const },
      { owner: otherId, start: now + 6 * 3_600_000, status: "confirmed" as const },
      { owner: clientId, start: now + 450 * 86_400_000, status: "confirmed" as const },
    ];
    for (const example of examples) {
      const booking = await prisma.booking.create({ data: { masseurId, clientUserId: example.owner, clientName: "Fixture", clientPhone: "+380501111111", clientAddress: "PRIVATE ADDRESS", note: "PRIVATE NOTE", slotStart: new Date(example.start), status: example.status, massageType: "classic" } });
      ids.push(booking.id);
    }
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.booking.deleteMany({ where: { id: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: [masseurId, clientId, otherId] } } });
    await prisma.$disconnect();
  });

  it("requires a client session", async () => {
    session.userId = "";
    expect((await get()).status).toBe(401);
  });

  it("returns only the owner's ongoing and future confirmed sessions without private details", async () => {
    session.userId = clientId;
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const data = await response.json();
    expect(data.sessions.map((item: { id: string }) => item.id)).toEqual([ids[1], ids[2], ids[5]]);
    expect(JSON.stringify(data)).not.toMatch(/PRIVATE ADDRESS|PRIVATE NOTE|380501111111/);
  });
  it("uses the deleted-user marker without leaking the former name", async () => {
    session.userId = clientId;
    await prisma.user.update({ where: { id: masseurId }, data: { deletedAt: new Date() } });
    try {
      const response = await get();
      const data = await response.json();
      expect(data.sessions).toHaveLength(3);
      expect(data.sessions.every((item: { masseurDeleted: boolean; masseurName: string | null }) => item.masseurDeleted && item.masseurName === null)).toBe(true);
      expect(JSON.stringify(data)).not.toContain("Fixture Masseur");
    } finally { await prisma.user.update({ where: { id: masseurId }, data: { deletedAt: null } }); }
  });

});
