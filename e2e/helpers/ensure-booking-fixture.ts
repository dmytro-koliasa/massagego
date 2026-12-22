import { hash } from "bcryptjs";
import { DateTime } from "luxon";
import { createE2EPrismaClient } from "./prisma";

const ZONE = "Europe/Kyiv";
const LEAD_HOURS = 1;
const CUTOFF_HOURS = 24;
const SLOT_MS = 60 * 60 * 1000;
const CLIENT_PASSWORD = "E2eClient123!";
const MASSEUR_PASSWORD = "E2eMasseur123!";

export type BookingFixtureSuite =
  | "book"
  | "cancel"
  | "cutoff"
  | "thai"
  | "thaiCutoff"
  | "masseurResolve"
  | "masseurUnavailable"
  | "masseurWalkIn"
  | "complaint"
  | "sessionsCancel"
  | "upcomingSessions"
  | "masseurReport"
  | "favorites"
  | "slotUnavailable"
  | "inbox"
  | "inboxDual"
  | "bulkCancel"
  | "slotDeepLink"
  | "slotDeepLinkPulse"
  | "slotDeepLinkMissing"
  | "gallery"
  | "availabilityAdd"
  | "saveBar"
  | "dashboardSave"
  | "multiweekSave"
  | "clientPhotoDraft"
  | "expiredComplaint"
  | "headers"
  | "errorPages"
  | "skipLink"
  | "narrowHeader"
  | "publicProfile"
  | "publicProfileA11y"
  | "yearsOfExperience"
  | "acceptsChildren"
  | "communicationLanguages"
  | "languageDisplay"
  | "servicePlaces"
  | "professionLabels"
  | "profileTypes"
  | "homeVisitTravel"
  | "selectedHours"
  | "reschedule"
  | "calendarExport"
  | "freeTime"
  | "staleCalendar";

export type BookingFixture = {
  clientPhone: string;
  clientPassword: string;
  masseurEmail: string;
  masseurPassword: string;
  masseurSlug: string;
  masseurName: string;
  masseurPhone: string;
  /** Seeded booking id when the suite creates a confirmed booking. */
  bookingId?: string;
  /** For thaiCutoff: the cancellable (later) slot the test should click. */
  slotStartIso: string;
  /** Earlier consecutive hour (inside cutoff for thaiCutoff). */
  neighborSlotStartIso?: string;
  needsNextWeek: boolean;
};

const SUITE_IDS: Record<
  BookingFixtureSuite,
  {
    clientEmail: string;
    clientPhone: string;
    masseurEmail: string;
    masseurPhone: string;
    slug: string;
  }
