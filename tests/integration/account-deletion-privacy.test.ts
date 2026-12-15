import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
describe.skipIf(!url)("account deletion privacy", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let remove: typeof import("@/lib/account-deletion").deleteOwnAccount;
  let clientId = "", masseurId = "";
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ deleteOwnAccount: remove } = await import("@/lib/account-deletion"));
    const suffix = `${Date.now()}`;
    clientId = (await prisma.user.create({ data: completeClientData({ email: `privacy-client-${suffix}@test.local` }) })).id;
    masseurId = (await prisma.user.create({ data: completeMasseurData({ email: `privacy-masseur-${suffix}@test.local` }) })).id;
  });
  afterAll(async () => {
    await prisma.accountUploadAttempt.deleteMany({ where: { userId: clientId } });
    await prisma.complaint.deleteMany({ where: { OR: [{ reporterId: clientId }, { targetId: clientId }] } });
    await prisma.booking.deleteMany({ where: { clientUserId: clientId } });
    await prisma.user.deleteMany({ where: { id: { in: [clientId, masseurId] } } });
    await prisma.$disconnect();
  });
  it("does not delete an account while a file upload has an unconfirmed result", async () => {
    const attempt = await prisma.accountUploadAttempt.create({ data: { userId: clientId, folder: "clients", filename: `${clientId}-0123456789abcdef.jpg`, storage: "local", status: "uncertain" } });
    expect(await remove({ userId: clientId, portal: "client" })).toEqual({ ok: false, error: "upload_unresolved" });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: clientId } })).deletedAt).toBeNull();
    await prisma.accountUploadAttempt.delete({ where: { id: attempt.id } });
  });
  it("clears unprotected session text and retains protected evidence while anonymising contacts", async () => {
    const create = (hold: boolean) => prisma.booking.create({ data: {
      clientUserId: clientId, masseurId, clientName: "private client", clientPhone: "+380501111111",
      clientAddress: "private address", note: "private note", status: "cancelled", cancelledBy: "client",
      cancelReason: "other", cancelReasonText: "private reason", hasRetentionHold: hold,
    } });
    const unheld = await create(false);
    const held = await create(true);
    const delivery = await prisma.notificationOutbox.create({ data: {
      userId: masseurId, bookingId: unheld.id, eventType: "booking_created", status: "pending",
      payloadJson: JSON.stringify({ locale: "en", slotStartIso: "2025-01-01T10:00:00.000Z", otherPartyName: "private client", clientAddress: "private address", cancelReasonText: "private reason" }),
      lastError: "private client",
    } });
    const inbox = await prisma.inAppNotification.create({ data: {
      userId: masseurId, bookingId: unheld.id, eventType: "booking_created",
      title: "private client", body: "private address", href: "/masseur/dashboard",
    } });
    expect(await remove({ userId: clientId, portal: "client" })).toEqual({ ok: true, fileCleanupPending: false });
    const clean = await prisma.booking.findUniqueOrThrow({ where: { id: unheld.id } });
    const protectedRow = await prisma.booking.findUniqueOrThrow({ where: { id: held.id } });
    expect([clean.note, clean.cancelReasonText, clean.clientAddress]).toEqual([null, null, null]);
    expect(clean.clientName).not.toBe("private client");
    expect(protectedRow.clientAddress).toBeNull();
    expect(protectedRow.note).toBe("private note");
    expect(protectedRow.cancelReasonText).toBe("private reason");
    const safeDelivery = await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: delivery.id } });
    const safeInbox = await prisma.inAppNotification.findUniqueOrThrow({ where: { id: inbox.id } });
    expect(safeDelivery.status).toBe("pending");
    expect(JSON.stringify([safeDelivery, safeInbox])).not.toMatch(/private client|private address|private reason/);
  });
});
