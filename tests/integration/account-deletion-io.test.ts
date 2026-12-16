import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (databaseUrl) process.env.DATABASE_URL = databaseUrl;

describe.skipIf(!databaseUrl)("account deletion I/O barrier", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let wait: typeof import("@/lib/account-deletion-io").waitForAccountIO;
  let clientId = "";
  let masseurId = "";
  let bookingId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ waitForAccountIO: wait } = await import("@/lib/account-deletion-io"));
    const stamp = `${Date.now()}`;
    const client = await prisma.user.create({ data: completeClientData({ email: `io-client-${stamp}@test.local` }) });
    const masseur = await prisma.user.create({ data: completeMasseurData({ email: `io-masseur-${stamp}@test.local` }) });
    clientId = client.id;
    masseurId = masseur.id;
    const booking = await prisma.booking.create({ data: {
      clientUserId: clientId, masseurId, clientName: "Fixture", clientPhone: "+380501111111", slotStart: new Date("2030-01-01T10:00:00Z"),
    } });
    bookingId = booking.id;
  });
  beforeEach(async () => {
    await prisma.notificationOutbox.deleteMany({ where: { OR: [{ userId: clientId }, { userId: masseurId }] } });
    await prisma.accountUploadAttempt.deleteMany({ where: { userId: clientId } });
  });
  afterAll(async () => {
    await prisma.notificationOutbox.deleteMany({ where: { OR: [{ userId: clientId }, { userId: masseurId }] } });
    await prisma.booking.deleteMany({ where: { id: bookingId } });
    await prisma.user.deleteMany({ where: { id: { in: [clientId, masseurId] } } });
    await prisma.$disconnect();
  });

  it("blocks unresolved delivery to the other participant but not a linked pending message", async () => {
    const row = await prisma.notificationOutbox.create({ data: {
      userId: masseurId, bookingId, eventType: "booking_created", status: "pending", payloadJson: "{}",
    } });
    expect(await prisma.$transaction(tx => wait(tx, clientId, 0))).toBeNull();
    await prisma.notificationOutbox.update({ where: { id: row.id }, data: { status: "uncertain" } });
    expect(await prisma.$transaction(tx => wait(tx, clientId, 0))).toBe("notification_unresolved");
    await prisma.notificationOutbox.update({ where: { id: row.id }, data: { status: "failed" } });
    expect(await prisma.$transaction(tx => wait(tx, clientId, 0))).toBe("notification_unresolved");
  });

  it("permits safely suppressed new deliveries but keeps uncertain legacy rows blocked", async () => {
    const row = await prisma.notificationOutbox.create({ data: {
      userId: masseurId, bookingId, eventType: "booking_created", status: "dead", attemptCount: 1,
      lastError: "event_unavailable", deliveryKey: `safe-${bookingId}`, payloadJson: "{}",
    } });
    expect(await prisma.$transaction(tx => wait(tx, clientId, 0))).toBeNull();
    await prisma.notificationOutbox.update({ where: { id: row.id }, data: { deliveryKey: null } });
    expect(await prisma.$transaction(tx => wait(tx, clientId, 0))).toBe("notification_unresolved");
  });

  it("blocks unrelated orphan pending messages rather than guessing their origin", async () => {
    await prisma.notificationOutbox.create({ data: {
      userId: masseurId, bookingId: null, eventType: "booking_created", status: "pending", payloadJson: "{}",
    } });
    expect(await prisma.$transaction(tx => wait(tx, clientId, 0))).toBe("notification_unresolved");
  });
});