> = {
  book: {
    clientEmail: "e2e-client@test.local",
    clientPhone: "+380501000001",
    masseurEmail: "e2e-masseur@test.local",
    masseurPhone: "+380501000002",
    slug: "e2e-booking-masseur",
  },
  cancel: {
    clientEmail: "e2e-client-cancel@test.local",
    clientPhone: "+380501000003",
    masseurEmail: "e2e-masseur-cancel@test.local",
    masseurPhone: "+380501000004",
    slug: "e2e-cancel-masseur",
  },
  cutoff: {
    clientEmail: "e2e-client-cutoff@test.local",
    clientPhone: "+380501000005",
    masseurEmail: "e2e-masseur-cutoff@test.local",
    masseurPhone: "+380501000006",
    slug: "e2e-cutoff-masseur",
  },
  thai: {
    clientEmail: "e2e-client-thai@test.local",
    clientPhone: "+380501000007",
    masseurEmail: "e2e-masseur-thai@test.local",
    masseurPhone: "+380501000008",
    slug: "e2e-thai-masseur",
  },
  thaiCutoff: {
    clientEmail: "e2e-client-thai-cutoff@test.local",
    clientPhone: "+380501000009",
    masseurEmail: "e2e-masseur-thai-cutoff@test.local",
    masseurPhone: "+380501000010",
    slug: "e2e-thai-cutoff-masseur",
  },
  masseurResolve: {
    clientEmail: "e2e-client-masseur-resolve@test.local",
    clientPhone: "+380501000011",
    masseurEmail: "e2e-masseur-resolve@test.local",
    masseurPhone: "+380501000012",
    slug: "e2e-masseur-resolve",
  },
  masseurUnavailable: {
    clientEmail: "e2e-client-masseur-unavailable@test.local",
    clientPhone: "+380501000013",
    masseurEmail: "e2e-masseur-unavailable@test.local",
    masseurPhone: "+380501000014",
    slug: "e2e-masseur-unavailable",
  },
  masseurWalkIn: {
    clientEmail: "e2e-client-masseur-walkin@test.local",
    clientPhone: "+380501000015",
    masseurEmail: "e2e-masseur-walkin@test.local",
    masseurPhone: "+380501000016",
    slug: "e2e-masseur-walkin",
  },
  complaint: {
    clientEmail: "e2e-client-complaint@test.local",
    clientPhone: "+380501000017",
    masseurEmail: "e2e-masseur-complaint@test.local",
    masseurPhone: "+380501000018",
    slug: "e2e-complaint-masseur",
  },
  sessionsCancel: {
    clientEmail: "e2e-client-sessions-cancel@test.local",
    clientPhone: "+380501000019",
    masseurEmail: "e2e-masseur-sessions-cancel@test.local",
    masseurPhone: "+380501000020",
    slug: "e2e-sessions-cancel-masseur",
  },
  favorites: {
    clientEmail: "e2e-client-favorites@test.local",
    clientPhone: "+380501000941",
    masseurEmail: "e2e-masseur-favorites@test.local",
    masseurPhone: "+380501000942",
    slug: "e2e-favorites-masseur",
  },
  masseurReport: {
    clientEmail: "e2e-client-masseur-report@test.local",
    clientPhone: "+380501000023",
    masseurEmail: "e2e-masseur-report@test.local",
    masseurPhone: "+380501000024",
    slug: "e2e-masseur-report",
  },
  slotUnavailable: {
    clientEmail: "e2e-client-slot-unavailable@test.local",
    clientPhone: "+380501000025",
    masseurEmail: "e2e-masseur-slot-unavailable@test.local",
    masseurPhone: "+380501000026",
    slug: "e2e-slot-unavailable",
  },
  inbox: {
    clientEmail: "e2e-client-inbox@test.local",
    clientPhone: "+380501000031",
    masseurEmail: "e2e-masseur-inbox@test.local",
    masseurPhone: "+380501000032",
    slug: "e2e-inbox-masseur",
  },
  inboxDual: {
    clientEmail: "e2e-client-inbox-dual@test.local",
    clientPhone: "+380501000037",
    masseurEmail: "e2e-masseur-inbox-dual@test.local",
    masseurPhone: "+380501000038",
    slug: "e2e-inbox-dual-masseur",
  },
  bulkCancel: {
    clientEmail: "e2e-client-bulk-cancel@test.local",
    clientPhone: "+380501000033",
    masseurEmail: "e2e-masseur-bulk-cancel@test.local",
    masseurPhone: "+380501000034",
    slug: "e2e-bulk-cancel-masseur",
  },
  slotDeepLink: {
    clientEmail: "e2e-client-slot-deeplink@test.local",
    clientPhone: "+380501000035",
    masseurEmail: "e2e-masseur-slot-deeplink@test.local",
    masseurPhone: "+380501000036",
    slug: "e2e-slot-deeplink-masseur",
  },
  slotDeepLinkPulse: {
    clientEmail: "e2e-client-slot-deeplink-pulse@test.local",
    clientPhone: "+380501000039",
    masseurEmail: "e2e-masseur-slot-deeplink-pulse@test.local",
    masseurPhone: "+380501000040",
    slug: "e2e-slot-deeplink-pulse-masseur",
  },
  slotDeepLinkMissing: {
    clientEmail: "e2e-client-slot-deeplink-missing@test.local",
    clientPhone: "+380501000041",
    masseurEmail: "e2e-masseur-slot-deeplink-missing@test.local",
    masseurPhone: "+380501000042",
    slug: "e2e-slot-deeplink-missing-masseur",
  },
  publicProfile: {
    clientEmail: "e2e-client-public-profile@test.local",
    clientPhone: "+380501000091",
    masseurEmail: "e2e-masseur-public-profile@test.local",
    masseurPhone: "+380501000092",
    slug: "e2e-public-profile-masseur",
  },
  publicProfileA11y: {
    clientEmail: "e2e-client-public-profile-a11y@test.local",
    clientPhone: "+380501000093",
    masseurEmail: "e2e-masseur-public-profile-a11y@test.local",
    masseurPhone: "+380501000094",
    slug: "e2e-public-profile-a11y-masseur",
  },
  yearsOfExperience: {
    clientEmail: "e2e-client-years@test.local",
    clientPhone: "+380501000095",
    masseurEmail: "e2e-masseur-years@test.local",
    masseurPhone: "+380501000096",
    slug: "e2e-years-masseur",
  },
  languageDisplay: {
    clientEmail: "e2e-client-language-display@test.local",
    clientPhone: "+380501000183",
    masseurEmail: "e2e-masseur-language-display@test.local",
    masseurPhone: "+380501000184",
    slug: "e2e-language-display-masseur",
  },
  communicationLanguages: {
    clientEmail: "e2e-client-languages@test.local",
    clientPhone: "+380501000181",
    masseurEmail: "e2e-masseur-languages@test.local",
    masseurPhone: "+380501000182",
    slug: "e2e-languages-masseur",
  },
  acceptsChildren: {
    clientEmail: "e2e-client-children@test.local",
    clientPhone: "+380501000097",
    masseurEmail: "e2e-masseur-children@test.local",
    masseurPhone: "+380501000098",
    slug: "e2e-children-masseur",
  },
  servicePlaces: {
    clientEmail: "e2e-client-places@test.local",
    clientPhone: "+380501000101",
    masseurEmail: "e2e-masseur-places@test.local",
    masseurPhone: "+380501000102",
    slug: "e2e-places-masseur",
  },
  professionLabels: {
    clientEmail: "e2e-client-professions@test.local",
    clientPhone: "+380501000103",
    masseurEmail: "e2e-masseur-professions@test.local",
    masseurPhone: "+380501000104",
    slug: "e2e-professions-masseur",
  },
  profileTypes: {
    clientEmail: "e2e-client-types@test.local",
    clientPhone: "+380501000203",
    masseurEmail: "e2e-masseur-types@test.local",
    masseurPhone: "+380501000204",
    slug: "e2e-profile-types-masseur",
  },
  homeVisitTravel: {
    clientEmail: "e2e-client-home-visit-travel@test.local",
    clientPhone: "+380501000105",
    masseurEmail: "e2e-masseur-home-visit-travel@test.local",
    masseurPhone: "+380501000106",
    slug: "e2e-home-visit-travel-masseur",
  },
  selectedHours: {
    clientEmail: "e2e-client-selected-hours@test.local",
    clientPhone: "+380501000107",
    masseurEmail: "e2e-masseur-selected-hours@test.local",
    masseurPhone: "+380501000108",
    slug: "e2e-selected-hours-masseur",
  },
  reschedule: {
    clientEmail: "e2e-client-reschedule@test.local",
    clientPhone: "+380501000109",
    masseurEmail: "e2e-masseur-reschedule@test.local",
    masseurPhone: "+380501000110",
    slug: "e2e-reschedule-masseur",
  },
  calendarExport: {
    clientEmail: "e2e-client-calendar-export@test.local",
    clientPhone: "+380501000111",
    masseurEmail: "e2e-masseur-calendar-export@test.local",
    masseurPhone: "+380501000112",
    slug: "e2e-calendar-export-masseur",
  },
  staleCalendar: {
    clientEmail: "e2e-client-stale-calendar@test.local",
    clientPhone: "+380501000115",
    masseurEmail: "e2e-masseur-stale-calendar@test.local",
    masseurPhone: "+380501000116",
    slug: "e2e-stale-calendar-masseur",
  },
  freeTime: {
    clientEmail: "e2e-client-free-time@test.local",
    clientPhone: "+380501000113",
    masseurEmail: "e2e-masseur-free-time@test.local",
    masseurPhone: "+380501000114",
    slug: "e2e-free-time-masseur",
  },
  gallery: {
    clientEmail: "e2e-client-gallery@test.local",

    clientPhone: "+380501000043",
    masseurEmail: "e2e-masseur-gallery@test.local",
    masseurPhone: "+380501000044",
    slug: "e2e-gallery-masseur",
  },
  dashboardSave: {
    clientEmail: "e2e-client-dashboard-save@test.local",
    clientPhone: "+380501000205",
    masseurEmail: "e2e-masseur-dashboard-save@test.local",
    masseurPhone: "+380501000206",
    slug: "e2e-dashboard-save-masseur",
  },
  multiweekSave: {
    clientEmail: "e2e-client-multiweek-save@test.local",
    clientPhone: "+380501000207",
    masseurEmail: "e2e-masseur-multiweek-save@test.local",
    masseurPhone: "+380501000208",
    slug: "e2e-multiweek-save-masseur",
  },
  clientPhotoDraft: {
    clientEmail: "e2e-client-photo-draft@test.local",
    clientPhone: "+380501000209",
    masseurEmail: "e2e-masseur-photo-draft@test.local",
    masseurPhone: "+380501000210",
    slug: "e2e-photo-draft-masseur",
  },
  expiredComplaint: {
    clientEmail: "e2e-client-expired-complaint@test.local",
    clientPhone: "+380501000213",
    masseurEmail: "e2e-masseur-expired-complaint@test.local",
    masseurPhone: "+380501000214",
    slug: "e2e-expired-complaint-masseur",
  },
  saveBar: {
    clientEmail: "e2e-client-save-bar@test.local",
    clientPhone: "+380501000201",
    masseurEmail: "e2e-masseur-save-bar@test.local",
    masseurPhone: "+380501000202",
    slug: "e2e-save-bar-masseur",
  },
  availabilityAdd: {
    clientEmail: "e2e-client-availability-add@test.local",
    clientPhone: "+380501000045",
    masseurEmail: "e2e-masseur-availability-add@test.local",
    masseurPhone: "+380501000046",
    slug: "e2e-availability-add-masseur",
  },
  headers: {
    clientEmail: "e2e-client-headers@test.local",
    clientPhone: "+380501000047",
    masseurEmail: "e2e-masseur-headers@test.local",
    masseurPhone: "+380501000048",
    slug: "e2e-headers-masseur",
  },
  errorPages: {
    clientEmail: "e2e-client-errors@test.local",
    clientPhone: "+380501000049",
    masseurEmail: "e2e-masseur-errors@test.local",
    masseurPhone: "+380501000050",
    slug: "e2e-errors-masseur",
  },
  skipLink: {
    clientEmail: "e2e-client-skip@test.local",
    clientPhone: "+380501000051",
    masseurEmail: "e2e-masseur-skip@test.local",
    masseurPhone: "+380501000052",
    slug: "e2e-skip-masseur",
  },
  upcomingSessions: {
    clientEmail: "e2e-client-upcoming@test.local",
    clientPhone: "+380501000901",
    masseurEmail: "e2e-masseur-upcoming@test.local",
    masseurPhone: "+380501000902",
    slug: "e2e-upcoming-masseur",
  },
  narrowHeader: {
    clientEmail: "e2e-client-header@test.local",
    clientPhone: "+380501000053",
    masseurEmail: "e2e-masseur-header@test.local",
    masseurPhone: "+380501000054",
    slug: "e2e-header-masseur",
  },
};

