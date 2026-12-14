/**
 * #298 — home-visit total block (min hours) + massage type on create.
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
  notifyBookingCreated: vi.fn(async () => undefined),
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("home-visit travel block (#298)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let clientPost: typeof import("@/app/api/bookings/route").POST;
  let masseurPost: typeof import("@/app/api/masseur/bookings/route").POST;
  let masseurId: string;
  let clientId: string;

  const HOUR = 60 * 60 * 1000;
  const base = slotInsideBookingWindow(14, 10);
  const hour2 = new Date(base.getTime() + HOUR);
  const hour3 = new Date(base.getTime() + 2 * HOUR);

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

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `hv-m-${suffix}@test.local`,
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
        email: `hv-c-${suffix}@test.local`,
        name: "Home Visit Client",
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
        { masseurId, start: base, end: hour2 },
        { masseurId, start: hour2, end: hour3 },
        {
          masseurId,
          start: hour3,
          end: new Date(hour3.getTime() + HOUR),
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

  it("rejects a single-hour home visit", async () => {
    const response = await clientPost(
      post("/api/bookings", {
        masseurId,
        servicePlace: "home_visit",
        clientAddress: "9 Road St",
        massageType: "classic",
        slotStarts: [base.toISOString()],
      }),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("HOME_VISIT_MIN_HOURS");
  });

  it("rejects home visit without a massage type", async () => {
    const response = await clientPost(
      post("/api/bookings", {
        masseurId,
        servicePlace: "home_visit",
        clientAddress: "9 Road St",
        slotStarts: [base.toISOString(), hour2.toISOString()],
      }),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(
      /massage_type|invalid_massage_type/,
    );
  });

  it("rejects stale attempts from both portals after removing the last type (#368)", async () => {
    const where = { id: masseurId };
    await prisma.user.update({ where, data: { massageTypes: "[]" } });
    try {
      for (const servicePlace of ["home_visit", "private_office"]) {
        const visit = {
          servicePlace,
          massageType: "classic",
          clientAddress: servicePlace === "home_visit" ? "9 Road St" : undefined,
          slotStarts: [base.toISOString(), hour2.toISOString()],
        };
        const client = await clientPost(post("/api/bookings", { masseurId, ...visit }));
        expect(client.status).toBe(409);
        expect((await client.json()).error).toBe("MASSEUR_NOT_READY");
        const manual = await masseurPost(post("/api/masseur/bookings", {
          ...visit, clientName: "Walk-in", clientPhone: "+380501234567",
        }));
        expect(manual.status).toBe(400);
        expect((await manual.json()).error).toBe("massage_type_required");
      }
      expect(await prisma.booking.count({ where: { masseurId } })).toBe(0);
    } finally {
      await prisma.user.update({ where, data: { massageTypes: '["classic"]' } });
    }
  });

  it("creates an N-hour home visit for the client", async () => {
    const note = "Private preference\nSecond line";
    const response = await clientPost(
      post("/api/bookings", {
        masseurId,
        note,
        servicePlace: "home_visit",
        clientAddress: "9 Road St",
        massageType: "classic",
        slotStarts: [base.toISOString(), hour2.toISOString()],
      }),
    );
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.bookings).toHaveLength(2);
    const { listMasseurAvailability } = await import("@/lib/masseur-availability-store");
    const load = (id: string) => listMasseurAvailability({
      masseurId: id, timeZone: "Europe/Kyiv", from: base, to: new Date(hour2.getTime() + HOUR),
    });
    expect((await load(masseurId)).slots.map(slot => slot.note)).toEqual([note, note]);
    expect((await load("unrelated-masseur")).slots).toEqual([]);
    await prisma.booking.updateMany({ where: { masseurId }, data: { status: "cancelled" } });
    expect((await load(masseurId)).slots.map(slot => slot.note)).toEqual([null, null]);
    expect((await clientPost(post("/api/bookings", {
      masseurId, servicePlace: "private_office", massageType: "classic",
      slotStarts: [base.toISOString()],
    }))).status).toBe(201);
    expect((await load(masseurId)).slots[0]).toMatchObject({ status: "booked", note: null });
  });

  it("leaves non-home-visit one-hour booking unchanged", async () => {
    const response = await clientPost(
      post("/api/bookings", {
        masseurId,
        servicePlace: "private_office",
        massageType: "classic",
        slotStarts: [base.toISOString()],
      }),
    );
    expect(response.status).toBe(201);
    expect((await response.json()).bookings).toHaveLength(1);
  });

  it("rejects a short walk-in home visit and accepts N hours", async () => {
    const short = await masseurPost(
      post("/api/masseur/bookings", {
        clientName: "Walk-in",
        clientPhone: "+380501234567",
        servicePlace: "home_visit",
        clientAddress: "9 Road St",
        massageType: "classic",
        slotStart: base.toISOString(),
      }),
    );
    expect(short.status).toBe(400);
    expect((await short.json()).error).toBe("HOME_VISIT_MIN_HOURS");

    const ok = await masseurPost(
      post("/api/masseur/bookings", {
        clientName: "Walk-in",
        clientPhone: "+380501234567",
        servicePlace: "home_visit",
        clientAddress: "9 Road St",
        massageType: "classic",
        slotStarts: [base.toISOString(), hour2.toISOString()],
      }),
    );
    expect(ok.status).toBe(201);
    const body = await ok.json();
    expect(body.bookings).toHaveLength(2);
    expect(body.booking.id).toBe(body.bookings[0].id);
  });
});
