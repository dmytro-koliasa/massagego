/**
 * #394 — open complaints protect bookings independently of other holds.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  completeClientData,
  completeMasseurData,
  slotInsideBookingWindow,
} from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const admin = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/admin-session.server", () => ({ requireAdmin: async () => ({ ok: true, userId: admin.userId }) }));
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("complaint retention hold (#132)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let createComplaint: typeof import("@/lib/complaints").createComplaint;
  let processBookingCleanup: typeof import("@/lib/booking-cleanup").processBookingCleanup;
  let masseurId = "";
  let clientId = "";
  let bookingId = "";

  async function waitForCleanupLock() {
    for (let attempt = 0; attempt < 100; attempt++) {
      const waiting = await prisma.$queryRaw<{ count: bigint }[]>`
        SELECT count(*)::bigint AS count FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'
          AND query LIKE '%ORDER BY id FOR UPDATE%'
      `;
      if (waiting[0].count > 0) return;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error("cleanup did not wait for the booking lock");
  }

  const slotStart = slotInsideBookingWindow(30, 10);

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ createComplaint } = await import("@/lib/complaints"));
    ({ processBookingCleanup } = await import("@/lib/booking-cleanup"));

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `hold-m-${suffix}@test.local`,
        phone: `+38050${String(Date.now()).slice(-7)}`,
      }),
    });
    const client = await prisma.user.create({
      data: completeClientData({
        email: `hold-c-${suffix}@test.local`,
        phone: `+38067${String(Date.now()).slice(-7)}`,
      }),
    });
    masseurId = masseur.id;
    clientId = client.id;
    admin.userId = masseur.id;
  });

  beforeEach(async () => {
    await prisma.complaint.deleteMany({
      where: { OR: [{ reporterId: clientId }, { targetId: masseurId }] },
    });
    await prisma.booking.deleteMany({
      where: { OR: [{ masseurId }, { clientUserId: clientId }] },
    });

    const booking = await prisma.booking.create({
      data: {
        masseurId,
        clientUserId: clientId,
        clientName: "Hold Client",
        clientPhone: "+380501111111",
        slotStart,
        status: "cancelled",
        cancelledBy: "client",
        cancelledAt: new Date("2020-01-01T00:00:00.000Z"),
        massageType: "classic",
        hasRetentionHold: false,
      },
    });
    bookingId = booking.id;
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.complaint.deleteMany({
      where: { OR: [{ reporterId: clientId }, { targetId: masseurId }] },
    });
    await prisma.booking.deleteMany({
      where: { OR: [{ masseurId }, { clientUserId: clientId }] },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [masseurId, clientId].filter(Boolean) } },
    });
    await prisma.$disconnect();
  });

  it("skips cleanup until the last open complaint closes without changing the general hold", async () => {
    const created = await createComplaint(prisma, {
      reporterId: clientId,
      reporterPortal: "client",
      bookingId,
      category: "rude",
      body: "Was rude during the session.",
    });
    expect(created.ok).toBe(true);

    const held = await prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
      select: { hasRetentionHold: true },
    });
    expect(held.hasRetentionHold).toBe(false);

    const second = await createComplaint(prisma, {
      reporterId: clientId,
      reporterPortal: "client",
      bookingId,
      category: "other",
      body: "Another complaint.",
    });
    expect(second.ok).toBe(true);

    await processBookingCleanup({
      now: new Date("2031-01-01T00:00:00.000Z"),
      limit: 50,
    });
    expect(
      await prisma.booking.count({ where: { id: bookingId } }),
    ).toBe(1);

    if (!created.ok || !second.ok) throw new Error("fixture complaint failed");
    const { PATCH } = await import("@/app/api/admin/complaints/[id]/route");
    const close = (id: string) => PATCH(new Request("http://test", {
      method: "PATCH", body: JSON.stringify({ status: "resolved" }),
    }), { params: Promise.resolve({ id }) });
    expect((await close(created.id)).status).toBe(200);
    await processBookingCleanup({ now: new Date("2031-01-01T00:00:00.000Z"), limit: 50 });
    expect(await prisma.booking.count({ where: { id: bookingId } })).toBe(1);
    expect((await close(second.id)).status).toBe(200);

    const released = await prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
      select: { hasRetentionHold: true },
    });
    expect(released.hasRetentionHold).toBe(false);

    await processBookingCleanup({
      now: new Date("2031-01-01T00:00:00.000Z"),
      limit: 50,
    });
    expect(
      await prisma.booking.count({ where: { id: bookingId } }),
    ).toBe(0);
  });

  it("preserves a pre-existing independent hold after a complaint closes", async () => {
    await prisma.booking.update({ where: { id: bookingId }, data: { hasRetentionHold: true } });
    const result = await createComplaint(prisma, {
      reporterId: clientId, reporterPortal: "client", bookingId, category: "rude", body: "Test complaint",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("fixture complaint failed");
    const { PATCH } = await import("@/app/api/admin/complaints/[id]/route");
    const response = await PATCH(new Request("http://test", {
      method: "PATCH", body: JSON.stringify({ status: "resolved" }),
    }), { params: Promise.resolve({ id: result.id }) });
    expect(response.status).toBe(200);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })).hasRetentionHold).toBe(true);
    await processBookingCleanup({ now: new Date("2031-01-01T00:00:00.000Z"), limit: 50 });
    expect(await prisma.booking.count({ where: { id: bookingId } })).toBe(1);
  });

  it("does not accept a complaint once cleanup has deleted the session", async () => {
    const cleanup = await processBookingCleanup({ now: new Date("2020-01-09T00:00:00.000Z"), limit: 50 });
    expect(cleanup.deletedCancelled).toBe(1);
    const repeat = await processBookingCleanup({ now: new Date("2020-01-09T00:00:00.000Z"), limit: 50 });
    expect(repeat.deletedCancelled).toBe(0);
    const result = await createComplaint(prisma, {
      reporterId: clientId, reporterPortal: "client", bookingId, category: "rude", body: "Test complaint",
    });
    expect(result).toEqual({ ok: false, error: "booking_not_found" });
    expect(await prisma.complaint.count({ where: { reporterId: clientId } })).toBe(0);
  });

  it("rechecks an already-selected booking after a concurrent complaint takes the lock", async () => {
    let unlock!: () => void;
    let acquired!: () => void;
    const locked = new Promise<void>(resolve => { acquired = resolve; });
    const proceed = new Promise<void>(resolve => { unlock = resolve; });
    const complaint = prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`;
      acquired();
      await proceed;
      await tx.complaint.create({ data: {
        reporterId: clientId, targetId: masseurId, bookingId,
        category: "rude", body: "Concurrent complaint", status: "open",
      } });
    });
    await locked;
    const cleanup = processBookingCleanup({ now: new Date("2031-01-01T00:00:00.000Z"), limit: 50 });
    try {
      await waitForCleanupLock();
    } finally {
      unlock();
    }
    await complaint;
    const result = await cleanup;
    expect(result.deletedCancelled).toBe(0);
    expect(await prisma.booking.count({ where: { id: bookingId } })).toBe(1);
    expect(await prisma.complaint.count({ where: { bookingId, status: "open" } })).toBe(1);
  });

  it("reopens a complaint after cleanup without a false session link", async () => {
    const created = await createComplaint(prisma, {
      reporterId: clientId, reporterPortal: "client", bookingId, category: "rude", body: "Test complaint",
    });
    if (!created.ok) throw new Error("fixture complaint failed");
    await prisma.complaint.update({ where: { id: created.id }, data: { status: "resolved" } });
    await processBookingCleanup({ now: new Date("2031-01-01T00:00:00.000Z"), limit: 50 });
    const { PATCH } = await import("@/app/api/admin/complaints/[id]/route");
    const response = await PATCH(new Request("http://test", {
      method: "PATCH", body: JSON.stringify({ status: "open" }),
    }), { params: Promise.resolve({ id: created.id }) });
    expect(response.status).toBe(200);
    expect(await prisma.complaint.findUniqueOrThrow({ where: { id: created.id } })).toMatchObject({ status: "open", bookingId: null });
  });

  it("keeps every complaint accepted during concurrent cleanup linked to its session", async () => {
    const [result, cleanup] = await Promise.all([
      createComplaint(prisma, {
        reporterId: clientId, reporterPortal: "client", bookingId, category: "rude", body: "Concurrent submission",
      }),
      processBookingCleanup({ now: new Date("2031-01-01T00:00:00.000Z"), limit: 50 }),
    ]);
    if (result.ok) {
      expect(await prisma.booking.count({ where: { id: bookingId } })).toBe(1);
      expect(await prisma.complaint.findUniqueOrThrow({ where: { id: result.id } })).toMatchObject({ bookingId, status: "open" });
      expect(cleanup.deletedCancelled).toBe(0);
    } else {
      expect(result.error).toBe("booking_not_found");
      expect(await prisma.booking.count({ where: { id: bookingId } })).toBe(0);
      expect(await prisma.complaint.count({ where: { reporterId: clientId } })).toBe(0);
    }
  });

  it("reopening a linked complaint protects the session from subsequent cleanup", async () => {
    const created = await createComplaint(prisma, {
      reporterId: clientId, reporterPortal: "client", bookingId, category: "rude", body: "Test complaint",
    });
    if (!created.ok) throw new Error("fixture complaint failed");
    await prisma.complaint.update({ where: { id: created.id }, data: { status: "resolved" } });
    const { PATCH } = await import("@/app/api/admin/complaints/[id]/route");
    const response = await PATCH(new Request("http://test", {
      method: "PATCH", body: JSON.stringify({ status: "open" }),
    }), { params: Promise.resolve({ id: created.id }) });
    expect(response.status).toBe(200);
    await processBookingCleanup({ now: new Date("2031-01-01T00:00:00.000Z"), limit: 50 });
    expect(await prisma.booking.count({ where: { id: bookingId } })).toBe(1);
    expect(await prisma.complaint.findUniqueOrThrow({ where: { id: created.id } })).toMatchObject({ status: "open", bookingId });
  });

  it("serializes concurrent reopening and cleanup without losing a live link", async () => {
    const created = await createComplaint(prisma, {
      reporterId: clientId, reporterPortal: "client", bookingId, category: "rude", body: "Test complaint",
    });
    if (!created.ok) throw new Error("fixture complaint failed");
    await prisma.complaint.update({ where: { id: created.id }, data: { status: "resolved" } });
    const { PATCH } = await import("@/app/api/admin/complaints/[id]/route");
    const [response] = await Promise.all([
      PATCH(new Request("http://test", { method: "PATCH", body: JSON.stringify({ status: "open" }) }),
        { params: Promise.resolve({ id: created.id }) }),
      processBookingCleanup({ now: new Date("2031-01-01T00:00:00.000Z"), limit: 50 }),
    ]);
    expect(response.status).toBe(200);
    const complaint = await prisma.complaint.findUniqueOrThrow({ where: { id: created.id } });
    expect(complaint.status).toBe("open");
    const exists = await prisma.booking.count({ where: { id: bookingId } });
    expect(complaint.bookingId).toBe(exists ? bookingId : null);
  });

  it.each([
    { label: "a new independent hold", change: { hasRetentionHold: true } },
    { label: "a later cancellation date", change: { cancelledAt: new Date("2040-01-01T00:00:00.000Z") } },
    { label: "a status change", change: { status: "confirmed" as const, slotStart: new Date("2040-01-01T00:00:00.000Z") } },
  ])("rechecks $label before deleting a selected booking", async ({ change }) => {
    let unlock!: () => void;
    let acquired!: () => void;
    const locked = new Promise<void>(resolve => { acquired = resolve; });
    const proceed = new Promise<void>(resolve => { unlock = resolve; });
    const update = prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`;
      acquired();
      await proceed;
      await tx.booking.update({ where: { id: bookingId }, data: change });
    });
    await locked;
    const cleanup = processBookingCleanup({ now: new Date("2031-01-01T00:00:00.000Z"), limit: 50 });
    try {
      await waitForCleanupLock();
    } finally {
      unlock();
    }
    await update;
    const result = await cleanup;
    expect(result.deletedCancelled).toBe(0);
    expect(await prisma.booking.count({ where: { id: bookingId } })).toBe(1);
  });
});
