import "server-only";
import type { Prisma } from "@/generated/prisma/client";

import { syntheticBookedSlotEventId } from "@/lib/availability-event-id";
import { lockMasseurBookings } from "@/lib/booking-conflict";
import {
  SLOT_MS,
  WEEKLY_COPY_DEFAULT_WEEKS,
  WEEKLY_COPY_MAX_WEEKS,
} from "@/lib/booking-constants";
import {
  lastCancellationSince,
  pickLastCancellationsBySlotStart,
} from "@/lib/last-cancellation";
import {
  addLocalWeeks,
  alignToHour,
  isCurrentLocalWeekRange,
  isSlotStarted,
  isWithinWorkingHours,
} from "@/lib/masseur-time";
import { listTimeOff } from "@/lib/time-off";
import { isInTimeOff } from "@/lib/time-off-period";
import { prisma } from "@/lib/prisma";
import { parseCommunicationLanguages } from "@/lib/communication-languages";
import { parseSocialLinks } from "@/lib/social-links";

type SlotChangeResult =
  | {
      action: "added" | "removed";
      slot: { id: string; start: string; end: string };
    }
  | { error: "invalid_start" | "out_of_hours" | "slot_in_past" | "slot_booked" | "time_off" };

export class AvailabilityChangeError extends Error {
  constructor(public code: string, public start: string) {
    super(code);
  }
}

export async function listMasseurAvailability(input: {
  masseurId: string;
  timeZone: string;
  from: Date;
  to: Date;
}) {
  const { masseurId, timeZone, from, to } = input;
  const retentionSince = lastCancellationSince();

  const [publishedSlots, bookings, cancelledClientBookings, timeOffs] = await Promise.all([
    prisma.availabilitySlot.findMany({
      where: {
        masseurId,
        start: { gte: from, lt: to },
      },
      orderBy: { start: "asc" },
      select: { id: true, start: true, end: true },
    }),
    prisma.booking.findMany({
      where: {
        masseurId,
        slotStart: { gte: from, lt: to },
        status: { not: "cancelled" },
      },
      select: {
        id: true,
        slotStart: true,
        clientName: true,
        clientPhone: true,
        clientUserId: true,
        massageType: true,
        servicePlace: true,
        clientAddress: true,
        note: true,
        client: {
          select: { phone: true, phoneConfirmedAt: true, socialLinks: true, communicationLanguages: true, deletedAt: true, blockedAt: true },
        },
      },
    }),
    prisma.booking.findMany({
      where: {
        masseurId,
        slotStart: { gte: from, lt: to },
        status: "cancelled",
        cancelledBy: "client",
        cancelledAt: { gte: retentionSince },
        cancelReason: { not: null },
      },
      select: {
        slotStart: true,
        cancelReason: true,
        cancelReasonText: true,
        cancelledAt: true,
        client: { select: { deletedAt: true } },
      },
    }),
    listTimeOff(masseurId, from, to),
  ]);
  const slots = publishedSlots.filter((slot) => !isInTimeOff(slot.start, timeOffs));

  const lastByStart = pickLastCancellationsBySlotStart(
    cancelledClientBookings.map(row => ({
      ...row,
      cancelReasonText: row.client?.deletedAt ? null : row.cancelReasonText,
    })),
  );

  const bookedByStart = new Map(
    bookings
      .filter((booking) => booking.slotStart)
      .map((booking) => [
        booking.slotStart!.toISOString(),
        {
          id: booking.id,
          clientName: booking.clientName,
          clientPhone: booking.slotStart && Date.now() < booking.slotStart.getTime() + SLOT_MS && !booking.client?.deletedAt && !booking.client?.blockedAt ? (booking.client ? booking.client.phone : booking.clientPhone) : null,
          clientUserId: booking.clientUserId,
          massageType: booking.massageType,
          servicePlace: booking.servicePlace,
          clientAddress: booking.slotStart && Date.now() < booking.slotStart.getTime() + SLOT_MS && !booking.client?.deletedAt && !booking.client?.blockedAt ? booking.clientAddress : null,
          note: booking.client?.deletedAt ? null : booking.note?.trim() || null,
          clientPhoneConfirmed: Boolean(booking.slotStart && Date.now() < booking.slotStart.getTime() + SLOT_MS && !booking.client?.deletedAt && !booking.client?.blockedAt && booking.client?.phoneConfirmedAt),
          clientLanguages: parseCommunicationLanguages(booking.client?.communicationLanguages),
          clientSocialLinks: booking.slotStart && Date.now() < booking.slotStart.getTime() + SLOT_MS && !booking.client?.deletedAt && !booking.client?.blockedAt ? parseSocialLinks(booking.client?.socialLinks) : [],
        },
      ]),
  );

  const byStart = new Map(
    slots.map((slot) => {
      const start = slot.start.toISOString();
      const booked = bookedByStart.get(start);
      return [
        start,
        {
          id: slot.id,
          start,
          end: slot.end.toISOString(),
          status: booked ? ("booked" as const) : ("available" as const),
          clientName: booked?.clientName ?? null,
          clientPhone: booked?.clientPhone ?? null,
          clientUserId: booked?.clientUserId ?? null,
          clientPhoneConfirmed: booked?.clientPhoneConfirmed ?? false,
          massageType: booked?.massageType ?? null,
          servicePlace: booked?.servicePlace ?? null,
          clientAddress: booked?.clientAddress ?? null,
          note: booked?.note ?? null,
          clientLanguages: booked?.clientLanguages ?? [],
          clientSocialLinks: booked?.clientSocialLinks ?? [],
          bookingId: booked?.id ?? null,
          lastCancellation: lastByStart.get(start) ?? null,
        },
      ];
    }),
  );

  for (const [startIso, booked] of bookedByStart) {
    if (byStart.has(startIso)) continue;
    const start = new Date(startIso);
    byStart.set(startIso, {
      id: syntheticBookedSlotEventId(startIso),
      start: startIso,
      end: new Date(start.getTime() + SLOT_MS).toISOString(),
      status: "booked",
      clientName: booked.clientName,
      clientPhone: booked.clientPhone,
      clientUserId: booked.clientUserId,
      clientPhoneConfirmed: booked.clientPhoneConfirmed,
      massageType: booked.massageType,
      servicePlace: booked.servicePlace,
      clientAddress: booked.clientAddress,
      note: booked.note,
      clientLanguages: booked.clientLanguages,
      clientSocialLinks: booked.clientSocialLinks,
      bookingId: booked.id,
      lastCancellation: lastByStart.get(startIso) ?? null,
    });
  }

  return {
    timezone: timeZone,
    timeOff: timeOffs.map((row) => ({ start: row.start.toISOString(), end: row.end.toISOString() })),
    slots: [...byStart.values()].sort((a, b) => a.start.localeCompare(b.start)),
  };
}

