/**
 * #80 — outbox claim/lease: concurrent deliverers send at most once while the lease is live.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const sendEmailMock = vi.hoisted(() =>
  vi.fn(
    async (): Promise<
      { ok: true } | { ok: false; error: string; definitelyNotSent?: boolean }
    > => {
      await new Promise((resolve) => setTimeout(resolve, 80));
      return { ok: true };
    },
  ),
);

vi.mock("@/lib/email/sender", () => ({
  sendEmail: sendEmailMock,
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("notification outbox claim/lease", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let claimOutboxDelivery: typeof import("@/lib/notifications/outbox").claimOutboxDelivery;
  let deliverOutboxRow: typeof import("@/lib/notifications/outbox").deliverOutboxRow;

  let userId = "";
  let outboxId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ claimOutboxDelivery, deliverOutboxRow } = await import(
      "@/lib/notifications/outbox"
    ));

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const user = await prisma.user.create({
      data: completeClientData({
        email: `outbox-claim-${suffix}@test.local`,
        phone: `+38050${String(Date.now()).slice(-7)}`,
        emailVerified: new Date("2030-01-01T00:00:00.000Z"),
      }),
    });
    userId = user.id;

    const row = await prisma.notificationOutbox.create({
      data: {
        userId,
        eventType: "booking_cancelled_by_masseur",
        channel: "email",
        status: "pending",
        nextAttemptAt: new Date(),
        payloadJson: JSON.stringify({
          locale: "en",
          slotStartIso: "2030-01-15T10:00:00.000Z",
          timeZone: "Europe/Kyiv",
          timeZoneLabel: "Kyiv, UTC+2",
          massageType: "classic",
          otherPartyName: "Test",
          cancelReasonKey: null,
          cancelReasonText: null,
          appPath: "/client/dashboard",
        }),
      },
      select: { id: true },
    });
    outboxId = row.id;
  });

  afterAll(async () => {
    if (!prisma) return;
    if (outboxId) {
      await prisma.notificationOutbox.deleteMany({ where: { id: outboxId } });
    }
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    await prisma.$disconnect();
  });

  it("safely sends old payloads and rejects malformed payloads", async () => {
    sendEmailMock.mockClear();
    const payload = { locale: "en", slotStartIso: "2030-01-15T10:00:00.000Z", timeZone: "Europe/Kyiv", timeZoneLabel: "Kyiv", massageType: "classic", otherPartyName: "Test", appPath: "/client/dashboard?address=secret", clientAddress: "SYNTHETIC ADDRESS", cancelReasonKey: "other", cancelReasonText: "SYNTHETIC REASON" };
    const good = await prisma.notificationOutbox.create({ data: { userId, eventType: "booking_cancelled_by_masseur", status: "pending", nextAttemptAt: new Date(), payloadJson: JSON.stringify(payload) } });
    const bad = await prisma.notificationOutbox.create({ data: { userId, eventType: "booking_cancelled_by_masseur", status: "pending", nextAttemptAt: new Date(), payloadJson: "{}" } });
    try {
      await deliverOutboxRow(good.id);
      expect(sendEmailMock).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(sendEmailMock.mock.calls)).not.toMatch(/SYNTHETIC ADDRESS|SYNTHETIC REASON|address=secret/);
      await deliverOutboxRow(bad.id);
      expect(sendEmailMock).toHaveBeenCalledTimes(1);
      expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: bad.id } })).status).toBe("dead");
    } finally { await prisma.notificationOutbox.deleteMany({ where: { id: { in: [good.id, bad.id] } } }); }
  });

  it("does not send a confirmation without an accessible current booking", async () => {
    sendEmailMock.mockClear();
    const row = await prisma.notificationOutbox.create({ data: { userId, eventType: "booking_confirmed", channel: "email", status: "pending", payloadJson: JSON.stringify({ locale: "en", slotStartIso: "2030-01-15T10:00:00.000Z", timeZone: "Europe/Kyiv", timeZoneLabel: "Kyiv", massageType: "classic", otherPartyName: "Test", appPath: "/client/dashboard" }) } });
    try {
      await deliverOutboxRow(row.id);
      expect(sendEmailMock).not.toHaveBeenCalled();
      expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: row.id } })).status).toBe("dead");
    } finally { await prisma.notificationOutbox.delete({ where: { id: row.id } }); }
  });

  it("retries only a confirmed provider rejection", async () => {
    const row = await prisma.notificationOutbox.create({ data: { userId, eventType: "booking_cancelled_by_masseur", channel: "email", status: "pending", payloadJson: JSON.stringify({ locale: "en", slotStartIso: "2030-01-15T10:00:00.000Z", timeZone: "Europe/Kyiv", timeZoneLabel: "Kyiv", massageType: "classic", otherPartyName: "Test", appPath: "/client/dashboard" }) } });
    sendEmailMock.mockClear();
    sendEmailMock.mockResolvedValueOnce({ ok: false, error: "send_failed", definitelyNotSent: true });
    try {
      await deliverOutboxRow(row.id);
      const saved = await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: row.id } });
      expect(saved.status).toBe("pending");
      expect(saved.attemptCount).toBe(1);
      expect(saved.nextAttemptAt?.getTime()).toBeGreaterThan(Date.now());
    } finally { await prisma.notificationOutbox.delete({ where: { id: row.id } }); }
  });

  it("continues other deliveries while one provider call is slow", async () => {
    await prisma.notificationOutbox.update({ where: { id: outboxId }, data: { nextAttemptAt: new Date(Date.now() + 600_000) } });
    const payloadJson = JSON.stringify({ locale: "en", slotStartIso: "2030-01-15T10:00:00.000Z", timeZone: "Europe/Kyiv", timeZoneLabel: "Kyiv", massageType: "classic", otherPartyName: "Test", appPath: "/client/dashboard" });
    const rows = await Promise.all([1, 2].map(() => prisma.notificationOutbox.create({ data: { userId, eventType: "booking_cancelled_by_masseur", channel: "email", status: "pending", payloadJson } })));
    let release!: () => void;
    let secondStarted!: () => void;
    const slow = new Promise<void>((resolve) => { release = resolve; });
    const fastStarted = new Promise<void>((resolve) => { secondStarted = resolve; });
    sendEmailMock.mockClear();
    sendEmailMock.mockImplementationOnce(async () => { await slow; return { ok: true }; });
    sendEmailMock.mockImplementationOnce(async () => { secondStarted(); return { ok: true }; });
    try {
      const { processNotificationOutbox } = await import("@/lib/notifications/outbox");
      const processing = processNotificationOutbox(50);
      await Promise.race([fastStarted, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("second delivery blocked")), 5_000))]);
      expect(sendEmailMock).toHaveBeenCalledTimes(2);
      release();
      await processing;
    } finally {
      release();
      await prisma.notificationOutbox.deleteMany({ where: { id: { in: rows.map(row => row.id) } } });
      await prisma.notificationOutbox.update({ where: { id: outboxId }, data: { nextAttemptAt: new Date() } });
    }
  });

  it("lets only one concurrent deliverer claim and send", async () => {
    sendEmailMock.mockClear();

    await Promise.all([
      deliverOutboxRow(outboxId),
      deliverOutboxRow(outboxId),
      deliverOutboxRow(outboxId),
    ]);

    expect(sendEmailMock).toHaveBeenCalledTimes(1);

    const row = await prisma.notificationOutbox.findUniqueOrThrow({
      where: { id: outboxId },
      select: { status: true, leaseExpiresAt: true, sentAt: true },
    });
    expect(row.status).toBe("sent");
    expect(row.sentAt).toBeInstanceOf(Date);
    expect(row.leaseExpiresAt).toBeNull();

    // Already sent — further claims fail.
    expect(await claimOutboxDelivery(outboxId)).toBeNull();
    await deliverOutboxRow(outboxId);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
  });

  it("does not let a stale failure overwrite sent after reclaim", async () => {
    // Worker A claims and sends slowly (fails). Mid-flight a reclaimer marks
    // the row sent. A's markFailed must not flip sent → failed.
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const user = await prisma.user.create({
      data: completeClientData({
        email: `outbox-stale-${suffix}@test.local`,
        phone: `+38050${String(Date.now()).slice(-7)}`,
        emailVerified: new Date("2030-01-01T00:00:00.000Z"),
      }),
    });
    const created = await prisma.notificationOutbox.create({
      data: {
        userId: user.id,
        eventType: "booking_cancelled_by_masseur",
        channel: "email",
        status: "pending",
        nextAttemptAt: new Date(),
        payloadJson: JSON.stringify({
          locale: "en",
          slotStartIso: "2030-01-15T10:00:00.000Z",
          timeZone: "Europe/Kyiv",
          timeZoneLabel: "Kyiv, UTC+2",
          massageType: "classic",
          otherPartyName: "Test",
          cancelReasonKey: null,
          cancelReasonText: null,
          appPath: "/client/dashboard",
        }),
      },
      select: { id: true },
    });

    sendEmailMock.mockClear();
    sendEmailMock.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
      return { ok: false as const, error: "stale_worker_timeout" };
    });

    const deliverPromise = deliverOutboxRow(created.id);

    // Wait until A has claimed, then simulate successful reclaim → sent.
    // Fixed sleeps flake on slow CI; poll for the claim instead.
    let midStatus = "pending";
    for (let i = 0; i < 50; i += 1) {
      const mid = await prisma.notificationOutbox.findUniqueOrThrow({
        where: { id: created.id },
        select: { status: true },
      });
      midStatus = mid.status;
      if (mid.status === "processing") break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(midStatus).toBe("processing");

    await prisma.notificationOutbox.update({
      where: { id: created.id },
      data: {
        status: "sent",
        sentAt: new Date(),
        attemptCount: 1,
        nextAttemptAt: null,
        leaseExpiresAt: null,
        lastError: null,
      },
    });

    await deliverPromise;

    const after = await prisma.notificationOutbox.findUniqueOrThrow({
      where: { id: created.id },
      select: { status: true, lastError: true },
    });
    expect(after.status).toBe("sent");
    expect(after.lastError).toBeNull();
    expect(sendEmailMock).toHaveBeenCalledTimes(1);

    await prisma.notificationOutbox.deleteMany({ where: { id: created.id } });
    await prisma.user.deleteMany({ where: { id: user.id } });
  });

  it("does not retry an ambiguous provider failure automatically", async () => {
    const row = await prisma.notificationOutbox.create({ data: {
      userId, eventType: "booking_cancelled_by_masseur", channel: "email", status: "pending",
      payloadJson: JSON.stringify({ locale: "en", slotStartIso: "2030-01-15T10:00:00.000Z", timeZone: "Europe/Kyiv", timeZoneLabel: "Kyiv", massageType: "classic", otherPartyName: "Test", appPath: "/client/dashboard" }),
    } });
    sendEmailMock.mockClear();
    sendEmailMock.mockResolvedValueOnce({ ok: false, error: "network failure with private content" });
    await deliverOutboxRow(row.id);
    expect(await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({
      status: "uncertain", lastError: "delivery_unconfirmed", nextAttemptAt: null,
    });
    await deliverOutboxRow(row.id);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    await prisma.notificationOutbox.delete({ where: { id: row.id } });
  });

  it("does not reclaim an expired lease or erase uncertain legacy failures", async () => {
    const expired = await prisma.notificationOutbox.create({ data: {
      userId, eventType: "booking_cancelled_by_masseur", channel: "email", status: "processing",
      leaseExpiresAt: new Date("2020-01-01T00:00:00.000Z"), createdAt: new Date("2020-01-01T00:00:00.000Z"), payloadJson: "{}",
    } });
    const failed = await prisma.notificationOutbox.create({ data: {
      userId, eventType: "booking_cancelled_by_masseur", channel: "email", status: "failed", attemptCount: 1,
      createdAt: new Date("2020-01-01T00:00:00.000Z"), payloadJson: "{}",
    } });
    expect(await claimOutboxDelivery(expired.id)).toBeNull();
    const { deleteExpiredOutboxRows } = await import("@/lib/notifications/outbox-cleanup");
    await deleteExpiredOutboxRows({ now: new Date(), limit: 500 });
    expect(await prisma.notificationOutbox.count({ where: { id: { in: [expired.id, failed.id] } } })).toBe(2);
    const { processNotificationOutbox } = await import("@/lib/notifications/outbox");
    await processNotificationOutbox(500);
    const rows = await prisma.notificationOutbox.findMany({ where: { id: { in: [expired.id, failed.id] } } });
    expect(rows).toHaveLength(2);
    expect(rows.every(row => row.status === "uncertain")).toBe(true);
    await prisma.notificationOutbox.deleteMany({ where: { id: { in: [expired.id, failed.id] } } });
  });

  it("accepts a late confirmed result from the original worker without retrying", async () => {
    const row = await prisma.notificationOutbox.create({ data: {
      userId, eventType: "booking_cancelled_by_masseur", channel: "email", status: "pending",
      payloadJson: JSON.stringify({ locale: "en", slotStartIso: "2030-01-15T10:00:00.000Z", timeZone: "Europe/Kyiv", timeZoneLabel: "Kyiv", massageType: "classic", otherPartyName: "Test", appPath: "/client/dashboard" }),
    } });
    let release!: () => void;
    let started!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    const sending = new Promise<void>(resolve => { started = resolve; });
    sendEmailMock.mockClear();
    sendEmailMock.mockImplementationOnce(async () => { started(); await blocked; return { ok: true }; });
    const now = new Date();
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(now);
      const delivery = deliverOutboxRow(row.id);
      await sending;
      vi.setSystemTime(new Date(now.getTime() + 3 * 60_000));
      const { processNotificationOutbox } = await import("@/lib/notifications/outbox");
      await processNotificationOutbox(500);
      expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: row.id } })).status).toBe("uncertain");
      release();
      await delivery;
      expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: row.id } })).status).toBe("sent");
      expect(sendEmailMock).toHaveBeenCalledTimes(1);
    } finally {
      release();
      vi.useRealTimers();
      await prisma.notificationOutbox.deleteMany({ where: { id: row.id } });
    }
  });
});