function suiteMasseurName(suite: BookingFixtureSuite) {
  if (suite === "cancel") return "E2E Cancel Masseur";
  if (suite === "cutoff") return "E2E Cutoff Masseur";
  if (suite === "thai") return "E2E Thai Masseur";
  if (suite === "thaiCutoff") return "E2E Thai Cutoff Masseur";
  if (suite === "masseurResolve") return "E2E Resolve Masseur";
  if (suite === "masseurUnavailable") return "E2E Unavailable Masseur";
  if (suite === "masseurWalkIn") return "E2E Walk-in Masseur";
  if (suite === "complaint") return "E2E Complaint Masseur";
  if (suite === "sessionsCancel") return "E2E Sessions Cancel Masseur";
  if (suite === "upcomingSessions") return "E2E Upcoming Masseur";
  if (suite === "masseurReport") return "E2E Report Masseur";
  if (suite === "favorites") return "E2E Favorites Masseur";
  if (suite === "slotUnavailable") return "E2E Slot Unavailable Masseur";
  if (suite === "inbox") return "E2E Inbox Masseur";
  if (suite === "inboxDual") return "E2E Inbox Dual Masseur";
  if (suite === "bulkCancel") return "E2E Bulk Cancel Masseur";
  if (suite === "slotDeepLink") return "E2E Slot Deep Link Masseur";
  if (suite === "slotDeepLinkPulse") return "E2E Slot Deep Link Pulse Masseur";
  if (suite === "slotDeepLinkMissing") {
    return "E2E Slot Deep Link Missing Masseur";
  }
  if (suite === "gallery") return "E2E Gallery Masseur";
  if (suite === "selectedHours") return "E2E Selected Hours Masseur";
  if (suite === "reschedule") return "E2E Reschedule Masseur";
  if (suite === "calendarExport") return "E2E Calendar Export Masseur";
  if (suite === "staleCalendar") return "E2E Stale Calendar Masseur";
  if (suite === "freeTime") return "E2E Free Time Masseur";
  if (suite === "publicProfile") return "E2E Public Profile Masseur";
  if (suite === "publicProfileA11y") return "E2E Public Card Masseur";
  if (suite === "yearsOfExperience") return "E2E Years Masseur";
  if (suite === "acceptsChildren") return "E2E Children Masseur";
  if (suite === "communicationLanguages") return "E2E Languages Masseur";
  if (suite === "languageDisplay") return "E2E Language Display Masseur";
  if (suite === "servicePlaces") return "E2E Places Masseur";
  if (suite === "professionLabels") return "E2E Professions Masseur";
  if (suite === "profileTypes") return "E2E Profile Types Masseur";
  if (suite === "homeVisitTravel") return "E2E Home Visit Travel Masseur";
  if (suite === "availabilityAdd") return "E2E Availability Add Masseur";
  if (suite === "saveBar") return "E2E Save Bar Masseur";
  if (suite === "dashboardSave") return "E2E Dashboard Save Masseur";
  if (suite === "headers") return "E2E Headers Masseur";
  if (suite === "errorPages") return "E2E Errors Masseur";
  if (suite === "skipLink") return "E2E Skip Masseur";
  if (suite === "narrowHeader") return "E2E Header Masseur";
  return "E2E Booking Masseur";
}

