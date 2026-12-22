import "server-only";

import {
  isBookingConflictError,
  isClientBookingConflictError,
  lockClientBookings,
  lockMasseurBookings,
} from "@/lib/booking-conflict";
import { MAX_ACTIVE_FUTURE_BOOKINGS_PER_CLIENT } from "@/lib/booking-constants";
import { resolveBookingPlaceFields } from "@/lib/booking-place";
import { resolveBookingSettings } from "@/lib/booking-settings";
import { isWithinClientCancelWindow } from "@/lib/client-booking-rules";
import {
  parseAlignedSlots,
  type CreatedBookingRef,
} from "@/lib/create-client-booking";
import { homeVisitCreateRequirementsOk } from "@/lib/home-visit-rules";
import { isMasseurListed } from "@/lib/masseur-catalog";
import {
  isOutsideClientLeadTime,
  isWithinClientBookingWindow,
  resolveTimeZone,
} from "@/lib/masseur-time";
import { isMassageTypeValue, parseMassageTypes } from "@/lib/massage-types";
import { queueBookingRescheduled } from "@/lib/notifications/outbox";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
import { prisma } from "@/lib/prisma";
import { isInTimeOff } from "@/lib/time-off-period";

export type RescheduleResult =
  | {
      ok: true;
      bookings: CreatedBookingRef[];
      groupId: string;
      timeZone: string;
      cancelCutoffHours: number;
      /** True when this request was already applied and nothing new was written. */
      repeated: boolean;
    }
  | { ok: false; error: string; masseurPhone?: string | null };

const THROWN_ERRORS = new Set([
  "forbidden",
  "masseur_not_found",
  "slot_unavailable",
  "slot_taken",
  "CLIENT_SLOT_OVERLAP",
  "CLIENT_BOOKING_LIMIT",
  "booking_not_active",
]);

function fail(error: string, masseurPhone?: string | null): RescheduleResult {
  return masseurPhone === undefined
    ? { ok: false, error }
    : { ok: false, error, masseurPhone };
}

/**
 * Move a client's whole booking group to new hours in one transaction (#387).
 * The old hours are cancelled only together with the creation of the new ones;
 * any refusal rolls both back and the old booking stays confirmed.
 */
