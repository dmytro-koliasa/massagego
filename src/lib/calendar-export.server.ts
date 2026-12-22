import "server-only";
import { buildIcs, hourRuns, type IcsEvent } from "@/lib/ics";
import { formatDeletedUserLabel } from "@/lib/deleted-user";
import { dictionaries } from "@/lib/i18n";
import { resolveTimeZone } from "@/lib/masseur-time";
import { getMassageTypeLabel } from "@/lib/massage-types";
import { prisma } from "@/lib/prisma";
import { isServicePlaceId, type ServicePlaceId } from "@/lib/service-places";

export type CalendarExportResult =
  | { ok: true; ics: string }
  | { ok: false; status: 404 | 409 };

/** The kind of place in words, never an address. */
function placeWords(t: (typeof dictionaries)["en" | "uk"], place: ServicePlaceId): string {
  switch (place) {
    case "home_visit":
      return t.servicePlaceHomeVisit;
    case "private_office":
      return t.servicePlacePrivateOffice;
    case "clinic":
      return t.servicePlaceClinic;
    case "sports_center":
      return t.servicePlaceSportsCenter;
  }
}

/**
 * The .ics for a confirmed future session of this participant (#385).
 * Names, massage type and the kind of place only: no phone, address or note.
 * A foreign or missing session and an unusable one are told apart only for the owner.
 */
export async function getCalendarExport(
  id: string,
  viewer: { userId: string; portal: "client" | "masseur" },
  locale: "en" | "uk",
  now = new Date(),
): Promise<CalendarExportResult> {
  const row = await prisma.booking.findFirst({
    where: { id, ...(viewer.portal === "client" ? { clientUserId: viewer.userId } : { masseurId: viewer.userId }) },
    select: {
      id: true,
      status: true,
      slotStart: true,
      bookingGroupId: true,
      masseurId: true,
      clientUserId: true,
      clientName: true,
      massageType: true,
      servicePlace: true,
      client: { select: { name: true, deletedAt: true } },
      masseur: { select: { name: true, timezone: true, deletedAt: true } },
    },
  });
  if (!row) return { ok: false, status: 404 };
  if (row.status !== "confirmed" || !row.slotStart || row.slotStart <= now) {
    return { ok: false, status: 409 };
  }

  const group = await prisma.booking.findMany({
    where: {
      status: "confirmed",
      masseurId: row.masseurId,
      slotStart: { gt: now },
      ...(row.bookingGroupId
        ? { bookingGroupId: row.bookingGroupId, clientUserId: row.clientUserId }
        : { id: row.id }),
    },
    select: { slotStart: true, updatedAt: true },
  });
  const starts = group.flatMap((item) => (item.slotStart ? [item.slotStart] : []));
  if (starts.length === 0) return { ok: false, status: 409 };

  const t = dictionaries[locale];
  const other =
    viewer.portal === "client"
      ? row.masseur.deletedAt
        ? formatDeletedUserLabel(locale)
        : row.masseur.name?.trim() || t.masseurFallbackName
      : row.client?.deletedAt
        ? formatDeletedUserLabel(locale)
        : row.client?.name?.trim() || row.clientName?.trim() || formatDeletedUserLabel(locale);
  const massage = row.massageType ? getMassageTypeLabel(row.massageType, locale) : null;
  const place = isServicePlaceId(row.servicePlace) ? placeWords(t, row.servicePlace) : null;
  const description = [massage, place, "MassageGo"].filter(Boolean).join(" · ");
  const stamp = new Date(Math.max(...group.map((item) => item.updatedAt.getTime())));
  const uidBase = row.bookingGroupId ?? row.id;

  const events: IcsEvent[] = hourRuns(starts).map((run, index) => ({
    uid: `${uidBase}-${index + 1}@massagego`,
    start: run.start,
    end: run.end,
    summary: `${t.calendarEventTitle}: ${other}`,
    description,
    stamp,
  }));

  return { ok: true, ics: buildIcs({ zone: resolveTimeZone(row.masseur.timezone), events }) };
}