function seedsConfirmedBooking(suite: BookingFixtureSuite) {
  return (
    suite === "cutoff" ||
    suite === "masseurResolve" ||
    suite === "masseurUnavailable" ||
    suite === "complaint" ||
    suite === "expiredComplaint" ||
    suite === "sessionsCancel" ||
    suite === "upcomingSessions" ||
    suite === "languageDisplay" ||
    suite === "profileTypes" ||
    suite === "masseurReport" ||
    suite === "bulkCancel"
  );
}

function testPrisma() {
  return createE2EPrismaClient();
}

function normalizeWorkingHour(candidate: DateTime): DateTime {
  let next = candidate;
  if (next.hour < 5) {
    next = next.set({ hour: 10, minute: 0, second: 0, millisecond: 0 });
  }
  if (next.hour >= 23) {
    next = next
      .plus({ days: 1 })
      .set({ hour: 10, minute: 0, second: 0, millisecond: 0 });
  }
  return next;
}

/** Next hour-aligned slot past lead time, preferably still in the current ISO week. */
export function pickBookableSlotStart(now = DateTime.now().setZone(ZONE)): {
  start: Date;
  needsNextWeek: boolean;
} {
  const weekEnd = now.endOf("week");
  // Keep the hour bookable while the browser signs in near an hour boundary.
  let candidate = normalizeWorkingHour(
    now.plus({ hours: LEAD_HOURS + 1, minutes: 5 }).startOf("hour"),
  );

  let needsNextWeek = false;
  if (candidate > weekEnd) {
    needsNextWeek = true;
    candidate = now
      .plus({ weeks: 1 })
      .startOf("week")
      .set({ hour: 10, minute: 0, second: 0, millisecond: 0 });
  }

  const earliest = now.plus({ hours: LEAD_HOURS });
  while (candidate <= earliest) {
    candidate = normalizeWorkingHour(candidate.plus({ hours: 1 }));
  }

  return { start: candidate.toUTC().toJSDate(), needsNextWeek };
}

