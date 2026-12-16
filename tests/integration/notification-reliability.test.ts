import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const sendEmailMock = vi.hoisted(() => vi.fn(async (): Promise<{ ok: true; mode: "provider" } | { ok: false; error: "send_failed"; definitelyNotSent?: boolean }> => ({ ok: true, mode: "provider" })));
vi.mock("@/lib/email/sender", () => ({ sendEmail: sendEmailMock }));

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeDb("notification reliability", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let processDueBookingReminders: typeof import("@/lib/notifications/outbox").processDueBookingReminders;
  let notifyBookingCreated: typeof import("@/lib/notifications/outbox").notifyBookingCreated;
  let deliverOutboxRow: typeof import("@/lib/notifications/outbox").deliverOutboxRow;
  let processNotificationOutbox: typeof import("@/lib/notifications/outbox").processNotificationOutbox;
  const prefix = `reliability-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const now = new Date();
  const userIds: string[] = [];
  const dueIds: string[] = [];

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ processDueBookingReminders, notifyBookingCreated, deliverOutboxRow, processNotificationOutbox } = await import("@/lib/notifications/outbox"));
    const users = [];
    const bookings = [];
    for (let i = 0; i < 54; i++) {
      const masseurId = `${prefix}-m-${i}`;
      const clientId = `${prefix}-c-${i}`;
      const bookingId = `${prefix}-b-${i}`;
      userIds.push(masseurId, clientId);
      users.push({ id: masseurId, email: `${masseurId}@test.local`, portal: "masseur", name: "Test", reminderHours: i < 51 ? null : 4 });
      users.push({ id: clientId, email: `${clientId}@test.local`, portal: "client", name: "Test" });
      bookings.push({ id: bookingId, masseurId, clientUserId: clientId, clientName: "Test", clientPhone: "", slotStart: new Date(now.getTime() + (i < 51 ? 1 : 2) * 3_600_000), createdAt: new Date(now.getTime() - (i === 53 ? 1 : 6) * 3_600_000), status: "confirmed" as const });
      if (i === 51 || i === 52) dueIds.push(bookingId);
    }
    await prisma.user.createMany({ data: users });
    await prisma.booking.createMany({ data: bookings });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.booking.deleteMany({ where: { id: { startsWith: prefix } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  it("skips ineligible candidates, handles multiple batches, and avoids duplicates across workers", async () => {
    await Promise.all([processDueBookingReminders(now, 1), processDueBookingReminders(now, 1)]);
    const bookings = await prisma.booking.findMany({ where: { id: { in: dueIds } }, select: { reminderSentAt: true } });
    expect(bookings).toHaveLength(2);
    expect(bookings.every((row) => row.reminderSentAt !== null)).toBe(true);
    expect(await prisma.notificationOutbox.count({ where: { bookingId: { in: dueIds }, eventType: "booking_reminder" } })).toBe(4);
    expect(await prisma.inAppNotification.count({ where: { bookingId: { in: dueIds }, eventType: "booking_reminder" } })).toBe(2);
    const late = await prisma.booking.findUniqueOrThrow({ where: { id: `${prefix}-b-53` }, select: { reminderSentAt: true } });
    expect(late.reminderSentAt).toBeNull();
  });

  it("uses current channel preferences and sends after a channel is enabled", async () => {
    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: dueIds[0] }, select: { clientUserId: true } });
    const userId = booking.clientUserId!;
    await prisma.user.update({ where: { id: userId }, data: { emailVerified: new Date() } });
    await prisma.notificationPreference.create({ data: { userId, eventType: "booking_reminder", emailEnabled: false, telegramEnabled: false } });
    const job = await prisma.notificationOutbox.findFirstOrThrow({ where: { bookingId: dueIds[0], eventType: "booking_reminder", channel: "email" } });
    sendEmailMock.mockClear();
    await deliverOutboxRow(job.id);
    expect(sendEmailMock).not.toHaveBeenCalled();
    expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("pending");
    await prisma.notificationPreference.update({ where: { userId_eventType: { userId, eventType: "booking_reminder" } }, data: { emailEnabled: true } });
    await prisma.notificationOutbox.update({ where: { id: job.id }, data: { nextAttemptAt: new Date(0) } });
    await deliverOutboxRow(job.id);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("sent");
  });

  it("suppresses a reminder after cancellation and for a blocked recipient", async () => {
    const cancelled = await prisma.notificationOutbox.findFirstOrThrow({ where: { bookingId: dueIds[1], eventType: "booking_reminder", channel: "email" } });
    await prisma.booking.update({ where: { id: dueIds[1] }, data: { status: "cancelled" } });
    sendEmailMock.mockClear();
    await deliverOutboxRow(cancelled.id);
    expect(sendEmailMock).not.toHaveBeenCalled();
    expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: cancelled.id } })).status).toBe("dead");
    const blocked = await prisma.notificationOutbox.findFirstOrThrow({ where: { bookingId: dueIds[0], eventType: "booking_reminder", channel: "telegram" } });
    await prisma.user.update({ where: { id: blocked.userId }, data: { blockedAt: new Date() } });
    await deliverOutboxRow(blocked.id);
    expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: blocked.id } })).status).toBe("dead");
  });

  it("does not duplicate notification jobs when event creation is repeated", async () => {
    await Promise.all([notifyBookingCreated(dueIds[0], false), notifyBookingCreated(dueIds[0], false)]);
    expect(await prisma.notificationOutbox.count({ where: { bookingId: dueIds[0], eventType: { in: ["booking_created", "booking_confirmed"] } } })).toBe(4);
    expect(await prisma.inAppNotification.count({ where: { bookingId: dueIds[0], eventType: { in: ["booking_created", "booking_confirmed"] } } })).toBe(2);
  });
  it("does not let 50 unavailable channels block a deliverable job", async () => {
    await prisma.notificationOutbox.deleteMany({ where: { bookingId: { startsWith: prefix } } });
    const payload = JSON.stringify({ locale: "en", slotStartIso: new Date(now.getTime() + 2 * 3_600_000).toISOString(), timeZone: "Europe/Kyiv", timeZoneLabel: "Kyiv", massageType: "classic", otherPartyName: "Test", appPath: "/client/dashboard" });
    const rows = Array.from({ length: 51 }, (_, i) => ({ userId: `${prefix}-c-${i}`, bookingId: `${prefix}-b-${i}`, eventType: "booking_confirmed" as const, channel: "email" as const, status: "pending" as const, payloadJson: payload, createdAt: new Date(now.getTime() - 5_000) }));
    await prisma.notificationOutbox.createMany({ data: rows });
    const readyUser = `${prefix}-c-52`;
    await prisma.user.update({ where: { id: readyUser }, data: { emailVerified: new Date(), blockedAt: null } });
    await prisma.booking.update({ where: { id: dueIds[1] }, data: { status: "confirmed" } });
    const ready = await prisma.notificationOutbox.create({ data: { userId: readyUser, bookingId: dueIds[1], eventType: "booking_confirmed", channel: "email", status: "pending", payloadJson: payload } });
    sendEmailMock.mockClear();
    const result = await processNotificationOutbox(50);
    expect(result.processed).toBeGreaterThanOrEqual(52);
    expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: ready.id } })).status).toBe("sent");
    expect(sendEmailMock).toHaveBeenCalledWith(expect.objectContaining({ to: `${readyUser}@test.local` }));
  });

  it("preserves existing legacy duplicates and does not create another for that channel", async () => {
    const bookingId = `${prefix}-b-50`;
    const userId = `${prefix}-c-50`;
    await prisma.notificationOutbox.deleteMany({ where: { userId, bookingId } });
    const old = { userId, bookingId, eventType: "booking_confirmed" as const, channel: "email" as const, payloadJson: "{}" };
    await prisma.notificationOutbox.createMany({ data: [old, old] });
    await notifyBookingCreated(bookingId, false);
    const rows = await prisma.notificationOutbox.findMany({ where: { userId, bookingId, eventType: "booking_confirmed", channel: "email" } });
    expect(rows).toHaveLength(2);
    expect(rows.every(row => row.deliveryKey === null)).toBe(true);
  });

  it("keeps legacy duplicates but sends at most one", async () => {
    const bookingId = `${prefix}-b-48`;
    const userId = `${prefix}-c-48`;
    await prisma.notificationOutbox.deleteMany({ where: { bookingId, userId } });
    await prisma.user.update({ where: { id: userId }, data: { emailVerified: new Date() } });
    const payloadJson = JSON.stringify({ locale: "en", slotStartIso: new Date(now.getTime() + 3_600_000).toISOString(), timeZone: "Europe/Kyiv", timeZoneLabel: "Kyiv", massageType: "classic", otherPartyName: "Test", appPath: "/client/dashboard" });
    const data = { userId, bookingId, eventType: "booking_confirmed" as const, channel: "email" as const, status: "pending" as const, payloadJson };
    const first = await prisma.notificationOutbox.create({ data });
    const second = await prisma.notificationOutbox.create({ data });
    sendEmailMock.mockClear();
    await Promise.all([deliverOutboxRow(first.id), deliverOutboxRow(second.id)]);
    const rows = await prisma.notificationOutbox.findMany({ where: { id: { in: [first.id, second.id] } } });
    expect(rows).toHaveLength(2);
    expect(rows.filter(row => row.status === "sent")).toHaveLength(1);
    expect(rows.filter(row => row.lastError === "duplicate_legacy")).toHaveLength(1);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const older = await prisma.notificationOutbox.create({ data: { ...data, createdAt: new Date(now.getTime() - 10_000) } });
    sendEmailMock.mockClear();
    await deliverOutboxRow(older.id);
    expect(sendEmailMock).not.toHaveBeenCalled();
    expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: older.id } })).lastError).toBe("duplicate_legacy");
  });

  it("does not retry a rejected confirmation after cancellation but queues the cancellation", async () => {
    const bookingId = `${prefix}-b-49`;
    const userId = `${prefix}-c-49`;
    await prisma.notificationOutbox.deleteMany({ where: { bookingId } });
    await prisma.user.update({ where: { id: userId }, data: { emailVerified: new Date() } });
    await notifyBookingCreated(bookingId, false);
    const job = await prisma.notificationOutbox.findFirstOrThrow({ where: { bookingId, userId, eventType: "booking_confirmed", channel: "email" } });
    sendEmailMock.mockClear();
    sendEmailMock.mockResolvedValueOnce({ ok: false, error: "send_failed", definitelyNotSent: true });
    await deliverOutboxRow(job.id);
    expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("pending");
    await prisma.booking.update({ where: { id: bookingId }, data: { status: "cancelled", cancelledBy: "client", cancelledAt: new Date() } });
    const { notifyClientCancelledBooking } = await import("@/lib/notifications/outbox");
    await notifyClientCancelledBooking(bookingId);
    await prisma.notificationOutbox.update({ where: { id: job.id }, data: { nextAttemptAt: new Date(0) } });
    await deliverOutboxRow(job.id);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("dead");
    expect(await prisma.notificationOutbox.count({ where: { bookingId, eventType: "booking_cancelled_by_client", status: "pending" } })).toBe(2);
  });

  it("retains a booking while a delivery is unresolved so it cannot become anonymous", async () => {
    const bookingId = `${prefix}-b-53`;
    await prisma.booking.update({ where: { id: bookingId }, data: { status: "cancelled", cancelledAt: new Date(now.getTime() - 10 * 86_400_000) } });
    const job = await prisma.notificationOutbox.create({ data: { userId: `${prefix}-c-53`, bookingId, eventType: "booking_cancelled_by_masseur", status: "pending", payloadJson: "{}" } });
    const { processBookingCleanup } = await import("@/lib/booking-cleanup");
    await processBookingCleanup({ now, limit: 500 });
    expect(await prisma.booking.findUnique({ where: { id: bookingId } })).not.toBeNull();
    await prisma.notificationOutbox.update({ where: { id: job.id }, data: { status: "sent", sentAt: now } });
    await processBookingCleanup({ now, limit: 500 });
    expect(await prisma.booking.findUnique({ where: { id: bookingId } })).toBeNull();
  });

});
