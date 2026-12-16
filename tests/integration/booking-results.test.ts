import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";

const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/client-session.server", () => ({
  requireClientSession: async () => session.userId
    ? { ok: true, userId: session.userId }
    : { ok: false, response: new Response(null, { status: 401 }) },
}));

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;
describeDb("booking result ownership and retention", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let getResult: typeof import("@/app/api/booking-results/[id]/route").GET;
  let getHistory: typeof import("@/app/api/booking-results/route").GET;
  let clientId = "", otherId = "", masseurId = "";
  const group = randomUUID();
  const ids: string[] = [];
  const request = () => new Request("http://localhost/api/booking-results");
  const detail = () => getResult(request(), { params: Promise.resolve({ id: group }) });

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ GET: getResult } = await import("@/app/api/booking-results/[id]/route"));
    ({ GET: getHistory } = await import("@/app/api/booking-results/route"));
    const stamp = randomUUID();
    const client = await prisma.user.create({ data: completeClientData({ email: `result-c-${stamp}@test.local`, phone: null }) });
    const other = await prisma.user.create({ data: completeClientData({ email: `result-o-${stamp}@test.local`, phone: null }) });
    const masseur = await prisma.user.create({ data: completeMasseurData({ email: `result-m-${stamp}@test.local`, phone: null }) });
    clientId = client.id; otherId = other.id; masseurId = masseur.id;
    for (let index = 0; index < 2; index++) {
      const row = await prisma.booking.create({ data: { clientUserId: clientId, masseurId, bookingGroupId: group, bookingGroupSize: 2, clientName: "Fixture", clientPhone: "000", slotStart: new Date(Date.now() + (index + 3) * 3_600_000), status: index ? "cancelled" : "confirmed" } });
      ids.push(row.id);
    }
    const old = await prisma.booking.create({ data: { clientUserId: clientId, masseurId, clientName: "Fixture", clientPhone: "000", slotStart: new Date(Date.now() + 8 * 3_600_000) } });
    ids.push(old.id);
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.booking.deleteMany({ where: { id: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: [clientId, otherId, masseurId] } } });
    await prisma.$disconnect();
  });

  it("rejects anonymous and other clients without revealing results", async () => {
    session.userId = "";
    expect((await detail()).status).toBe(401);
    session.userId = otherId;
    expect((await detail()).status).toBe(404);
    const history = await (await getHistory(request())).json();
    expect(history.results).toEqual([]);
  });

  it("shows original grouped sessions, their current statuses and no old ungrouped bookings", async () => {
    session.userId = clientId;
    const response = await detail();
    expect(response.headers.get("cache-control")).toContain("no-store");
    const { result } = await response.json();
    expect(result.count).toBe(2);
    expect(result.missing).toBe(0);
    expect(result.sessions.map((row: { status: string }) => row.status)).toEqual(["upcoming", "cancelled"]);
    const history = await (await getHistory(request())).json();
    expect(history.results).toHaveLength(1);
    expect(history.results[0].id).toBe(group);
  });

  it("reports partially removed records and removes the result when the last is deleted", async () => {
    session.userId = clientId;
    await prisma.booking.delete({ where: { id: ids[0] } });
    const data = await (await detail()).json();
    expect(data.result.count).toBe(2);
    expect(data.result.missing).toBe(1);
    await prisma.booking.delete({ where: { id: ids[1] } });
    expect((await detail()).status).toBe(404);
    const history = await (await getHistory(request())).json();
    expect(history.results).toEqual([]);
  });

  it("paginates history without mixing bookings from other clients", async () => {
    session.userId = clientId;
    for (let index = 0; index < 6; index++) {
      const row = await prisma.booking.create({ data: { clientUserId: clientId, masseurId, bookingGroupId: randomUUID(), bookingGroupSize: 1, clientName: "Fixture", clientPhone: "000", slotStart: new Date(Date.now() + (index + 10) * 3_600_000), createdAt: new Date(Date.now() + index * 1000) } });
      ids.push(row.id);
    }
    const first = await (await getHistory(request())).json();
    const second = await (await getHistory(new Request("http://localhost/api/booking-results?page=1"))).json();
    expect(first.results).toHaveLength(5);
    expect(first.hasMore).toBe(true);
    expect(second.results).toHaveLength(1);
    expect(second.hasMore).toBe(false);
    expect(new Set([...first.results, ...second.results].map((item: { id: string }) => item.id)).size).toBe(6);
  });
});
