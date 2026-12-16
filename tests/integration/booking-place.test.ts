/**
 * #283 — place of service + client address on booking create.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "./mock-rate-limit";
import {
  completeClientData,
  completeMasseurData,
  slotInsideBookingWindow,
} from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const session = vi.hoisted(() => ({ clientId: "", masseurId: "" }));

vi.mock("@/lib/client-session.server", () => ({
  requireClientSession: async () => ({ ok: true, userId: session.clientId }),
}));
vi.mock("@/auth/masseur", () => ({
  auth: async () => ({ user: { id: session.masseurId } }),
}));
vi.mock("@/lib/notifications/outbox", () => ({
  queueBookingCreated: vi.fn(async () => undefined),
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("booking place of service (#283)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let clientPost: typeof import("@/app/api/bookings/route").POST;
  let masseurPost: typeof import("@/app/api/masseur/bookings/route").POST;
  let clientGetAvailability: typeof import("@/app/api/masseurs/[id]/availability/route").GET;
  let masseurId: string;
  let clientId: string;

  const HOUR = 60 * 60 * 1000;
  const base = slotInsideBookingWindow(14, 10);

  function post(url: string, body: unknown) {
    return new Request(`http://test${url}`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ POST: clientPost } = await import("@/app/api/bookings/route"));
    ({ POST: masseurPost } = await import("@/app/api/masseur/bookings/route"));
    ({ GET: clientGetAvailability } = await import(
      "@/app/api/masseurs/[id]/availability/route"
    ));

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `place-m-${suffix}@test.local`,
        phone: `+38050${String(Date.now()).slice(-7)}`,
        servicePlaces: '["home_visit","private_office"]',
        massageTypes: '["classic"]',
        homeVisitMinHours: 2,
        homeVisitTravelNoteEn: "Call about travel",
        homeVisitTravelNoteUk: "Зателефонуйте щодо дороги",
      }),
    });
    const client = await prisma.user.create({
      data: completeClientData({
        email: `place-c-${suffix}@test.local`,
        name: "Place Client",
        phone: `+38067${String(Date.now()).slice(-7)}`,
      }),
    });
    masseurId = masseur.id;
    clientId = client.id;
    session.masseurId = masseur.id;
    session.clientId = client.id;
  });

  beforeEach(async () => {
    await prisma.booking.deleteMany({ where: { masseurId } });
    await prisma.availabilitySlot.deleteMany({ where: { masseurId } });
    await prisma.availabilitySlot.createMany({
      data: [
        {
          masseurId,
          start: base,
          end: new Date(base.getTime() + HOUR),
        },
        {
          masseurId,
          start: new Date(base.getTime() + HOUR),
          end: new Date(base.getTime() + 2 * HOUR),
        },
      ],
    });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.booking.deleteMany({
      where: { OR: [{ masseurId }, { clientUserId: clientId }] },
    });
    await prisma.availabilitySlot.deleteMany({ where: { masseurId } });
    await prisma.user.deleteMany({
      where: { id: { in: [masseurId, clientId].filter(Boolean) } },
    });
    await prisma.$disconnect();
  });

  it("rejects home visit without an address", async () => {
    const response = await clientPost(
      post("/api/bookings", {
        masseurId,
        servicePlace: "home_visit",
        slotStarts: [base.toISOString()],
      }),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toMatch(/client_address|invalid/i);
  });

  it("rejects a place the masseur does not offer", async () => {
    const response = await clientPost(
      post("/api/bookings", {
        masseurId,
        servicePlace: "clinic",
        slotStarts: [base.toISOString()],
      }),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("invalid_service_place");
  });

  it("stores home visit address and returns it on own availability", async () => {
    const second = new Date(base.getTime() + HOUR);
    const response = await clientPost(
      post("/api/bookings", {
        masseurId,
        servicePlace: "home_visit",
        clientAddress: "12 Home Street, apt 3",
        massageType: "classic",
        slotStarts: [base.toISOString(), second.toISOString()],
      }),
    );
    expect(response.status).toBe(201);
    const { bookings, groupId } = await response.json();
    const stored = await prisma.booking.findUniqueOrThrow({
      where: { id: bookings[0].id },
    });
    expect(stored.servicePlace).toBe("home_visit");
    expect(stored.clientAddress).toBe("12 Home Street, apt 3");
    expect(stored.bookingGroupId).toBe(groupId);
    expect(stored.bookingGroupSize).toBe(2);
    const group = await prisma.booking.findMany({ where: { bookingGroupId: groupId } });
    expect(group).toHaveLength(2);
    expect(group.every(row => row.clientUserId === stored.clientUserId && row.bookingGroupSize === 2)).toBe(true);

    const availability = await clientGetAvailability(
      new Request(
        `http://test/api/masseurs/${masseurId}/availability?from=${encodeURIComponent(base.toISOString())}&to=${encodeURIComponent(new Date(base.getTime() + HOUR).toISOString())}`,
      ),
      { params: Promise.resolve({ id: masseurId }) },
    );
    expect(availability.status).toBe(200);
    const data = await availability.json();
    const mine = data.slots.find(
      (slot: { start: string; mine?: boolean }) =>
        slot.start === base.toISOString() && slot.mine,
    );
    expect(mine?.servicePlace).toBe("home_visit");
    expect(mine?.clientAddress).toBe("12 Home Street, apt 3");
  });

  it("clears address for non-home walk-ins", async () => {
    const response = await masseurPost(
      post("/api/masseur/bookings", {
        clientName: "Walk-in",
        clientPhone: "+380501234567",
        servicePlace: "private_office",
        clientAddress: "should be ignored",
        massageType: "classic",
        slotStart: base.toISOString(),
      }),
    );
    expect(response.status).toBe(201);
    const { booking } = await response.json();
    const stored = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(stored.servicePlace).toBe("private_office");
    expect(stored.clientAddress).toBeNull();
  });
});
