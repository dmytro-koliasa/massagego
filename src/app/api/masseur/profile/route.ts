import { withSafeRoute } from "@/lib/http/safe-route";
import { parseCommunicationLanguages, serializeCommunicationLanguages } from "@/lib/communication-languages";
import { NextResponse } from "next/server";
import { resolveBookingSettings } from "@/lib/booking-settings";
import { applyBookingSettingsUpdate } from "@/lib/booking-settings";
import { MAX_AVAILABILITY_CHANGES_PER_REQUEST, type BookingLeadHours, type CancelCutoffHours } from "@/lib/booking-constants";
import { lockMasseurBookings } from "@/lib/booking-conflict";
import { applyMasseurSlotChangesInTransaction, AvailabilityChangeError } from "@/lib/masseur-availability-store";
import { availabilityChangesBatchSchema } from "@/lib/validation/availability";
import { cityDisplayName, toCityWriteData } from "@/lib/city";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import {
  normalizeMassageTypesInput,
  parseMassageTypes,
  serializeMassageTypes,
} from "@/lib/massage-types";
import {
  parseProfessionLabels,
  serializeProfessionLabels,
} from "@/lib/profession-labels";
import {
  hasHomeVisitTravelNotes,
  parseHomeVisitMinHours,
} from "@/lib/home-visit-rules";
import {
  cleanAddresses,
  parseServicePlaces,
  placesRequireAddress,
  serializeServicePlaces,
} from "@/lib/service-places";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { AccountUploadUnavailableError, withTrackedAccountUpload } from "@/lib/account-upload";
import { enqueueAccountFileDeletions, processAccountFileDeletions } from "@/lib/account-file-cleanup";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
import { allocateUniqueSlug, buildSlugBase } from "@/lib/slug";
import {
  ImageProcessError,
  MAX_UPLOAD_BYTES,
} from "@/lib/image-process";
import {
  parseSocialLinks,
  serializeSocialLinks,
} from "@/lib/social-links";
import { normalizePhoneForCompare } from "@/lib/telegram/phone";
import { accountUploadStorage } from "@/lib/uploads";
import { masseurProfileSchema, masseurBookingSettingsSchema, parseWithSchema } from "@/lib/validation";

class DashboardSaveError extends Error {}

async function enforceMasseurProfileWriteLimit(request: Request, userId: string) {
  return enforceIpAccountRateLimit({
    request,
    userId,
    ipScope: "profile-write:ip",
    accountScope: "profile-write:account",
    ip: RATE_LIMITS.profileWriteIp,
    account: RATE_LIMITS.profileWriteAccount,
    locale: resolveRequestLocale(request),
  });
}

const profileSelect = {
  id: true,
  name: true,
  slug: true,
  email: true,
  emailVerified: true,
  phone: true,
  image: true,
  descriptionEn: true,
  descriptionUk: true,
  massageTypes: true,
  yearsOfExperience: true,
  acceptsChildren: true,
  city: true,
  cityPlaceId: true,
  cityCountryCode: true,
  cityNameEn: true,
  cityNameUk: true,
  cityLat: true,
  cityLon: true,
  servicePlaces: true,
  homeVisitMinHours: true,
  homeVisitTravelNoteEn: true,
  homeVisitTravelNoteUk: true,
  professionLabels: true,
  addresses: {
    orderBy: { sortOrder: "asc" },
    select: { text: true },
  },
  timezone: true,
  preferredLocale: true,
  bookingLeadHours: true,
  cancelCutoffHours: true,
  reminderHours: true,
  communicationLanguages: true,
  socialLinks: true,
} as const;

