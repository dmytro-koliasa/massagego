import { NextResponse } from "next/server";
import {
  isBookingConflictError,
  isClientBookingConflictError,
  lockClientBookings,
  lockMasseurBookings,
} from "@/lib/booking-conflict";
import {
  MAX_ACTIVE_FUTURE_BOOKINGS_PER_CLIENT,
  SLOT_MS,
} from "@/lib/booking-constants";
import { resolveBookingLeadHours } from "@/lib/booking-settings";
import { requireClientSession } from "@/lib/client-session.server";
import {
  CLIENT_BOOKINGS_LIST_MAX_SPAN_MS,
  parseRequiredDateRange,
} from "@/lib/date-range";
import { logRouteError } from "@/lib/http/route-error";
import {
  rateLimitJsonResponse,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { isMasseurListed } from "@/lib/masseur-catalog";
import {
  alignToHour,
  isOutsideClientLeadTime,
  isWithinClientBookingWindow,
  resolveTimeZone,
} from "@/lib/masseur-time";
import {
  isMassageTypeValue,
  parseMassageTypes,
} from "@/lib/massage-types";
import { resolveBookingPlaceFields } from "@/lib/booking-place";
import { homeVisitCreateRequirementsOk } from "@/lib/home-visit-rules";
import { notifyBookingCreated } from "@/lib/notifications/outbox";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, RATE_LIMITS, rateLimitKey } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { bookingCreateSchema, parseWithSchema } from "@/lib/validation";

