/**
 * #388 — client cancellation history: window, ownership, privacy, cleanup.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const session = vi.hoisted(() => ({ clientId: "" as string, allowed: true }));

vi.mock("@/lib/client-session.server", () => ({
  requireClientSession: async () =>
    session.allowed
      ? { ok: true, userId: session.clientId }
      : { ok: false, response: Response.json({ error: "unauthorized" }, { status: 401 }) },
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;
const DAY = 86_400_000;

type Row = {
  id: string;
  cancelledBy: "client" | "masseur" | null;
  cancelReason: string | null;
  cancelReasonText: string | null;
  masseurName: string | null;
  masseurDeleted: boolean;
};

describeDb("client cancellation history (#388)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let GET: typeof import("@/app/api/bookings/cancelled/route").GET;
  let processBookingCleanup: typeof import("@/lib/booking-cleanup").processBookingCleanup;

  const tag = `${Date.now()}`;
  const digits = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
  let masseurId = "";
  let clientId = "";
  let otherClientId = "";
  let slotCounter = 0;

  async function booking(data: Record<string, unknown>) {
    slotCounter += 1;
    return prisma.booking.create({
      data: {
        masseurId,
        clientUserId: clientId,
        clientName: "History Client",
        clientPhone: "+380501112233",
        clientAddress: "Secret street 1",
        note: "private note",
        slotStart: new Date(Date.now() + (10 + slotCounter) * DAY),
        massageType: "classic",
        servicePlace: "home_visit",
        status: "cancelled",
        cancelledBy: "client",
        cancelledAt: new Date(Date.now() - DAY),
        cancelReason: "cant_make_it",
        ...data,
      } as never,
    });
  }

  async function list(): Promise<Row[]> {
    const response = await GET();
    expect(response.status).toBe(200);
    return ((await response.json()) as { sessions: Row[] }).sessions;
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ GET } = await import("@/app/api/bookings/cancelled/route"));
    ({ processBookingCleanup } = await import("@/lib/booking-cleanup"));
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `canc-m-${tag}@test.local`,
        phone: `+380671${digits()}`,
        slug: `canc-m-${tag}`,
        name: "History Masseur",
      }),
    });
    const client = await prisma.user.create({
      data: completeClientData({ email: `canc-c-${tag}@test.local`, phone: `+380672${digits()}` }),
    });
    const other = await prisma.user.create({
      data: completeClientData({ email: `canc-o-${tag}@test.local`, phone: `+380673${digits()}` }),
    });
    masseurId = masseur.id;
    clientId = client.id;
    otherClientId = other.id;
    session.clientId = clientId;
  });

  beforeEach(async () => {
    session.allowed = true;
    session.clientId = clientId;
    await prisma.booking.deleteMany({ where: { masseurId } });
    await prisma.user.update({ where: { id: masseurId }, data: { deletedAt: null } });
    await prisma.user.update({ where: { id: clientId }, data: { deletedAt: null } });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.booking.deleteMany({ where: { masseurId } });
    await prisma.user.deleteMany({ where: { id: { in: [masseurId, clientId, otherClientId].filter(Boolean) } } });
    await prisma.$disconnect();
  });

  it("lists cancellations by the client and by the masseur, newest first", async () => {
    const older = await booking({ cancelledAt: new Date(Date.now() - 3 * DAY) });
    const newer = await booking({ cancelledBy: "masseur", cancelReason: "other", cancelReasonText: "Ill", cancelledAt: new Date(Date.now() - DAY) });
    const rows = await list();
    expect(rows.map((row) => row.id)).toEqual([newer.id, older.id]);
    expect(rows[0]).toMatchObject({ cancelledBy: "masseur", cancelReason: "other", cancelReasonText: "Ill" });
    expect(rows[1]).toMatchObject({ cancelledBy: "client", cancelReason: "cant_make_it" });
  });

  it("keeps only the retention window, other clients' and non-cancelled bookings out", async () => {
    const inside = await booking({});
    await booking({ cancelledAt: new Date(Date.now() - 8 * DAY) });
    await booking({ clientUserId: otherClientId });
    await booking({ status: "confirmed", cancelledAt: null, cancelledBy: null, cancelReason: null });
    expect((await list()).map((row) => row.id)).toEqual([inside.id]);
  });

  it("never returns address, note or phone", async () => {
    await booking({});
    const response = await GET();
    const text = JSON.stringify(await response.json());
    expect(text).not.toContain("Secret street");
    expect(text).not.toContain("private note");
    expect(text).not.toContain("+380501112233");
    expect(text).not.toContain("clientAddress");
  });

  it("hides the reason text when its author's account is deleted and names a deleted masseur neutrally", async () => {
    await booking({ cancelReason: "other", cancelReasonText: "client words" });
    await prisma.user.update({ where: { id: clientId }, data: { deletedAt: new Date() } });
    expect((await list())[0]).toMatchObject({ cancelReason: "other", cancelReasonText: null });
    await prisma.user.update({ where: { id: clientId }, data: { deletedAt: null } });
    await prisma.user.update({ where: { id: masseurId }, data: { deletedAt: new Date() } });
    expect((await list())[0]).toMatchObject({ masseurName: null, masseurDeleted: true });
  });

  it("is refused without a client session", async () => {
    session.allowed = false;
    expect((await GET()).status).toBe(401);
  });

  it("drops bookings once the regular cleanup removed them", async () => {
    const stale = await booking({ cancelledAt: new Date(Date.now() - 3 * DAY) });
    expect((await list()).map((row) => row.id)).toContain(stale.id);
    await processBookingCleanup({ now: new Date(Date.now() + 8 * DAY), limit: 50 });
    expect((await list()).map((row) => row.id)).not.toContain(stale.id);
  });

  it("returns at most 50 rows", async () => {
    await prisma.booking.createMany({
      data: Array.from({ length: 52 }, (_, index) => ({
        masseurId,
        clientUserId: clientId,
        clientName: "History Client",
        clientPhone: "+380501112233",
        slotStart: new Date(Date.now() + (100 + index) * DAY),
        status: "cancelled" as const,
        cancelledBy: "client" as const,
        cancelledAt: new Date(Date.now() - DAY),
        cancelReason: "cant_make_it" as const,
        massageType: "classic",
        servicePlace: "private_office",
      })),
    });
    expect(await list()).toHaveLength(50);
  });
});