function toProfileResponse(
  user: {
    id: string;
    name: string | null;
    slug: string | null;
    email: string;
    emailVerified: Date | null;
    phone: string | null;
    image: string | null;
    descriptionEn: string | null;
    descriptionUk: string | null;
    massageTypes: string;
    yearsOfExperience: number | null;
    acceptsChildren: boolean;
    city: string | null;
    cityPlaceId: string | null;
    cityCountryCode: string | null;
    cityNameEn: string | null;
    cityNameUk: string | null;
    cityLat: number | null;
    cityLon: number | null;
    servicePlaces: string;
    homeVisitMinHours: number;
    homeVisitTravelNoteEn: string | null;
    homeVisitTravelNoteUk: string | null;
    professionLabels: string;
    addresses: { text: string }[];
    timezone: string;
    preferredLocale: string;
    bookingLeadHours: number;
    cancelCutoffHours: number;
    reminderHours: number | null;
    communicationLanguages: string;
    socialLinks: string;
  },
  locale: "en" | "uk" = "en",
) {
  const settings = resolveBookingSettings(user);
  const {
    addresses,
    servicePlaces,
    professionLabels,
    homeVisitMinHours,
    socialLinks,
    ...rest
  } = user;
  return {
    ...rest,
    emailVerified: Boolean(user.emailVerified),
    cityLabel: cityDisplayName(user, locale),
    massageTypes: parseMassageTypes(user.massageTypes),
    servicePlaces: parseServicePlaces(servicePlaces),
    professionLabels: parseProfessionLabels(professionLabels),
    homeVisitMinHours: parseHomeVisitMinHours(homeVisitMinHours),
    addresses: addresses.map((row) => row.text),
    communicationLanguages: parseCommunicationLanguages(user.communicationLanguages),
    socialLinks: parseSocialLinks(socialLinks),
    bookingLeadHours: settings.bookingLeadHours,
    cancelCutoffHours: settings.cancelCutoffHours,
  };
}

export async function GET(request: Request) {
  return withSafeRoute("GET /api/masseur/profile", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;

  const starts = new URL(request.url).searchParams.getAll("start");
  const times = starts.map(start => new Date(start));
  if (times.length > MAX_AVAILABILITY_CHANGES_PER_REQUEST ||
      times.some(time => Number.isNaN(time.getTime()))) {
    return NextResponse.json({ error: "invalid_start" }, { status: 400 });
  }
  const { user, savedStarts } = await prisma.$transaction(async tx => {
    const user = await tx.user.findUnique({
      where: { id: gate.userId },
      select: profileSelect,
    });
    const slots = times.length ? await tx.availabilitySlot.findMany({
      where: { masseurId: gate.userId, start: { in: times } },
      select: { start: true },
    }) : [];
    return { user, savedStarts: slots.map(slot => slot.start.toISOString()) };
  }, { isolationLevel: "RepeatableRead" });

  if (!user) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const locale = user.preferredLocale === "uk" ? "uk" : "en";
  return NextResponse.json({ user: toProfileResponse(user, locale), ...(starts.length ? { savedStarts } : {}) });
  });
}

