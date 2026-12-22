import { isInTimeOff } from "@/lib/time-off-period";
import "server-only";
import { randomUUID } from "node:crypto";

import {
  isBookingConflictError,
  isClientBookingConflictError,
  lockClientBookings,
  lockMasseurBookings,
} from "@/lib/booking-conflict";
import { MAX_ACTIVE_FUTURE_BOOKINGS_PER_CLIENT } from "@/lib/booking-constants";
import { resolveBookingPlaceFields } from "@/lib/booking-place";
import { resolveBookingSettings } from "@/lib/booking-settings";
import { homeVisitCreateRequirementsOk } from "@/lib/home-visit-rules";
import { isMasseurListed } from "@/lib/masseur-catalog";
import {
  alignToHour,
  isOutsideClientLeadTime,
  isWithinClientBookingWindow,
  resolveTimeZone,
} from "@/lib/masseur-time";
import { isMassageTypeValue, parseMassageTypes } from "@/lib/massage-types";
import { queueBookingCreated } from "@/lib/notifications/outbox";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
import { prisma } from "@/lib/prisma";
import type { BookingCreateInput } from "@/lib/validation/booking";

export type CreatedBookingRef = {
  id: string;
  slotStart: string | null;
};

export type CreateClientBookingResult =
  | { ok: true; bookings: CreatedBookingRef[]; groupId: string; timeZone: string; cancelCutoffHours: number }
  | { ok: false; error: string };

const THROWN_BOOKING_ERRORS = new Set([
  "forbidden",
  "masseur_not_found",
  "slot_unavailable",
  "slot_taken",
  "CLIENT_SLOT_OVERLAP",
  "CLIENT_BOOKING_LIMIT",
]);

export function parseAlignedSlots(rawStarts: string[], timeZone: string) {
  const unique = new Map<string, Date>();
  for (const raw of rawStarts) {
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      return { error: "invalid_slot" as const };
    }
    const start = alignToHour(parsed, timeZone);
    unique.set(start.toISOString(), start);
  }

  const starts = [...unique.values()].sort(
    (a, b) => a.getTime() - b.getTime(),
  );
  if (starts.length === 0) {
    return { error: "missing_fields" as const };
  }

  return { starts };
}

function fail(error: string): CreateClientBookingResult {
  return { ok: false, error };
}

/**
 * Client booking create: listing gate, lead time, home visit, and slot overlap.
 * The route keeps the session, the schema, and the HTTP status (#340).
 */
