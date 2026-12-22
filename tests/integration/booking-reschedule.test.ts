/**
 * #387 — moving a booking: one transaction, old hours kept until the new ones exist.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "./mock-rate-limit";
import { completeClientData, completeMasseurData, slotInsideBookingWindow } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) process.env.DATABASE_URL = TEST_DATABASE_URL;

const session = vi.hoisted(() => ({ clientId: "" }));
vi.mock("@/lib/client-session.server", () => ({
  requireClientSession: async () => ({ ok: true, userId: session.clientId }),
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;
const HOUR = 3_600_000;

describeDb("client reschedule (database)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let POST: typeof import("@/app/api/bookings/reschedule/route").POST;
  const tag = `${Date.now()}`;
  const digits = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
  let masseurId = "";
  let clientId = "";
  let otherId = "";
  // Far enough ahead to be inside the window and outside the 24 h cut-off.
  const base = slotInsideBookingWindow(20, 10);
  const at = (hours: number) => new Date(base.getTime() + hours * HOUR);

  async function publish(...hours: number[]) {
    await prisma.availabilitySlot.createMany({
      data: hours.map((h) => ({ masseurId, start: at(h), end: at(h + 1) })),
      skipDuplicates: true,
    });
  }

  async function book(hours: number[], owner = clientId, extra: Record<string, unknown> = {}) {
    const group = randomUUID();
    const rows = [];
    for (const h of hours) {
      rows.push(
        await prisma.booking.create({
          data: {
            masseurId,
            clientUserId: owner,
            bookingGroupId: group,
            bookingGroupSize: hours.length,
            clientName: "Move Client",
            clientPhone: "+380501112233",
            slotStart: at(h),
            massageType: "classic",
            servicePlace: "private_office",
            note: "keep this note",
            status: "confirmed",
            ...extra,
          },
        }),
      );
    }
    await publish(...hours);
    return rows;
  }

  function move(bookingId: string, hours: number[], requestId = randomUUID()) {
    return POST(
      new Request("http://test/api/bookings/reschedule", {
        method: "POST",
        body: JSON.stringify({ bookingId, requestId, slotStarts: hours.map((h) => at(h).toISOString()) }),
      }),
    );
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ POST } = await import("@/app/api/bookings/reschedule/route"));
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `resched-m-${tag}@test.local`,
        phone: `+380671${digits()}`,
        slug: `resched-m-${tag}`,
        servicePlaces: '["private_office","home_visit"]',
        homeVisitTravelNoteEn: "Call me",
        homeVisitTravelNoteUk: "Подзвоніть",
      }),
    });
    const client = await prisma.user.create({
      data: completeClientData({ email: `resched-c-${tag}@test.local`, phone: `+380672${digits()}` }),
    });
    const other = await prisma.user.create({
      data: completeClientData({ email: `resched-o-${tag}@test.local`, phone: `+380673${digits()}` }),
    });
    masseurId = masseur.id;
    clientId = client.id;
    otherId = other.id;
  });

  beforeEach(async () => {
    session.clientId = clientId;
    await prisma.notificationOutbox.deleteMany({ where: { booking: { masseurId } } });
    await prisma.inAppNotification.deleteMany({ where: { booking: { masseurId } } });
    await prisma.booking.deleteMany({ where: { masseurId } });
    await prisma.availabilitySlot.deleteMany({ where: { masseurId } });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.notificationOutbox.deleteMany({ where: { booking: { masseurId } } });
    await prisma.inAppNotification.deleteMany({ where: { booking: { masseurId } } });
    await prisma.booking.deleteMany({ where: { masseurId } });
    await prisma.availabilitySlot.deleteMany({ where: { masseurId } });
    await prisma.user.deleteMany({ where: { id: { in: [masseurId, clientId, otherId].filter(Boolean) } } });
    await prisma.$disconnect();
  });

  it("moves a booking: old hour freed, new one kept, details carried over, one moved notice", async () => {
    const [old] = await book([0]);
    await publish(5);
    const requestId = randomUUID();
    const response = await move(old!.id, [5], requestId);
    expect(response.status).toBe(200);

    const before = await prisma.booking.findUniqueOrThrow({ where: { id: old!.id } });
    expect(before).toMatchObject({ status: "cancelled", cancelledBy: "client", cancelReason: "wrong_slot" });
    const fresh = await prisma.booking.findMany({ where: { masseurId, status: "confirmed" } });
    expect(fresh).toHaveLength(1);
    expect(fresh[0]).toMatchObject({
      bookingGroupId: requestId,
      slotStart: at(5),
      massageType: "classic",
      servicePlace: "private_office",
      note: "keep this note",
    });

    const rows = await prisma.notificationOutbox.findMany({ where: { booking: { masseurId } } });
    expect(rows.every((row) => row.bookingId === fresh[0]!.id)).toBe(true);
    expect(new Set(rows.map((row) => row.eventType))).toEqual(new Set(["booking_created", "booking_confirmed"]));
    expect(rows.some((row) => row.eventType === "booking_cancelled_by_client")).toBe(false);
    for (const row of rows) {
      expect(JSON.parse(row.payloadJson)).toMatchObject({
        rescheduledFromIso: at(0).toISOString(),
        slotStartIso: at(5).toISOString(),
      });
    }
  });

  it("keeps the old booking when the new hour is taken", async () => {
    const [old] = await book([0]);
    await book([5], otherId);
    const response = await move(old!.id, [5]);
    expect(response.status).toBe(409);
    expect(((await response.json()) as { error: string }).error).toBe("slot_taken");
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: old!.id } })).status).toBe("confirmed");
    expect(await prisma.booking.count({ where: { masseurId, clientUserId: clientId } })).toBe(1);
    expect(await prisma.notificationOutbox.count({ where: { booking: { masseurId } } })).toBe(0);
  });

  it("keeps the old booking when the new hour is not published", async () => {
    const [old] = await book([0]);
    const response = await move(old!.id, [7]);
    expect(response.status).toBe(409);
    expect(((await response.json()) as { error: string }).error).toBe("slot_unavailable");
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: old!.id } })).status).toBe("confirmed");
  });

  it("keeps the old booking when the new hour is in time off", async () => {
    const [old] = await book([0]);
    await publish(6);
    const off = await prisma.timeOff.create({ data: { masseurId, start: at(5), end: at(8) } });
    try {
      const response = await move(old!.id, [6]);
      expect(((await response.json()) as { error: string }).error).toBe("slot_unavailable");
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: old!.id } })).status).toBe("confirmed");
    } finally {
      await prisma.timeOff.delete({ where: { id: off.id } });
    }
  });

  it("refuses once the cancel cut-off has passed and gives the masseur phone", async () => {
    const soon = new Date(Date.now() + 3 * HOUR);
    soon.setMinutes(0, 0, 0);
    const old = await prisma.booking.create({
      data: {
        masseurId, clientUserId: clientId, clientName: "Move Client", clientPhone: "+380501112233",
        slotStart: soon, massageType: "classic", servicePlace: "private_office", status: "confirmed",
      },
    });
    await publish(5);
    const response = await move(old.id, [5]);
    expect(response.status).toBe(409);
    const body = (await response.json()) as { error: string; masseurPhone: string | null };
    expect(body.error).toBe("CANCEL_CUTOFF_PASSED");
    expect(body.masseurPhone).toBeTruthy();
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: old.id } })).status).toBe("confirmed");
  });

  it("answers 404 for another client's or a missing booking", async () => {
    const [theirs] = await book([0], otherId);
    await publish(5);
    expect((await move(theirs!.id, [5])).status).toBe(404);
    expect((await move("does-not-exist", [5])).status).toBe(404);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: theirs!.id } })).status).toBe("confirmed");
  });

  it("answers a repeat of the same request with the same result and writes nothing more", async () => {
    const [old] = await book([0]);
    await publish(5);
    const requestId = randomUUID();
    expect((await move(old!.id, [5], requestId)).status).toBe(200);
    const total = await prisma.booking.count({ where: { masseurId } });
    const outbox = await prisma.notificationOutbox.count({ where: { booking: { masseurId } } });

    const again = await move(old!.id, [5], requestId);
    expect(again.status).toBe(200);
    expect(((await again.json()) as { repeated: boolean }).repeated).toBe(true);
    expect(await prisma.booking.count({ where: { masseurId } })).toBe(total);
    expect(await prisma.notificationOutbox.count({ where: { booking: { masseurId } } })).toBe(outbox);

    // The key of another client's move is refused, without saying why.
    session.clientId = otherId;
    const stolen = await move(old!.id, [5], requestId);
    expect(stolen.status).toBe(400);
    expect(((await stolen.json()) as { error: string }).error).toBe("invalid_request");
  });

  it("does not report success for a repeat after the new hours were cancelled", async () => {
    const [old] = await book([0]);
    await publish(5);
    const requestId = randomUUID();
    await move(old!.id, [5], requestId);
    await prisma.booking.updateMany({ where: { bookingGroupId: requestId }, data: { status: "cancelled" } });
    const again = await move(old!.id, [5], requestId);
    expect(again.status).toBe(409);
    expect(((await again.json()) as { error: string }).error).toBe("REQUEST_SUPERSEDED");
  });

  it("moves a whole group and allows a shift to an overlapping hour", async () => {
    const [first] = await book([0, 1]);
    await publish(2);
    const response = await move(first!.id, [1, 2]);
    expect(response.status).toBe(200);
    const confirmed = await prisma.booking.findMany({
      where: { masseurId, status: "confirmed" },
      orderBy: { slotStart: "asc" },
    });
    expect(confirmed.map((row) => row.slotStart?.getTime())).toEqual([at(1).getTime(), at(2).getTime()]);
    expect(await prisma.booking.count({ where: { masseurId, status: "cancelled" } })).toBe(2);
    // One notice for the whole move.
    const created = await prisma.notificationOutbox.findMany({
      where: { booking: { masseurId }, eventType: "booking_created" },
    });
    expect(new Set(created.map((row) => row.bookingId)).size).toBe(1);
  });

  it("refuses a different number of hours and an unchanged time", async () => {
    const [first] = await book([0, 1]);
    await publish(5);
    const wrongCount = await move(first!.id, [5]);
    expect(wrongCount.status).toBe(400);
    expect(((await wrongCount.json()) as { error: string }).error).toBe("slot_count_mismatch");
    const same = await move(first!.id, [0, 1]);
    expect(((await same.json()) as { error: string }).error).toBe("same_time");
    expect(await prisma.booking.count({ where: { masseurId, status: "confirmed" } })).toBe(2);
  });

  it("applies the home-visit rule to the new hours and keeps the old booking", async () => {
    const [first] = await book([0, 1], clientId, { servicePlace: "home_visit", clientAddress: "1 Test Street" });
    await publish(5, 9);
    const response = await move(first!.id, [5, 9]);
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toBe("HOME_VISIT_MIN_HOURS");
    expect(await prisma.booking.count({ where: { masseurId, status: "confirmed" } })).toBe(2);
  });

  it("lets only one of two clients win the same new hour", async () => {
    const [a] = await book([0]);
    const [b] = await book([1], otherId);
    await publish(5);
    const first = move(a!.id, [5]);
    session.clientId = otherId;
    const second = move(b!.id, [5]);
    const statuses = (await Promise.all([first, second])).map((response) => response.status).sort();
    expect(statuses).toEqual([200, 409]);
    expect(await prisma.booking.count({ where: { masseurId, status: "confirmed", slotStart: at(5) } })).toBe(1);
    // The winner holds the new hour; the loser still holds the old one.
    expect(await prisma.booking.count({ where: { masseurId, status: "confirmed" } })).toBe(2);
  });
});