async function applySlotChange(
  userId: string,
  timeZone: string,
  startRaw: string,
  active: boolean,
  db: Pick<Prisma.TransactionClient, "availabilitySlot" | "booking" | "timeOff"> = prisma,
): Promise<SlotChangeResult> {
  const startDate = new Date(startRaw);
  if (Number.isNaN(startDate.getTime())) {
    return { error: "invalid_start" };
  }

  const start = alignToHour(startDate, timeZone);
  if (!isWithinWorkingHours(start, timeZone)) {
    return { error: "out_of_hours" };
  }
  if (isSlotStarted(start)) {
    return { error: "slot_in_past" };
  }

  const end = new Date(start.getTime() + SLOT_MS);
  if (isInTimeOff(start, await listTimeOff(userId, start, end, db))) {
    return { error: "time_off" };
  }
  const existing = await db.availabilitySlot.findUnique({
    where: {
      masseurId_start: {
        masseurId: userId,
        start,
      },
    },
    select: { id: true },
  });

  if (active) {
    if (existing) {
      return {
        action: "added",
        slot: {
          id: existing.id,
          start: start.toISOString(),
          end: end.toISOString(),
        },
      };
    }
    const slot = await db.availabilitySlot.create({
      data: { masseurId: userId, start, end },
      select: { id: true, start: true, end: true },
    });
    return {
      action: "added",
      slot: {
        id: slot.id,
        start: slot.start.toISOString(),
        end: slot.end.toISOString(),
      },
    };
  }

  const booking = await db.booking.findFirst({
    where: {
      masseurId: userId,
      slotStart: start,
      status: { not: "cancelled" },
    },
    select: { id: true },
  });
  if (booking) {
    return { error: "slot_booked" };
  }

  if (existing) {
    await db.availabilitySlot.delete({ where: { id: existing.id } });
    return {
      action: "removed",
      slot: {
        id: existing.id,
        start: start.toISOString(),
        end: end.toISOString(),
      },
    };
  }

  return {
    action: "removed",
    slot: {
      id: "",
      start: start.toISOString(),
      end: end.toISOString(),
    },
  };
}

