import { describe, expect, it, vi } from "vitest";
import { safeNotificationPayload } from "@/lib/notifications/privacy-payload";
import type { NotificationPayload } from "@/lib/notifications/types";

const payload: NotificationPayload = {
  locale: "en", slotStartIso: "2031-01-01T10:00:00.000Z", timeZone: "Europe/Kyiv", timeZoneLabel: "Kyiv",
  massageType: "classic", clientAddress: "private address", hasClientNote: true,
  otherPartyName: "Private Name", cancelReasonKey: "other", cancelReasonText: "private reason", appPath: "/client/dashboard",
};

function db(booking: unknown, recipient: unknown) {
  return {
    booking: { findUnique: vi.fn().mockResolvedValue(booking) },
    user: { findUnique: vi.fn().mockResolvedValue(recipient) },
  } as unknown as Parameters<typeof safeNotificationPayload>[0];
}

describe("notification payload after account deletion", () => {
  it("removes the deleted client's address, name, note marker and authored reason", async () => {
    const result = await safeNotificationPayload(db({
      clientUserId: "client", masseurId: "masseur", cancelledBy: "client",
      client: { deletedAt: new Date() }, masseur: { deletedAt: null },
    }, { deletedAt: null }), { bookingId: "booking", recipientUserId: "masseur", payload });
    expect(result).toMatchObject({ clientAddress: null, hasClientNote: false, cancelReasonText: null });
    expect(result?.otherPartyName).not.toBe(payload.otherPartyName);
    expect(result?.slotStartIso).toBe(payload.slotStartIso);
  });

  it("removes the deleted masseur's name and authored reason", async () => {
    const result = await safeNotificationPayload(db({
      clientUserId: "client", masseurId: "masseur", cancelledBy: "masseur",
      client: { deletedAt: null }, masseur: { deletedAt: new Date() },
    }, { deletedAt: null }), { bookingId: "booking", recipientUserId: "client", payload });
    expect(result?.cancelReasonText).toBeNull();
    expect(result?.otherPartyName).not.toBe(payload.otherPartyName);
  });

  it("refuses a deleted recipient or anyone outside the booking", async () => {
    const booking = { clientUserId: "client", masseurId: "masseur", cancelledBy: null, client: { deletedAt: null }, masseur: { deletedAt: null } };
    expect(await safeNotificationPayload(db(booking, { deletedAt: new Date() }), { bookingId: "booking", recipientUserId: "client", payload })).toBeNull();
    expect(await safeNotificationPayload(db(booking, { deletedAt: null }), { bookingId: "booking", recipientUserId: "other", payload })).toBeNull();
  });
});