export async function rescheduleClientBooking(args: {
  clientUserId: string;
  bookingId: string;
  requestId: string;
  slotStarts: string[];
}): Promise<RescheduleResult> {
  const { clientUserId, bookingId, requestId } = args;

  const account = await prisma.user.findUnique({
    where: { id: clientUserId },
    select: {
      name: true,
      phone: true,
      portal: true,
      blockedAt: true,
      deletedAt: true,
    },
  });
  if (
    !account ||
    account.portal !== "client" ||
    account.deletedAt ||
    account.blockedAt
  ) {
    return fail("forbidden");
  }
  if (!account.name?.trim() || !account.phone?.trim()) {
    return fail("CLIENT_PROFILE_INCOMPLETE");
  }

  const toRef = (row: { id: string; slotStart: Date | null }): CreatedBookingRef => ({
    id: row.id,
    slotStart: row.slotStart?.toISOString() ?? null,
  });

  // A repeat of a request that already went through (lost response, double click).
  const earlier = await prisma.booking.findMany({
    where: { bookingGroupId: requestId },
    orderBy: { slotStart: "asc" },
    select: {
      id: true,
      slotStart: true,
      status: true,
      clientUserId: true,
      masseur: { select: { timezone: true, cancelCutoffHours: true } },
    },
  });
  if (earlier.length > 0) {
    if (earlier.some((row) => row.clientUserId !== clientUserId)) {
      return fail("invalid_request");
    }
    const active = earlier.filter((row) => row.status === "confirmed");
    if (active.length === 0) return fail("REQUEST_SUPERSEDED");
    const { cancelCutoffHours } = resolveBookingSettings(active[0]!.masseur);
    return {
      ok: true,
      bookings: active.map(toRef),
      groupId: requestId,
      timeZone: resolveTimeZone(active[0]!.masseur.timezone),
      cancelCutoffHours,
      repeated: true,
    };
  }

  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, clientUserId },
    select: {
      id: true,
      status: true,
      bookingGroupId: true,
      masseurId: true,
      masseur: {
        select: {
          id: true,
          name: true,
          cityPlaceId: true,
          servicePlaces: true,
          homeVisitMinHours: true,
          homeVisitTravelNoteEn: true,
          homeVisitTravelNoteUk: true,
          professionLabels: true,
          phone: true,
          emailVerified: true,
          massageTypes: true,
          timezone: true,
          bookingLeadHours: true,
          cancelCutoffHours: true,
          _count: { select: { availabilitySlots: true, addresses: true } },
        },
      },
    },
  });
  if (!booking) return fail("not_found");
  if (booking.bookingGroupId === requestId) return fail("invalid_request");
  if (booking.status !== "confirmed") return fail("booking_not_active");

  const masseur = booking.masseur;
  const group = await prisma.booking.findMany({
    where: {
      clientUserId,
      masseurId: booking.masseurId,
      status: "confirmed",
      slotStart: { not: null },
      ...(booking.bookingGroupId
        ? { bookingGroupId: booking.bookingGroupId }
        : { id: booking.id }),
    },
    orderBy: { slotStart: "asc" },
    select: {
      id: true,
      slotStart: true,
      clientName: true,
      clientPhone: true,
      servicePlace: true,
      clientAddress: true,
      massageType: true,
      note: true,
    },
  });
  if (group.length === 0) return fail("booking_not_active");

  const { bookingLeadHours: leadHours, cancelCutoffHours } =
    resolveBookingSettings(masseur);
  const now = new Date();
  for (const row of group) {
    if (!isWithinClientCancelWindow(row.slotStart!, cancelCutoffHours, now)) {
      return fail("CANCEL_CUTOFF_PASSED", masseur.phone?.trim() || null);
    }
  }

  if (!isMasseurListed(masseur)) return fail("MASSEUR_NOT_READY");

  const first = group[0]!;
  const place = resolveBookingPlaceFields({
    servicePlace: first.servicePlace,
    clientAddress: first.clientAddress ?? "",
    masseurPlacesRaw: masseur.servicePlaces,
  });
  if (!place.ok) return fail(place.error);

  const massageType = first.massageType;
  if (
    !massageType ||
    !isMassageTypeValue(massageType) ||
    !parseMassageTypes(masseur.massageTypes).includes(massageType)
  ) {
    return fail("invalid_massage_type");
  }

  const timeZone = resolveTimeZone(masseur.timezone);
  const parsedSlots = parseAlignedSlots(args.slotStarts, timeZone);
  if ("error" in parsedSlots && parsedSlots.error) return fail(parsedSlots.error);
  const starts = parsedSlots.starts;

  if (starts.length !== group.length) return fail("slot_count_mismatch");
  const same = starts.every(
    (start, index) => start.getTime() === group[index]!.slotStart!.getTime(),
  );
  if (same) return fail("same_time");

  for (const slotStart of starts) {
    if (!isWithinClientBookingWindow(slotStart, timeZone, now)) {
      return fail("BOOKING_WINDOW_EXCEEDED");
    }
    if (!isOutsideClientLeadTime(slotStart, leadHours, now)) {
      return fail("BOOKING_LEAD_TIME");
    }
  }

  if (place.servicePlace === "home_visit") {
    const homeVisit = homeVisitCreateRequirementsOk({
      massageType,
      slotStarts: starts,
      minHours: masseur.homeVisitMinHours,
    });
    if (!homeVisit.ok) return fail(homeVisit.error);
  }

  try {
    const created = await prisma.$transaction(
      async (tx) => {
        await lockNotificationPrivacy(tx);
        await lockClientBookings(tx, clientUserId);
        await lockMasseurBookings(tx, masseur.id);

        const clientActive = await tx.user.findFirst({
          where: { id: clientUserId, portal: "client", deletedAt: null, blockedAt: null },
          select: { id: true },
        });
        if (!clientActive) throw new Error("forbidden");
        const masseurActive = await tx.user.findFirst({
          where: { id: masseur.id, portal: "masseur", deletedAt: null, blockedAt: null },
          select: { id: true },
        });
        if (!masseurActive) throw new Error("masseur_not_found");

        // Free the old hours first: they must not count against the new choice.
        const claimed = await tx.booking.updateMany({
          where: {
            id: { in: group.map((row) => row.id) },
            clientUserId,
            status: "confirmed",
          },
          data: {
            status: "cancelled",
            cancelledBy: "client",
            cancelledAt: now,
            cancelReason: "wrong_slot",
            cancelReasonText: null,
          },
        });
        if (claimed.count !== group.length) throw new Error("booking_not_active");

        const activeFutureCount = await tx.booking.count({
          where: { clientUserId, status: { not: "cancelled" }, slotStart: { gt: now } },
        });
        if (activeFutureCount + starts.length > MAX_ACTIVE_FUTURE_BOOKINGS_PER_CLIENT) {
          throw new Error("CLIENT_BOOKING_LIMIT");
        }

        for (const slotStart of starts) {
          const overlap = await tx.booking.findFirst({
            where: { clientUserId, status: { not: "cancelled" }, slotStart },
            select: { id: true },
          });
          if (overlap) throw new Error("CLIENT_SLOT_OVERLAP");
        }

        const timeOffs = await tx.timeOff.findMany({
          where: { masseurId: masseur.id, end: { gt: now } },
          select: { start: true, end: true },
        });

        const rows: CreatedBookingRef[] = [];
        for (const slotStart of starts) {
          if (isInTimeOff(slotStart, timeOffs)) throw new Error("slot_unavailable");
          const available = await tx.availabilitySlot.findUnique({
            where: { masseurId_start: { masseurId: masseur.id, start: slotStart } },
            select: { id: true },
          });
          if (!available) throw new Error("slot_unavailable");
          const taken = await tx.booking.findFirst({
            where: { masseurId: masseur.id, slotStart, status: { not: "cancelled" } },
            select: { id: true },
          });
          if (taken) throw new Error("slot_taken");

          const row = await tx.booking.create({
            data: {
              masseurId: masseur.id,
              clientUserId,
              bookingGroupId: requestId,
              bookingGroupSize: starts.length,
              clientName: first.clientName,
              clientPhone: first.clientPhone,
              servicePlace: place.servicePlace,
              clientAddress: place.clientAddress,
              slotStart,
              massageType,
              note: first.note,
              status: "confirmed",
            },
            select: { id: true, slotStart: true },
          });
          rows.push(toRef(row));
        }

        await queueBookingRescheduled(tx, {
          firstBookingId: rows[0]!.id,
          previousStartIso: first.slotStart!.toISOString(),
          hourCount: starts.length,
        });
        return rows;
      },
      { timeout: 15_000 },
    );

    return {
      ok: true,
      bookings: created,
      groupId: requestId,
      timeZone,
      cancelCutoffHours,
      repeated: false,
    };
  } catch (error) {
    if (isClientBookingConflictError(error)) return fail("CLIENT_SLOT_OVERLAP");
    if (isBookingConflictError(error)) return fail("slot_taken");
    if (error instanceof Error && THROWN_ERRORS.has(error.message)) {
      return fail(error.message);
    }
    throw error;
  }
}