export async function applyMasseurSlotChanges(
  userId: string,
  timeZone: string,
  changes: { start: string; active: boolean }[],
): Promise<
  | { ok: true; results: Exclude<SlotChangeResult, { error: string }>[] }
  | { ok: false; error: string; start?: string }
> {
  try {
    return await prisma.$transaction(async tx => {
      await lockMasseurBookings(tx, userId);
      const results = await applyMasseurSlotChangesInTransaction(tx, userId, timeZone, changes);
      return { ok: true as const, results };
    }, { timeout: 20_000 });
  } catch (error) {
    if (error instanceof AvailabilityChangeError) {
      return { ok: false, error: error.code, start: error.start };
    }
    throw error;
  }
}

/** Caller must acquire the masseur booking lock before applying a batch. */
export async function applyMasseurSlotChangesInTransaction(
  tx: Prisma.TransactionClient,
  userId: string,
  timeZone: string,
  changes: { start: string; active: boolean }[],
) {
  const results: Exclude<SlotChangeResult, { error: string }>[] = [];
  for (const change of changes) {
    const result = await applySlotChange(userId, timeZone, change.start, change.active, tx);
    if ("error" in result) throw new AvailabilityChangeError(result.error, change.start);
    results.push(result);
  }
  return results;
}

export async function toggleMasseurAvailabilitySlot(
  userId: string,
  timeZone: string,
  startRaw: string,
): Promise<SlotChangeResult> {
  const requested = new Date(startRaw);
  if (Number.isNaN(requested.getTime())) {
    return { error: "invalid_start" };
  }

  const existingCheck = await prisma.availabilitySlot.findUnique({
    where: {
      masseurId_start: {
        masseurId: userId,
        start: alignToHour(requested, timeZone),
      },
    },
    select: { id: true },
  });

  return applySlotChange(userId, timeZone, startRaw, !existingCheck);
}

type WeekCopyBody = {
  from?: unknown;
  to?: unknown;
  weeksAhead?: unknown;
  template?: unknown;
};

export async function copyMasseurAvailabilityWeek(
  userId: string,
  timeZone: string,
  body: WeekCopyBody,
): Promise<
  | { ok: true; weeksAhead: number; copiedSlots: number }
  | { ok: false; error: string }
