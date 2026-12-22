import "server-only";
import { SLOT_MS } from "@/lib/booking-constants";
import { resolveBookingSettings } from "@/lib/booking-settings";
import { isWithinClientCancelWindow } from "@/lib/client-booking-rules";
import { parseCommunicationLanguages } from "@/lib/communication-languages";
import { getClientBookableMasseur } from "@/lib/client-bookable-masseur";
import { prisma } from "@/lib/prisma";
import { parseSocialLinks } from "@/lib/social-links";
import { resolveTimeZone } from "@/lib/masseur-time";
import type { SessionDetails } from "@/lib/session-details";
import { getRescheduleContext } from "@/lib/reschedule-context.server";
import { hourRuns } from "@/lib/ics";

/** Return the same null for an unknown or unauthorised session. */
export async function getSessionDetails(id: string, viewer: { userId: string; portal: "client" | "masseur" }, now = new Date()): Promise<SessionDetails | null> {
  const row = await prisma.booking.findFirst({
    where: { id, ...(viewer.portal === "client" ? { clientUserId: viewer.userId } : { masseurId: viewer.userId }) },
    select: {
      id: true, bookingGroupId: true, slotStart: true, clientName: true, clientPhone: true, clientUserId: true,
      servicePlace: true, clientAddress: true, massageType: true, note: true, status: true,
      cancelledAt: true, cancelledBy: true, cancelReason: true, cancelReasonText: true,
      client: { select: { name: true, phone: true, phoneConfirmedAt: true, socialLinks: true, communicationLanguages: true, deletedAt: true, blockedAt: true } },
      masseur: { select: { id: true, name: true, phone: true, socialLinks: true, communicationLanguages: true, timezone: true, cancelCutoffHours: true, bookingLeadHours: true, deletedAt: true, blockedAt: true } },
    },
  });
  if (!row?.slotStart) return null;
  const end = new Date(row.slotStart.getTime() + SLOT_MS);
  const status = row.status === "cancelled" ? "cancelled" : now < row.slotStart ? "upcoming" : now < end ? "ongoing" : "completed";
  const contactAllowed = row.status === "confirmed" && now < end;
  const other = viewer.portal === "client" ? row.masseur : row.client;
  const otherActive = other ? !other.deletedAt && !other.blockedAt : viewer.portal === "masseur" && !row.clientUserId;
  const clientDeleted = Boolean(row.client?.deletedAt);
  const masseurDeleted = Boolean(row.masseur.deletedAt);
  const cutoff = resolveBookingSettings(row.masseur).cancelCutoffHours;
  const profile = viewer.portal === "client" && !masseurDeleted && !row.masseur.blockedAt ? await getClientBookableMasseur(row.masseur.id) : null;
  const canCancel = row.status === "confirmed" && (viewer.portal === "client" ? isWithinClientCancelWindow(row.slotStart, cutoff, now) : now < row.slotStart);
  const canReschedule = viewer.portal === "client" && canCancel && Boolean(await getRescheduleContext(row.id, viewer.userId, now));
  let calendarRuns: { start: string; end: string }[] = [];
  if (row.status === "confirmed" && row.slotStart > now) {
    const hours = await prisma.booking.findMany({
      where: {
        status: "confirmed", masseurId: row.masseur.id, slotStart: { gt: now },
        ...(row.bookingGroupId ? { bookingGroupId: row.bookingGroupId, clientUserId: row.clientUserId } : { id: row.id }),
      },
      select: { slotStart: true },
    });
    calendarRuns = hourRuns(hours.flatMap((item) => (item.slotStart ? [item.slotStart] : []))).map((run) => ({ start: run.start.toISOString(), end: run.end.toISOString() }));
  }
  const reasonAuthorDeleted = (row.cancelledBy === "client" && clientDeleted) || (row.cancelledBy === "masseur" && masseurDeleted);
  return {
    id: row.id, start: row.slotStart.toISOString(), end: end.toISOString(), serverNow: now.toISOString(), timeZone: resolveTimeZone(row.masseur.timezone), status,
    clientName: clientDeleted ? null : row.client?.name?.trim() || row.clientName || null,
    masseurName: masseurDeleted ? null : row.masseur.name,
    clientDeleted, masseurDeleted, clientId: viewer.portal === "masseur" && row.client && !row.client.deletedAt && !row.client.blockedAt ? row.clientUserId : null,
    clientLanguages: clientDeleted ? [] : parseCommunicationLanguages(row.client?.communicationLanguages),
    masseurLanguages: masseurDeleted ? [] : parseCommunicationLanguages(row.masseur.communicationLanguages),
    massageType: row.massageType, servicePlace: row.servicePlace,
    clientAddress: viewer.portal === "client" || (contactAllowed && otherActive) ? row.clientAddress : null,
    note: clientDeleted || masseurDeleted ? null : row.note,
    contact: contactAllowed && otherActive ? {
      phone: viewer.portal === "client" ? row.masseur.phone : row.client ? row.client.phone : row.clientPhone,
      phoneConfirmed: viewer.portal === "masseur" && Boolean(row.client?.phoneConfirmedAt),
      socialLinks: parseSocialLinks(other?.socialLinks),
    } : null,
    cancelDeadline: row.status === "confirmed" ? new Date(row.slotStart.getTime() - cutoff * 3600000).toISOString() : null,
    cancelledAt: row.cancelledAt?.toISOString() ?? null, cancelledBy: row.cancelledBy,
    cancelReason: row.cancelReason, cancelReasonText: reasonAuthorDeleted ? null : row.cancelReasonText,
    profileHref: profile ? `/client/masseur/${encodeURIComponent(profile.slug)}` : null,
    canCancel, canReschedule, calendarRuns,
    canComplain: Boolean(row.clientUserId && other && !other.deletedAt && !other.blockedAt),
  };
}