export async function createClientBookings(args: {
  clientUserId: string;
  input: BookingCreateInput;
}): Promise<CreateClientBookingResult> {
  const { clientUserId, input } = args;
  const {
    masseurId,
    note,
    massageType: massageTypeRaw,
    slotStarts: rawStarts,
    servicePlace: servicePlaceRaw,
    clientAddress: clientAddressRaw,
  } = input;

  const account = await prisma.user.findUnique({
    where: { id: clientUserId },
    select: {
      name: true,
      phone: true,
      portal: true,
      email: true,
      cityPlaceId: true,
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

  const clientName = account.name?.trim() || "";
  const clientPhone = account.phone?.trim() || "";
  const hasRealEmail =
    Boolean(account.email?.trim()) &&
    !account.email.toLowerCase().endsWith("@client.local");
  if (
    !clientName ||
    !clientPhone ||
    !account.cityPlaceId?.trim() ||
    !hasRealEmail
  ) {
    return fail("CLIENT_PROFILE_INCOMPLETE");
  }

  const masseur = await prisma.user.findFirst({
    where: {
      id: masseurId,
      portal: "masseur",
      deletedAt: null,
      blockedAt: null,
    },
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
  });

  if (!masseur) {
    return fail("masseur_not_found");
  }

  if (!isMasseurListed(masseur)) {
    return fail("MASSEUR_NOT_READY");
  }

  const place = resolveBookingPlaceFields({
    servicePlace: servicePlaceRaw,
    clientAddress: clientAddressRaw,
    masseurPlacesRaw: masseur.servicePlaces,
  });
  if (!place.ok) {
    return fail(place.error);
  }

  const timeZone = resolveTimeZone(masseur.timezone);
  const { bookingLeadHours: leadHours, cancelCutoffHours } = resolveBookingSettings(masseur);

  const parsedSlots = parseAlignedSlots(rawStarts, timeZone);
  if ("error" in parsedSlots && parsedSlots.error) {
    return fail(parsedSlots.error);
  }

  const now = new Date();
  for (const slotStart of parsedSlots.starts) {
    if (!isWithinClientBookingWindow(slotStart, timeZone, now)) {
      return fail("BOOKING_WINDOW_EXCEEDED");
    }
    if (!isOutsideClientLeadTime(slotStart, leadHours, now)) {
      return fail("BOOKING_LEAD_TIME");
    }
  }

  const offeredTypes = parseMassageTypes(masseur.massageTypes);
  if (!isMassageTypeValue(massageTypeRaw) || !offeredTypes.includes(massageTypeRaw)) {
    return fail("invalid_massage_type");
  }
  const massageType = massageTypeRaw;

  if (place.servicePlace === "home_visit") {
    const homeVisit = homeVisitCreateRequirementsOk({
      massageType,
      slotStarts: parsedSlots.starts,
      minHours: masseur.homeVisitMinHours,
    });
    if (!homeVisit.ok) {
      return fail(homeVisit.error);
    }
  }

  try {
    const groupId = randomUUID();
    const bookings = await prisma.$transaction(async (tx) => {
      await lockNotificationPrivacy(tx);
      await lockClientBookings(tx, clientUserId);
      await lockMasseurBookings(tx, masseurId);

      const clientStillActive = await tx.user.findFirst({
        where: {
          id: clientUserId,
          portal: "client",
          deletedAt: null,
          blockedAt: null,
        },
        select: { id: true },
      });
      if (!clientStillActive) {
        throw new Error("forbidden");
      }

      const masseurStillActive = await tx.user.findFirst({
        where: {
          id: masseurId,
          portal: "masseur",
          deletedAt: null,
          blockedAt: null,
        },
        select: { id: true },
      });
      if (!masseurStillActive) {
        throw new Error("masseur_not_found");
      }

      const activeFutureCount = await tx.booking.count({
        where: {
          clientUserId,
          status: { not: "cancelled" },
          slotStart: { gt: now },
        },
      });
      if (
        activeFutureCount + parsedSlots.starts.length >
        MAX_ACTIVE_FUTURE_BOOKINGS_PER_CLIENT
      ) {
        throw new Error("CLIENT_BOOKING_LIMIT");
      }

      for (const slotStart of parsedSlots.starts) {
        const clientOverlap = await tx.booking.findFirst({
          where: {
            clientUserId,
            status: { not: "cancelled" },
            slotStart,
          },
          select: { id: true },
        });
        if (clientOverlap) {
          throw new Error("CLIENT_SLOT_OVERLAP");
        }
      }

      const created = [];
      const timeOffs = await tx.timeOff.findMany({
        where: { masseurId, end: { gt: new Date() } },
        select: { start: true, end: true },
      });

      for (const slotStart of parsedSlots.starts) {
        if (isInTimeOff(slotStart, timeOffs)) {
          throw new Error("slot_unavailable");
        }

        const available = await tx.availabilitySlot.findUnique({
          where: {
            masseurId_start: {
              masseurId,
              start: slotStart,
            },
          },
          select: { id: true },
        });

        if (!available) {
          throw new Error("slot_unavailable");
        }

        const existingBooking = await tx.booking.findFirst({
          where: {
            masseurId,
            slotStart,
            status: { not: "cancelled" },
          },
          select: { id: true },
        });

        if (existingBooking) {
          throw new Error("slot_taken");
        }

        const booking = await tx.booking.create({
          data: {
            masseurId,
            clientUserId,
            bookingGroupId: groupId,
            bookingGroupSize: parsedSlots.starts.length,
            clientName,
            clientPhone,
            servicePlace: place.servicePlace,
            clientAddress: place.clientAddress,
            slotStart,
            massageType,
            note: note || null,
            status: "confirmed",
          },
          select: { id: true, slotStart: true },
        });

        await queueBookingCreated(tx, booking.id, Boolean(note?.trim()));
        created.push({
          id: booking.id,
          slotStart: booking.slotStart?.toISOString() ?? null,
        });
      }

      return created;
    }, { timeout: 15_000 });

    return { ok: true, bookings, groupId, timeZone, cancelCutoffHours };
  } catch (error) {
    if (isClientBookingConflictError(error)) {
      return fail("CLIENT_SLOT_OVERLAP");
    }
    if (isBookingConflictError(error)) {
      return fail("slot_taken");
    }
    if (error instanceof Error && THROWN_BOOKING_ERRORS.has(error.message)) {
      return fail(error.message);
    }
    throw error;
  }
}