function parseAlignedSlots(rawStarts: string[], timeZone: string) {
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

export async function GET(request: Request) {
  try {
    const client = await requireClientSession();
    if (!client.ok) return client.response;

    const { searchParams } = new URL(request.url);
    const range = parseRequiredDateRange(
      searchParams.get("from"),
      searchParams.get("to"),
      CLIENT_BOOKINGS_LIST_MAX_SPAN_MS,
    );
    if (!range.ok) {
      return NextResponse.json({ error: range.error }, { status: 400 });
    }

    const bookings = await prisma.booking.findMany({
      where: {
        clientUserId: client.userId,
        status: { not: "cancelled" },
        slotStart: {
          not: null,
          gte: range.from,
          lt: range.to,
        },
      },
      orderBy: { slotStart: "asc" },
      select: {
        id: true,
        slotStart: true,
        massageType: true,
        status: true,
        servicePlace: true,
        clientAddress: true,
        masseur: {
          select: {
            id: true,
            name: true,
            nameEn: true,
            nameUk: true,
            timezone: true,
            phone: true,
            cancelCutoffHours: true,
          },
        },
      },
    });

    return NextResponse.json({
      bookings: bookings.map((booking) => ({
        id: booking.id,
        start: booking.slotStart!.toISOString(),
        end: new Date(booking.slotStart!.getTime() + SLOT_MS).toISOString(),
        massageType: booking.massageType,
        status: booking.status,
        servicePlace: booking.servicePlace,
        clientAddress: booking.clientAddress,
        masseur: {
          id: booking.masseur.id,
          name: booking.masseur.name,
          nameEn: booking.masseur.nameEn,
          nameUk: booking.masseur.nameUk,
          timezone: resolveTimeZone(booking.masseur.timezone),
          phone: booking.masseur.phone,
          cancelCutoffHours: booking.masseur.cancelCutoffHours,
        },
      })),
    });
  } catch (error) {
    logRouteError("bookings", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const client = await requireClientSession();
    if (!client.ok) return client.response;

    const locale = resolveRequestLocale(request);
    const ipLimit = await checkRateLimit(
      rateLimitKey("booking-create:ip", getClientIp(request)),
      RATE_LIMITS.bookingCreate.limit,
      RATE_LIMITS.bookingCreate.windowMs,
    );
    if (!ipLimit.ok) {
      return rateLimitJsonResponse(ipLimit.retryAfterSec, locale);
    }

    const accountLimit = await checkRateLimit(
      rateLimitKey("booking-create:account", client.userId),
      RATE_LIMITS.bookingCreate.limit,
      RATE_LIMITS.bookingCreate.windowMs,
    );
    if (!accountLimit.ok) {
      return rateLimitJsonResponse(accountLimit.retryAfterSec, locale);
    }

    const body = await request.json();
    const parsed = parseWithSchema(bookingCreateSchema, body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const {
      masseurId,
      note,
      massageType: massageTypeRaw,
      slotStarts: rawStarts,
      servicePlace: servicePlaceRaw,
      clientAddress: clientAddressRaw,
    } = parsed.data;

    const account = await prisma.user.findUnique({
      where: { id: client.userId },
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
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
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
      return NextResponse.json(
        { error: "CLIENT_PROFILE_INCOMPLETE" },
        { status: 400 },
      );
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
        nameEn: true,
        nameUk: true,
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
        _count: { select: { availabilitySlots: true, addresses: true } },
      },
    });

    if (!masseur) {
      return NextResponse.json({ error: "masseur_not_found" }, { status: 404 });
    }

    if (!isMasseurListed(masseur)) {
      return NextResponse.json(
        { error: "MASSEUR_NOT_READY" },
        { status: 409 },
      );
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
    const leadHours = resolveBookingLeadHours(masseur.bookingLeadHours);

    const parsedSlots = parseAlignedSlots(rawStarts, timeZone);
    if ("error" in parsedSlots) {
      return NextResponse.json({ error: parsedSlots.error }, { status: 400 });
    }

    const now = new Date();
    for (const slotStart of parsedSlots.starts) {
      if (!isWithinClientBookingWindow(slotStart, timeZone, now)) {
        return NextResponse.json(
          { error: "BOOKING_WINDOW_EXCEEDED" },
          { status: 409 },
        );
      }
      if (!isOutsideClientLeadTime(slotStart, leadHours, now)) {
        return NextResponse.json(
          { error: "BOOKING_LEAD_TIME" },
          { status: 409 },
        );
      }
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
        slotStarts: parsedSlots.starts,
        minHours: masseur.homeVisitMinHours,
      });
      if (!homeVisit.ok) {
        return NextResponse.json({ error: homeVisit.error }, { status: 400 });
      }
    }

    const bookings = await prisma.$transaction(async (tx) => {
      await lockClientBookings(tx, client.userId);
      await lockMasseurBookings(tx, masseurId);

      // Re-check under advisory locks (#83): refuse if either party was deleted/blocked.
      const clientStillActive = await tx.user.findFirst({
        where: {
          id: client.userId,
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
          clientUserId: client.userId,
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
            clientUserId: client.userId,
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

      for (const slotStart of parsedSlots.starts) {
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
            clientUserId: client.userId,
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

    for (const booking of bookings) {
      try {
        await notifyBookingCreated(booking.id);
      } catch (notifyError) {
        logRouteError("bookings/notify", notifyError);
      }
    }

    return NextResponse.json({ bookings }, { status: 201 });
  } catch (error) {
    if (isClientBookingConflictError(error)) {
      return NextResponse.json(
        { error: "CLIENT_SLOT_OVERLAP" },
        { status: 409 },
      );
    }
    if (isBookingConflictError(error)) {
      return NextResponse.json({ error: "slot_taken" }, { status: 409 });
    }
    if (error instanceof Error) {
      if (error.message === "forbidden") {
        return NextResponse.json({ error: "forbidden" }, { status: 403 });
      }
      if (error.message === "masseur_not_found") {
        return NextResponse.json({ error: "masseur_not_found" }, { status: 404 });
      }
      if (error.message === "slot_unavailable") {
        return NextResponse.json({ error: "slot_unavailable" }, { status: 409 });
      }
      if (error.message === "slot_taken") {
        return NextResponse.json({ error: "slot_taken" }, { status: 409 });
      }
      if (error.message === "CLIENT_SLOT_OVERLAP") {
        return NextResponse.json(
          { error: "CLIENT_SLOT_OVERLAP" },
          { status: 409 },
        );
      }
      if (error.message === "CLIENT_BOOKING_LIMIT") {
        return NextResponse.json(
          { error: "CLIENT_BOOKING_LIMIT" },
          { status: 409 },
        );
      }
    }
    logRouteError("bookings", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