/**
 * Slot still in the visible week, but already inside the cancel cutoff window
 * (seeded booking only — UI book would refuse lead time).
 */
export function pickCutoffSlotStart(now = DateTime.now().setZone(ZONE)): {
  start: Date;
  needsNextWeek: boolean;
} {
  const weekEnd = now.endOf("week");
  let candidate = normalizeWorkingHour(now.plus({ hours: 2 }).startOf("hour"));

  let needsNextWeek = false;
  if (candidate > weekEnd) {
    needsNextWeek = true;
    // Still keep it close enough that CUTOFF_HOURS=24 blocks cancel.
    candidate = now
      .plus({ weeks: 1 })
      .startOf("week")
      .set({ hour: 10, minute: 0, second: 0, millisecond: 0 });
    if (candidate.diff(now, "hours").hours >= CUTOFF_HOURS) {
      candidate = normalizeWorkingHour(now.plus({ hours: 3 }).startOf("hour"));
      needsNextWeek = candidate > weekEnd;
    }
  }

  // Guarantee we are inside the cutoff window: now > start - cutoff.
  const cancelDeadline = candidate.minus({ hours: CUTOFF_HOURS });
  if (now <= cancelDeadline) {
    candidate = normalizeWorkingHour(now.plus({ hours: 2 }).startOf("hour"));
    needsNextWeek = candidate > weekEnd;
  }

  return { start: candidate.toUTC().toJSDate(), needsNextWeek };
}