> {
  const fromRaw = typeof body.from === "string" ? body.from : "";
  const toRaw = typeof body.to === "string" ? body.to : "";
  const weeksAhead =
    typeof body.weeksAhead === "number" && body.weeksAhead > 0
      ? Math.min(Math.floor(body.weeksAhead), WEEKLY_COPY_MAX_WEEKS)
      : WEEKLY_COPY_DEFAULT_WEEKS;

  const from = new Date(fromRaw);
  const to = new Date(toRaw);

  if (
    !fromRaw ||
    !toRaw ||
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime()) ||
    to <= from
  ) {
    return { ok: false, error: "invalid_range" };
  }

  const now = new Date();
  if (!isCurrentLocalWeekRange(from, to, timeZone, now)) {
    return { ok: false, error: "not_current_week" };
  }

  let template: { start: Date; end: Date }[] = [];

  if (Array.isArray(body.template)) {
    if (body.template.length === 0) {
      return { ok: false, error: "empty_template" };
    }
    const seenTemplate = new Set<string>();
    for (const item of body.template) {
      const startRaw =
        typeof item === "string"
          ? item
          : item &&
              typeof item === "object" &&
              "start" in item &&
              typeof item.start === "string"
            ? item.start
            : "";
      if (!startRaw) {
        return { ok: false, error: "invalid_template" };
      }
      const requested = new Date(startRaw);
      if (Number.isNaN(requested.getTime())) {
        return { ok: false, error: "invalid_template" };
      }
      const start = alignToHour(requested, timeZone);
      const iso = start.toISOString();
      if (seenTemplate.has(iso)) {
        return { ok: false, error: "duplicate_template" };
      }
      seenTemplate.add(iso);
      template.push({
        start,
        end: new Date(start.getTime() + SLOT_MS),
      });
    }
  } else {
    template = await prisma.availabilitySlot.findMany({
      where: {
        masseurId: userId,
        start: { gte: from, lt: to },
      },
      select: { start: true, end: true },
      orderBy: { start: "asc" },
    });
    if (template.length === 0) {
      return { ok: false, error: "empty_template" };
    }
  }

  if (template.some((slot) => !isWithinWorkingHours(slot.start, timeZone))) {
    return { ok: false, error: "out_of_hours" };
  }

  const futureEnd = addLocalWeeks(to, weeksAhead, timeZone);
  const generated: { masseurId: string; start: Date; end: Date }[] = [];
  const generatedIso = new Set<string>();

  for (let week = 1; week <= weeksAhead; week += 1) {
    for (const slot of template) {
      const start = addLocalWeeks(slot.start, week, timeZone);
      if (!isWithinWorkingHours(start, timeZone)) {
        return { ok: false, error: "out_of_hours" };
      }
      if (isSlotStarted(start, now)) {
        return { ok: false, error: "slot_in_past" };
      }
      const iso = start.toISOString();
      if (generatedIso.has(iso)) {
        return { ok: false, error: "duplicate_template" };
      }
      generatedIso.add(iso);
      generated.push({
        masseurId: userId,
        start,
        end: new Date(start.getTime() + SLOT_MS),
      });
    }
  }

  await prisma.$transaction(async (tx) => {
    await lockMasseurBookings(tx, userId);

    const futureBookings = await tx.booking.findMany({
      where: {
        masseurId: userId,
        slotStart: { gte: to, lt: futureEnd },
        status: { not: "cancelled" },
      },
      select: { slotStart: true },
    });
    const protectedStarts = futureBookings
      .map((booking) => booking.slotStart)
      .filter((value): value is Date => Boolean(value));
    const protectedIso = new Set(
      protectedStarts.map((start) => start.toISOString()),
    );

    // Time off (#383): published hours under it stay as they are, and a gap it
    // causes this week is not copied forward.
    const timeOffs = await listTimeOff(userId, from, futureEnd, tx);
    const published = await tx.availabilitySlot.findMany({
      where: { masseurId: userId, start: { gte: from, lt: futureEnd } },
      select: { start: true },
    });
    const hidden = published.filter((slot) => isInTimeOff(slot.start, timeOffs));
    protectedStarts.push(...hidden.filter((slot) => slot.start >= to).map((slot) => slot.start));
    for (const slot of hidden.filter((slot) => slot.start < to)) {
      for (let week = 1; week <= weeksAhead; week += 1) {
        const start = addLocalWeeks(slot.start, week, timeZone);
        if (!generatedIso.has(start.toISOString())) {
          generatedIso.add(start.toISOString());
          generated.push({ masseurId: userId, start, end: new Date(start.getTime() + SLOT_MS) });
        }
      }
    }

    await tx.availabilitySlot.deleteMany({
      where: {
        masseurId: userId,
        start: { gte: to, lt: futureEnd },
        ...(protectedStarts.length > 0
          ? { NOT: { start: { in: protectedStarts } } }
          : {}),
      },
    });

    const data = generated.filter(
      (row) => !protectedIso.has(row.start.toISOString()) && !isInTimeOff(row.start, timeOffs),
    );
    if (data.length > 0) {
      await tx.availabilitySlot.createMany({ data });
    }
  });

  return {
    ok: true,
    weeksAhead,
    copiedSlots: template.length,
  };
}
