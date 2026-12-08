import { NextResponse } from "next/server";
import {
  isMassageTypeValue,
  parseMassageTypes,
} from "@/lib/massage-types";
import {
  isBookingConflictError,
  lockMasseurBookings,
} from "@/lib/booking-conflict";
import { resolveBookingPlaceFields } from "@/lib/booking-place";
import { SLOT_MS } from "@/lib/booking-constants";
import { homeVisitCreateRequirementsOk } from "@/lib/home-visit-rules";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import {
  alignToHour,
  isWithinWorkingHours,
  resolveTimeZone,
} from "@/lib/masseur-time";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limit";
import {
  masseurBookingCreateSchema,
  parseWithSchema,
} from "@/lib/validation";

function isSlotExpired(start: Date) {
  // Block once the slot hour has started (8:01 for an 8:00–9:00 slot).
  return start.getTime() <= Date.now();
}

export async function POST(request: Request) {
  try {
    const gate = await requireMasseurSession();
    if (!gate.ok) return gate.response;

    const limited = await enforceIpAccountRateLimit({
      request,
      userId: gate.userId,
      ipScope: "masseur-booking-create:ip",
      accountScope: "masseur-booking-create:account",
      ip: RATE_LIMITS.masseurBookingCreate,
      account: RATE_LIMITS.masseurBookingCreate,
      locale: resolveRequestLocale(request),
    });
    if (limited) return limited;

    const body = await request.json();
    const parsed = parseWithSchema(masseurBookingCreateSchema, body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const {
      clientName,
      clientPhone,
      note,
      massageType: massageTypeRaw,
      servicePlace: servicePlaceRaw,
      clientAddress: clientAddressRaw,
      slotStarts: slotStartsRaw,
    } = parsed.data;

    const masseur = await prisma.user.findFirst({
      where: {
        id: gate.userId,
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
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    const place = resolveBookingPlaceFields({
      servicePlace: servicePlaceRaw,
      clientAddress: clientAddressRaw,
      masseurPlacesRaw: masseur.servicePlaces,
    });
    if (!place.ok) {
      return NextResponse.json({ error: place.error }, { status: 400 });
    }

    const timeZone = resolveTimeZone(masseur.timezone);
    const slotStarts: Date[] = [];
    for (const raw of slotStartsRaw) {
      const slotStartRaw = new Date(raw);
      if (Number.isNaN(slotStartRaw.getTime())) {
        return NextResponse.json({ error: "invalid_slot" }, { status: 400 });
      }
      const slotStart = alignToHour(slotStartRaw, timeZone);
      if (!isWithinWorkingHours(slotStart, timeZone)) {
        return NextResponse.json({ error: "out_of_hours" }, { status: 400 });
      }
      if (isSlotExpired(slotStart)) {
        return NextResponse.json({ error: "slot_unavailable" }, { status: 409 });
      }
      slotStarts.push(slotStart);
    }

    const offeredTypes = parseMassageTypes(masseur.massageTypes);
    let massageType: string | null = null;
    if (offeredTypes.length > 0) {
      if (
        !isMassageTypeValue(massageTypeRaw) ||
        !offeredTypes.includes(massageTypeRaw)
      ) {
        return NextResponse.json(
          { error: "invalid_massage_type" },
          { status: 400 },
        );
      }
      massageType = massageTypeRaw;
    }

    if (place.servicePlace === "home_visit") {
      const homeVisit = homeVisitCreateRequirementsOk({
        massageType,
        slotStarts,
        minHours: masseur.homeVisitMinHours,
      });
      if (!homeVisit.ok) {
        return NextResponse.json({ error: homeVisit.error }, { status: 400 });
      }
    }

    const bookings = await prisma.$transaction(async (tx) => {
      await lockMasseurBookings(tx, gate.userId);

      // Refuse walk-ins if this account is deleted or blocked (#83).
      const self = await tx.user.findFirst({
        where: {
          id: gate.userId,
          portal: "masseur",
          deletedAt: null,
          blockedAt: null,
        },
        select: { id: true },
      });
      if (!self) {
        throw new Error("forbidden");
      }

      const created: { id: string; slotStart: Date | null }[] = [];

      for (const slotStart of slotStarts) {
        const existingBooking = await tx.booking.findFirst({
          where: {
            masseurId: gate.userId,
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
              masseurId: gate.userId,
              start: slotStart,
            },
          },
          create: {
            masseurId: gate.userId,
            start: slotStart,
            end: slotEnd,
          },
          update: {
            end: slotEnd,
          },
        });

        created.push(
          await tx.booking.create({
            data: {
              masseurId: gate.userId,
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
          }),
        );
      }

      return created;
    });

    const mapped = bookings.map((booking) => ({
      id: booking.id,
      slotStart: booking.slotStart?.toISOString() ?? null,
    }));

    return NextResponse.json(
      {
        booking: mapped[0],
        bookings: mapped,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Error && error.message === "forbidden") {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
    if (error instanceof Error && error.message === "slot_taken") {
      return NextResponse.json({ error: "slot_taken" }, { status: 409 });
    }
    if (isBookingConflictError(error)) {
      return NextResponse.json({ error: "slot_taken" }, { status: 409 });
    }
    logRouteError("masseur/bookings", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