/** Two consecutive bookable hours (neighbour still inside 05–22 local). */
export function pickThaiPairStarts(now = DateTime.now().setZone(ZONE)): {
  start: Date;
  neighbor: Date;
  needsNextWeek: boolean;
} {
  let { start, needsNextWeek } = pickBookableSlotStart(now);
  let local: DateTime = DateTime.fromJSDate(start, { zone: "utc" }).setZone(
    ZONE,
  );
  if (local.hour >= 22) {
    local = normalizeWorkingHour(
      local.plus({ days: 1 }).set({ hour: 10, minute: 0, second: 0, millisecond: 0 }),
    );
    const earliest = now.plus({ hours: LEAD_HOURS });
    while (local <= earliest) {
      local = normalizeWorkingHour(local.plus({ hours: 1 }));
    }
    needsNextWeek = local > now.endOf("week");
    start = local.toUTC().toJSDate();
  }
  const neighbor = new Date(start.getTime() + SLOT_MS);
  return { start, neighbor, needsNextWeek };
}

/** Allowed app cutoffs short enough for a same-week pair; first match wins. */
const THAI_CUTOFF_CANDIDATES = [4, 3, 2, 6, 8, 12, 1] as const;

/**
 * Earlier hour already inside cancel cutoff; later hour still cancellable.
 * Returns `start` = cancellable (click target), `neighbor` = cutoff neighbour.
 * Both hours must sit inside 05–22 local, and no single cutoff allows that at
 * every time of day, so the cutoff is chosen together with the pair.
 */
export function pickThaiCutoffPairStarts(now = DateTime.now().setZone(ZONE)): {
  start: Date;
  neighbor: Date;
  needsNextWeek: boolean;
  cancelCutoffHours: number;
} {
  for (const cutoffHours of THAI_CUTOFF_CANDIDATES) {
    // First hour boundary at least `cutoffHours` away; the hour before is not.
    const cancelLocal = now
      .startOf("hour")
      .plus({ hours: cutoffHours + 1 });
    if (cancelLocal.hour < 6 || cancelLocal.hour > 22) continue;
    const neighborLocal = cancelLocal.minus({ hours: 1 });
    return {
      start: cancelLocal.toUTC().toJSDate(),
      neighbor: neighborLocal.toUTC().toJSDate(),
      needsNextWeek: neighborLocal > now.endOf("week"),
      cancelCutoffHours: cutoffHours,
    };
  }
  throw new Error(`No Thai cutoff pair for ${now.toISO()}`);
}

/**
 * Upserts a complete client + listed masseur + one free slot on massage_test.
 * Pass a suite key so parallel Playwright workers do not share the same rows.
 * Suite `cutoff` seeds a booking already past cancel cutoff.
 * Suite `thai` seeds two consecutive Thai bookings for X-1 neighbour hints.
 * Suite `thaiCutoff` seeds a cancellable Thai hour next to a neighbour already past cutoff.
 * Suite `masseurResolve` seeds a confirmed booking for the masseur resolve (Make available) path.
 * Suite `masseurUnavailable` seeds a confirmed booking for Make unavailable.
 * Suite `masseurWalkIn` / `slotUnavailable` seed a free published slot (no booking row).
 * Suites `complaint`, `sessionsCancel`, `masseurReport` seed a confirmed account booking.
 * Suite `inbox` seeds a free published slot for the in-app notification happy path.
 * Suite `inboxDual` same free-slot seed for dual client+masseur cookie / `X-Portal` E2E.
 * Suite `bulkCancel` seeds a confirmed booking for masseur bulk-cancel (X-4).
 * Suite `slotDeepLink` / `slotDeepLinkPulse` seed a client-cancelled booking + free slot for AR-24.
 * Suite `slotDeepLinkMissing` seeds a client-cancelled booking with no availability at that hour.
 */