export async function PATCH(request: Request) {
  return withSafeRoute("PATCH /api/masseur/profile", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;

  const limited = await enforceMasseurProfileWriteLimit(request, gate.userId);
  if (limited) return limited;

  try {
    const body = await request.json();
    const combined = body && typeof body === "object" && "profile" in body;
    const parsed = parseWithSchema(masseurProfileSchema, combined ? body.profile : body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const settings = combined ? parseWithSchema(masseurBookingSettingsSchema, body.settings) : null;
    const slots = combined ? parseWithSchema(availabilityChangesBatchSchema, { changes: body.changes }) : null;
    if (settings && !settings.ok) return NextResponse.json({ error: settings.error }, { status: 400 });
    if (slots && !slots.ok) return NextResponse.json({ error: slots.error }, { status: 400 });

    const {
      name,
      descriptionEn,
      descriptionUk,
      homeVisitMinHours,
      homeVisitTravelNoteEn,
      homeVisitTravelNoteUk,
      city,
      servicePlaces,
      addresses,
      phone,
      timezone,
      preferredLocale,
      massageTypes: massageTypesRaw,
      yearsOfExperience,
      acceptsChildren,
      professionLabels,
      communicationLanguages,
      socialLinks,
    } = parsed.data;

    const massageTypes = normalizeMassageTypesInput(massageTypesRaw);
    const locale = preferredLocale === "uk" ? "uk" : "en";
    const cityData = toCityWriteData(city, locale);

    const data: Record<string, unknown> = {
      ...cityData,
      phone,
      timezone,
    };

    if (preferredLocale) data.preferredLocale = preferredLocale;
    if (name !== undefined) data.name = name;
    if (descriptionEn !== undefined) data.descriptionEn = descriptionEn;
    if (descriptionUk !== undefined) data.descriptionUk = descriptionUk;
    if (homeVisitMinHours !== undefined) {
      data.homeVisitMinHours = homeVisitMinHours;
    }
    if (homeVisitTravelNoteEn !== undefined) {
      data.homeVisitTravelNoteEn = homeVisitTravelNoteEn;
    }
    if (homeVisitTravelNoteUk !== undefined) {
      data.homeVisitTravelNoteUk = homeVisitTravelNoteUk;
    }
    if (massageTypes !== undefined) {
      data.massageTypes = serializeMassageTypes(massageTypes);
    }
    if (yearsOfExperience !== undefined) {
      data.yearsOfExperience = yearsOfExperience;
    }
    if (acceptsChildren !== undefined) {
      data.acceptsChildren = acceptsChildren;
    }
    if (professionLabels !== undefined) {
      const nextLabels = parseProfessionLabels(professionLabels);
      if (nextLabels.length === 0) {
        return NextResponse.json(
          { error: "profession_label_required" },
          { status: 400 },
        );
      }
      data.professionLabels = serializeProfessionLabels(nextLabels);
    }
    if (communicationLanguages !== undefined) {
      data.communicationLanguages = serializeCommunicationLanguages(communicationLanguages);
    }
    if (socialLinks !== undefined) {
      data.socialLinks = serializeSocialLinks(socialLinks);
    }

    const current = await prisma.user.findUnique({
      where: { id: gate.userId },
      select: {
        name: true,
        slug: true,
        phone: true,
        phoneConfirmedAt: true,
        servicePlaces: true,
        homeVisitTravelNoteEn: true,
        homeVisitTravelNoteUk: true,
        timezone: true,
        addresses: {
          orderBy: { sortOrder: "asc" },
          select: { text: true },
        },
      },
    });

    const nextPlaces =
      servicePlaces !== undefined
        ? parseServicePlaces(servicePlaces)
        : parseServicePlaces(current?.servicePlaces);
    const nextAddresses =
      addresses !== undefined
        ? cleanAddresses(addresses)
        : (current?.addresses.map((row) => row.text) ?? []);
    const nextNoteEn =
      homeVisitTravelNoteEn !== undefined
        ? homeVisitTravelNoteEn
        : (current?.homeVisitTravelNoteEn ?? null);
    const nextNoteUk =
      homeVisitTravelNoteUk !== undefined
        ? homeVisitTravelNoteUk
        : (current?.homeVisitTravelNoteUk ?? null);

    if (servicePlaces !== undefined && nextPlaces.length === 0) {
      return NextResponse.json(
        { error: "service_place_required" },
        { status: 400 },
      );
    }
    if (
      (servicePlaces !== undefined || addresses !== undefined) &&
      placesRequireAddress(nextPlaces) &&
      nextAddresses.length === 0
    ) {
      return NextResponse.json({ error: "address_required" }, { status: 400 });
    }
    if (
      nextPlaces.includes("home_visit") &&
      (servicePlaces !== undefined ||
        homeVisitTravelNoteEn !== undefined ||
        homeVisitTravelNoteUk !== undefined) &&
      !hasHomeVisitTravelNotes(nextNoteEn, nextNoteUk)
    ) {
      return NextResponse.json(
        { error: "home_visit_travel_note_required" },
        { status: 400 },
      );
    }
    if (servicePlaces !== undefined) {
      data.servicePlaces = serializeServicePlaces(nextPlaces);
    }

    if (name !== undefined && !current?.slug) {
      data.slug = await allocateUniqueSlug(buildSlugBase([name, current?.name]), {
        excludeUserId: gate.userId,
      });
    }

    // Changing the masseur phone (shown to signed-in clients) clears Telegram phone confirmation (#135).
    const nextPhone = normalizePhoneForCompare(phone);
    const prevPhone = normalizePhoneForCompare(current?.phone);
    if (nextPhone !== prevPhone) {
      data.phoneConfirmedAt = null;
    }

    const result = await prisma.$transaction(async (tx) => {
      let cutoffRaised = false;
      if (settings?.ok && slots?.ok) {
        await lockMasseurBookings(tx, gate.userId);
        const currentSettings = await tx.user.findUniqueOrThrow({
          where: { id: gate.userId },
          select: { bookingLeadHours: true, cancelCutoffHours: true, reminderHours: true },
        });
        const resolved = resolveBookingSettings(currentSettings);
        const applied = applyBookingSettingsUpdate({
          currentLead: resolved.bookingLeadHours,
          currentCutoff: resolved.cancelCutoffHours,
          nextLead: settings.data.bookingLeadHours as BookingLeadHours,
          nextCutoff: settings.data.cancelCutoffHours as CancelCutoffHours,
        });
        if (!applied.ok) throw new DashboardSaveError(applied.error);
        data.bookingLeadHours = applied.bookingLeadHours;
        data.cancelCutoffHours = applied.cancelCutoffHours;
        data.reminderHours = settings.data.reminderHours;
        cutoffRaised = applied.cutoffRaised;
        await applyMasseurSlotChangesInTransaction(tx, gate.userId, current?.timezone ?? timezone, slots.data.changes);
      }
      if (addresses !== undefined) {
        await tx.masseurAddress.deleteMany({ where: { userId: gate.userId } });
        if (nextAddresses.length > 0) {
          await tx.masseurAddress.createMany({
            data: nextAddresses.map((text, sortOrder) => ({
              userId: gate.userId,
              text,
              sortOrder,
            })),
          });
        }
      }
      const user = await tx.user.update({
        where: { id: gate.userId },
        data,
        select: profileSelect,
      });
      return { user, cutoffRaised };
    }, { timeout: 20_000 });
    const { user, cutoffRaised } = result;

    const { revalidatePublicMasseurPaths } = await import(
      "@/lib/seo/revalidate-public-masseur"
    );
    revalidatePublicMasseurPaths(user.slug);

    return NextResponse.json({
      user: toProfileResponse(user, locale),
      ...(combined ? { cutoffRaised } : {}),
    });
  } catch (error) {
    if (error instanceof AvailabilityChangeError) {
      return NextResponse.json({ error: error.code, start: error.start }, { status: 409 });
    }
    if (error instanceof DashboardSaveError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    logRouteError("masseur/profile", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}

export async function POST(request: Request) {
  return withSafeRoute("POST /api/masseur/profile", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;

  const limited = await enforceMasseurProfileWriteLimit(request, gate.userId);
  if (limited) return limited;

  try {
    const formData = await request.formData();
    const file = formData.get("photo");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "missing_file" }, { status: 400 });
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "too_large" }, { status: 400 });
    }

    const { user, previousUrl, preferredLocale } = await withTrackedAccountUpload(
      { folder: "masseurs", userId: gate.userId, portal: "masseur", file },
      async (tx, uploaded) => {
        const current = await tx.user.findUniqueOrThrow({ where: { id: gate.userId }, select: { image: true, imageStorage: true, preferredLocale: true } });
        const user = await tx.user.update({
          where: { id: gate.userId }, data: { image: uploaded.url, imageStorage: uploaded.storage }, select: profileSelect,
        });
        if (current.image) await enqueueAccountFileDeletions(tx, [{
          ownerId: gate.userId, url: current.image, storage: accountUploadStorage(current.image, current.imageStorage),
        }]);
        return { user, previousUrl: current.image, preferredLocale: current.preferredLocale };
      },
    );
    if (previousUrl) await processAccountFileDeletions({ ownerId: gate.userId, urls: [previousUrl] }).catch(() => undefined);

    const { revalidatePublicMasseurPaths } = await import(
      "@/lib/seo/revalidate-public-masseur"
    );
    revalidatePublicMasseurPaths(user.slug);

    const locale = preferredLocale === "uk" ? "uk" : "en";
    return NextResponse.json({ user: toProfileResponse(user, locale) });
  } catch (error) {
    if (error instanceof AccountUploadUnavailableError) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    if (error instanceof ImageProcessError) {
      return NextResponse.json({ error: error.code }, { status: 400 });
    }
    logRouteError("masseur/profile", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}

export async function DELETE(request: Request) {
  return withSafeRoute("DELETE /api/masseur/profile", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;

  const limited = await enforceMasseurProfileWriteLimit(request, gate.userId);
  if (limited) return limited;

  try {
    const result = await prisma.$transaction(async tx => {
      await lockNotificationPrivacy(tx);
      const current = await tx.user.findUnique({
        where: { id: gate.userId }, select: { image: true, imageStorage: true, preferredLocale: true, deletedAt: true, blockedAt: true },
      });
      if (!current || current.deletedAt || current.blockedAt) return null;
      const user = await tx.user.update({ where: { id: gate.userId }, data: { image: null, imageStorage: null }, select: profileSelect });
      if (current.image) await enqueueAccountFileDeletions(tx, [{
        ownerId: gate.userId, url: current.image, storage: accountUploadStorage(current.image, current.imageStorage),
      }]);
      return { user, previousUrl: current.image, preferredLocale: current.preferredLocale };
    });
    if (!result) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    if (result.previousUrl) await processAccountFileDeletions({ ownerId: gate.userId, urls: [result.previousUrl] }).catch(() => undefined);

    const { revalidatePublicMasseurPaths } = await import(
      "@/lib/seo/revalidate-public-masseur"
    );
    revalidatePublicMasseurPaths(result.user.slug);

    const locale = result.preferredLocale === "uk" ? "uk" : "en";
    return NextResponse.json({ user: toProfileResponse(result.user, locale) });
  } catch (error) {
    logRouteError("masseur/profile", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
