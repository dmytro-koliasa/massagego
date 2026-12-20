import { isInTimeOff } from "@/lib/time-off-period";
import "server-only";

import {
  isBookingConflictError,
  lockMasseurBookings,
} from "@/lib/booking-conflict";
import { SLOT_MS } from "@/lib/booking-constants";
import { resolveBookingPlaceFields } from "@/lib/booking-place";
import { homeVisitCreateRequirementsOk } from "@/lib/home-visit-rules";
import {
  alignToHour,
  isWithinWorkingHours,
  resolveTimeZone,
} from "@/lib/masseur-time";
import { isMassageTypeValue, parseMassageTypes } from "@/lib/massage-types";
import { prisma } from "@/lib/prisma";
import type { MasseurBookingCreateInput } from "@/lib/validation/booking";
import type { CreatedBookingRef } from "@/lib/create-client-booking";

export type CreateMasseurBookingResult =
  | { ok: true; bookings: CreatedBookingRef[] }
  | { ok: false; error: string };

function isSlotExpired(start: Date) {
  return start.getTime() <= Date.now();
}

function fail(error: string): CreateMasseurBookingResult {
  return { ok: false, error };
}

/**
 * Masseur walk-in create: working hours, home visit, and slot overlap.
 * The route keeps the session, the schema, and the HTTP status (#340).
 */
export async function createMasseurBookings(args: {
  masseurId: string;
  input: MasseurBookingCreateInput;
}): Promise<CreateMasseurBookingResult> {
  const { masseurId, input } = args;
  const {
    clientName,
    clientPhone,
    note,
    massageType: massageTypeRaw,
    servicePlace: servicePlaceRaw,
    clientAddress: clientAddressRaw,
    slotStarts: slotStartsRaw,
  } = input;

  const masseur = await prisma.user.findFirst({
    where: {
      id: masseurId,
      portal: "masseur",
      deletedAt: null,
      blockedAt: null,
    },
    select: {
      id: true,
      massageTypes: true,
      timezone: true,
      servicePlaces: true,
      homeVisitMinHours: true,
    },
  });
  if (!masseur) {
    return fail("forbidden");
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
  const slotStarts: Date[] = [];
  for (const raw of slotStartsRaw) {
    const slotStartRaw = new Date(raw);
    if (Number.isNaN(slotStartRaw.getTime())) {
      return fail("invalid_slot");
    }
    const slotStart = alignToHour(slotStartRaw, timeZone);
    if (!isWithinWorkingHours(slotStart, timeZone)) {
      return fail("out_of_hours");
    }
    if (isSlotExpired(slotStart)) {
      return fail("slot_unavailable");
    }
    slotStarts.push(slotStart);
  }

  const offeredTypes = parseMassageTypes(masseur.massageTypes);
  if (!offeredTypes.length) return fail("massage_type_required");
  if (!isMassageTypeValue(massageTypeRaw) || !offeredTypes.includes(massageTypeRaw)) {
    return fail("invalid_massage_type");
  }
  const massageType = massageTypeRaw;

  if (place.servicePlace === "home_visit") {
    const homeVisit = homeVisitCreateRequirementsOk({
      massageType,
      slotStarts,
      minHours: masseur.homeVisitMinHours,
    });
    if (!homeVisit.ok) {
      return fail(homeVisit.error);
    }
  }

  try {
    const bookings = await prisma.$transaction(async (tx) => {
      await lockMasseurBookings(tx, masseurId);

      const self = await tx.user.findFirst({
        where: {
          id: masseurId,
          portal: "masseur",
          deletedAt: null,
          blockedAt: null,
        },
        select: { id: true },
      });
      if (!self) {
        throw new Error("forbidden");
      }

      const created: CreatedBookingRef[] = [];
      const timeOffs = await tx.timeOff.findMany({
        where: { masseurId, end: { gt: new Date() } },
        select: { start: true, end: true },
      });

      for (const slotStart of slotStarts) {
        if (isInTimeOff(slotStart, timeOffs)) {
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

        const slotEnd = new Date(slotStart.getTime() + SLOT_MS);
        await tx.availabilitySlot.upsert({
          where: {
            masseurId_start: {
              masseurId,
              start: slotStart,
            },
          },
          create: {
            masseurId,
            start: slotStart,
            end: slotEnd,
          },
          update: {
            end: slotEnd,
          },
        });

        const booking = await tx.booking.create({
          data: {
            masseurId,
            clientUserId: null,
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
        created.push({
          id: booking.id,
          slotStart: booking.slotStart?.toISOString() ?? null,
        });
      }

      return created;
    });

    return { ok: true, bookings };
  } catch (error) {
    if (error instanceof Error && error.message === "forbidden") {
      return fail("forbidden");
    }
    if (error instanceof Error && error.message === "slot_taken") {
      return fail("slot_taken");
    }
    if (isBookingConflictError(error)) {
      return fail("slot_taken");
    }
    throw error;
  }
}
