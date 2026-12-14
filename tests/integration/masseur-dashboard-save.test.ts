import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "./mock-rate-limit";
import { completeMasseurData, slotInsideBookingWindow } from "./fixtures";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (databaseUrl) process.env.DATABASE_URL = databaseUrl;
const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/auth/masseur", () => ({
  auth: async () => ({ user: { id: session.userId } }),
}));

describe.skipIf(!databaseUrl)("atomic dashboard save (#369)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let patch: typeof import("@/app/api/masseur/profile/route").PATCH;
  let get: typeof import("@/app/api/masseur/profile/route").GET;
  let userId = "";
  const slot = slotInsideBookingWindow(14, 10);
  const next = new Date(slot.getTime() + 3_600_000);
  const profile = {
    name: "Saved Name", phone: "+380501222222", timezone: "Europe/Kyiv",
    city: { placeId: "test-place-1", countryCode: "UA", nameEn: "Kyiv", nameUk: "Київ" },
    servicePlaces: ["private_office"], addresses: ["New address"], professionLabels: ["masseur"],
    massageTypes: ["classic"], preferredLocale: "en",
  };
  const settings = { bookingLeadHours: 2, cancelCutoffHours: 24, reminderHours: 12 };
  const request = (body: unknown) => new Request("http://test/api/masseur/profile", {
    method: "PATCH", body: JSON.stringify(body),
  });

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ PATCH: patch, GET: get } = await import("@/app/api/masseur/profile/route"));
    const user = await prisma.user.create({
      data: completeMasseurData({ email: `save-369-${Date.now()}@test.local`, slug: `save-369-${Date.now()}` }),
    });
    userId = user.id;
    session.userId = userId;
  });
  beforeEach(async () => {
    await prisma.booking.deleteMany({ where: { masseurId: userId } });
    await prisma.availabilitySlot.deleteMany({ where: { masseurId: userId } });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("rolls back profile, rules and earlier hours if a later hour is booked", async () => {
    await prisma.availabilitySlot.createMany({ data: [slot, next].map(start => ({
      masseurId: userId, start, end: new Date(start.getTime() + 3_600_000),
    })) });
    await prisma.booking.create({ data: {
      masseurId: userId, slotStart: next, clientName: "Fixture", clientPhone: "+380501234567",
    } });
    const response = await patch(request({
      profile, settings,
      changes: [slot, next].map(start => ({ start: start.toISOString(), active: false })),
    }));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "slot_booked", start: next.toISOString() });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { addresses: true } });
    expect(user.name).toBe("Test Masseur");
    expect(user.bookingLeadHours).toBe(1);
    expect(user.addresses[0].text).toBe("1 Test Street");
    expect(await prisma.availabilitySlot.count({ where: { masseurId: userId } })).toBe(2);
  });

  it("commits all three parts together", async () => {
    const response = await patch(request({
      profile, settings, changes: [{ start: slot.toISOString(), active: true }],
    }));
    expect(response.status).toBe(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { addresses: true } });
    expect(user.name).toBe("Saved Name");
    expect(user.bookingLeadHours).toBe(2);
    expect(user.reminderHours).toBe(12);
    expect(user.addresses[0].text).toBe("New address");
    expect(await prisma.availabilitySlot.count({ where: { masseurId: userId } })).toBe(1);
  });

  it("reports real availability without confusing it with a booking", async () => {
    await prisma.availabilitySlot.create({ data: { masseurId: userId, start: slot, end: next } });
    await prisma.booking.create({ data: {
      masseurId: userId, slotStart: next, clientName: "Fixture", clientPhone: "+380501234567",
    } });
    const query = new URLSearchParams({ start: slot.toISOString() });
    query.append("start", next.toISOString());
    const response = await get(new Request(`http://test/api/masseur/profile?${query}`));
    expect(response.status).toBe(200);
    expect((await response.json()).savedStarts).toEqual([slot.toISOString()]);
  });

  it("waits for a concurrent booking and rejects the full save", async () => {
    await prisma.user.update({ where: { id: userId }, data: {
      name: "Before concurrent save", bookingLeadHours: 1,
    } });
    await prisma.availabilitySlot.create({ data: {
      masseurId: userId, start: slot, end: next,
    } });
    const { lockMasseurBookings } = await import("@/lib/booking-conflict");
    let release!: () => void;
    let locked!: () => void;
    const acquired = new Promise<void>(resolve => { locked = resolve; });
    const wait = new Promise<void>(resolve => { release = resolve; });
    const booking = prisma.$transaction(async tx => {
      await lockMasseurBookings(tx, userId);
      locked();
      await wait;
      await tx.booking.create({ data: {
        masseurId: userId, slotStart: slot, clientName: "Concurrent", clientPhone: "+380501234567",
      } });
    });
    await acquired;
    const save = patch(request({
      profile, settings, changes: [{ start: slot.toISOString(), active: false }],
    }));
    release();
    await booking;
    const response = await save;
    expect(response.status).toBe(409);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.name).toBe("Before concurrent save");
    expect(user.bookingLeadHours).toBe(1);
    expect(await prisma.availabilitySlot.count({ where: { masseurId: userId } })).toBe(1);
  });
});