export async function ensureBookingFixture(
  suite: BookingFixtureSuite = "book",
): Promise<BookingFixture> {
  const ids = SUITE_IDS[suite];
  const prisma = testPrisma();
  const clientPasswordHash = await hash(CLIENT_PASSWORD, 12);
  const masseurPasswordHash = await hash(MASSEUR_PASSWORD, 12);
  const thaiCutoffPair =
    suite === "thaiCutoff" ? pickThaiCutoffPairStarts() : null;
  const thaiPair =
    suite === "thai" || suite === "homeVisitTravel"
      ? pickThaiPairStarts()
      : thaiCutoffPair;
  const picked =
    suite === "cutoff"
      ? pickCutoffSlotStart()
      : thaiPair
        ? { start: thaiPair.start, needsNextWeek: thaiPair.needsNextWeek }
        : pickBookableSlotStart();
  const { start, needsNextWeek } = picked;
  const neighborStart =
    thaiPair?.neighbor ??
    (suite === "homeVisitTravel"
      ? new Date(start.getTime() + SLOT_MS)
      : undefined);
  const end = new Date(start.getTime() + SLOT_MS);
  const masseurName = suiteMasseurName(suite);
  const cancelCutoffHours =
    suite === "cutoff"
      ? CUTOFF_HOURS
      : (thaiCutoffPair?.cancelCutoffHours ?? LEAD_HOURS);
  const massageTypes =
    suite === "thai" || suite === "thaiCutoff"
      ? '["thai"]'
      : '["classic"]';
  const servicePlaces =
    suite === "homeVisitTravel" || suite === "selectedHours"
      ? '["home_visit","private_office"]'
      : '["private_office"]';

  try {
    const client = await prisma.user.upsert({
      where: { email_portal: { email: ids.clientEmail, portal: "client" } },
      create: {
        email: ids.clientEmail,
        portal: "client",
        name: "E2E Client",
        phone: ids.clientPhone,
        passwordHash: clientPasswordHash,
        emailVerified: new Date(),
        cityPlaceId: "e2e-place-kyiv",
        cityCountryCode: "UA",
        cityNameEn: "Kyiv",
        cityNameUk: "Київ",
        preferredLocale: "en",
      },
      update: {
        name: "E2E Client",
        phone: ids.clientPhone,
        passwordHash: clientPasswordHash,
        emailVerified: new Date(),
        cityPlaceId: "e2e-place-kyiv",
        cityCountryCode: "UA",
        cityNameEn: "Kyiv",
        cityNameUk: "Київ",
        deletedAt: null,
        blockedAt: null,
        preferredLocale: "en",
      },
      select: { id: true, name: true, phone: true },
    });

    if (suite === "clientPhotoDraft") {
      await prisma.user.update({
        where: { id: client.id },
        data: { communicationLanguages: '["en"]' },
      });
    }

    const masseur = await prisma.user.upsert({
      where: { email_portal: { email: ids.masseurEmail, portal: "masseur" } },
      create: {
        email: ids.masseurEmail,
        portal: "masseur",
        slug: ids.slug,
        name: masseurName,
        phone: ids.masseurPhone,
        passwordHash: masseurPasswordHash,
        emailVerified: new Date(),
        cityPlaceId: "e2e-place-kyiv",
        cityCountryCode: "UA",
        cityNameEn: "Kyiv",
        cityNameUk: "Київ",
        servicePlaces,
        professionLabels: '["masseur"]',
        timezone: ZONE,
        bookingLeadHours: LEAD_HOURS,
        cancelCutoffHours,
        massageTypes,
        homeVisitMinHours: 2,
        homeVisitTravelNoteEn:
          suite === "homeVisitTravel" || suite === "selectedHours"
            ? "Call me about travel time"
            : null,
        homeVisitTravelNoteUk:
          suite === "homeVisitTravel" || suite === "selectedHours"
            ? "Зателефонуйте щодо часу в дорозі"
            : null,
        preferredLocale: "en",
      },
      update: {
        slug: ids.slug,
        name: masseurName,
        phone: ids.masseurPhone,
        passwordHash: masseurPasswordHash,
        emailVerified: new Date(),
        cityPlaceId: "e2e-place-kyiv",
        cityCountryCode: "UA",
        cityNameEn: "Kyiv",
        cityNameUk: "Київ",
        servicePlaces,
        professionLabels: '["masseur"]',
        timezone: ZONE,
        bookingLeadHours: LEAD_HOURS,
        cancelCutoffHours,
        massageTypes,
        homeVisitMinHours: 2,
        homeVisitTravelNoteEn:
          suite === "homeVisitTravel" || suite === "selectedHours"
            ? "Call me about travel time"
            : null,
        homeVisitTravelNoteUk:
          suite === "homeVisitTravel" || suite === "selectedHours"
            ? "Зателефонуйте щодо часу в дорозі"
            : null,
        deletedAt: null,
        blockedAt: null,
        publicProfileEnabled: false,
        socialLinks: "[]",
        preferredLocale: "en",
      },
      select: { id: true },
    });

    await prisma.masseurAddress.deleteMany({ where: { userId: masseur.id } });
    await prisma.masseurAddress.create({
      data: { userId: masseur.id, text: "1 E2E Street", sortOrder: 0 },
    });

    await prisma.complaint.deleteMany({
      where: {
        OR: [{ reporterId: client.id }, { targetId: masseur.id }, { targetId: client.id }, { reporterId: masseur.id }],
      },
    });
    await prisma.inAppNotification.deleteMany({
      where: {
        OR: [{ userId: client.id }, { userId: masseur.id }],
      },
    });
    if (suite === "upcomingSessions") {
      await prisma.notificationOutbox.deleteMany({ where: { OR: [{ userId: client.id }, { userId: masseur.id }] } });
    }
    await prisma.booking.deleteMany({
      where: {
        OR: [{ masseurId: masseur.id }, { clientUserId: client.id }],
      },
    });
    await prisma.availabilitySlot.deleteMany({
      where: { masseurId: masseur.id },
    });
    await prisma.galleryImage.deleteMany({
      where: { masseurId: masseur.id },
    });
    // Avoid flaky auth/booking 429s across repeated local Playwright runs
    // (identifier keys + shared IP budgets used by smoke suites).
    await prisma.rateLimitBucket.deleteMany({
      where: {
        OR: [
          { key: { contains: ids.clientPhone } },
          { key: { contains: ids.clientEmail } },
          { key: { contains: ids.masseurEmail } },
          { key: { contains: ids.masseurPhone } },
          { key: { startsWith: "signin:ip:" } },
          { key: { startsWith: "register:ip:" } },
          { key: { startsWith: "geocode:ip:" } },
        ],
      },
    });

    const slotRows =
      suite === "slotDeepLinkMissing" ||
      suite === "gallery" ||
      suite === "selectedHours" ||
      suite === "reschedule" ||
      suite === "staleCalendar" ||
      suite === "availabilityAdd"
        ? []
        : [
            { masseurId: masseur.id, start, end },
            ...(neighborStart
              ? [
                  {
                    masseurId: masseur.id,
                    start: neighborStart,
                    end: new Date(neighborStart.getTime() + SLOT_MS),
                  },
                ]
              : []),
          ];
    if (slotRows.length > 0) {
      await prisma.availabilitySlot.createMany({
        data: slotRows,
        skipDuplicates: true,
      });
    }

    let bookingId: string | undefined;
    if (seedsConfirmedBooking(suite)) {
      const booking = await prisma.booking.create({
        data: {
          masseurId: masseur.id,
          clientUserId: client.id,
          clientName: client.name ?? "E2E Client",
          clientPhone: client.phone ?? ids.clientPhone,
          slotStart: start,
          status: "confirmed",
        },
        select: { id: true },
      });
      bookingId = booking.id;
    }

    if ((suite === "thai" || suite === "thaiCutoff") && neighborStart) {
      const shared = {
        masseurId: masseur.id,
        clientUserId: client.id,
        clientName: client.name ?? "E2E Client",
        clientPhone: client.phone ?? ids.clientPhone,
        massageType: "thai",
        status: "confirmed" as const,
      };
      await prisma.booking.createMany({
        data: [
          { ...shared, slotStart: start },
          { ...shared, slotStart: neighborStart },
        ],
        skipDuplicates: true,
      });
    }

    if (
      suite === "slotDeepLink" ||
      suite === "slotDeepLinkPulse" ||
      suite === "slotDeepLinkMissing"
    ) {
      const booking = await prisma.booking.create({
        data: {
          masseurId: masseur.id,
          clientUserId: client.id,
          clientName: client.name ?? "E2E Client",
          clientPhone: client.phone ?? ids.clientPhone,
          slotStart: start,
          status: "cancelled",
          cancelledBy: "client",
          cancelledAt: new Date(),
          cancelReason: "cant_make_it",
        },
        select: { id: true },
      });
      bookingId = booking.id;
    }

    return {
      clientPhone: ids.clientPhone,
      clientPassword: CLIENT_PASSWORD,
      masseurEmail: ids.masseurEmail,
      masseurPassword: MASSEUR_PASSWORD,
      masseurSlug: ids.slug,
      masseurName,
      masseurPhone: ids.masseurPhone,
      bookingId,
      slotStartIso: start.toISOString(),
      neighborSlotStartIso: neighborStart?.toISOString(),
      needsNextWeek,
    };
  } finally {
    await prisma.$disconnect();
  }
}
