import { z } from "./zod";
import {
  BOOKING_LEAD_HOURS_OPTIONS,
  CANCEL_CUTOFF_HOURS_OPTIONS,
  REMINDER_HOURS_OPTIONS,
} from "@/lib/booking-constants";
import { HOME_VISIT_MIN_HOURS_OPTIONS } from "@/lib/home-visit-rules";
import { isMassageTypeValue } from "@/lib/massage-types";
import {
  isProfessionLabelId,
  PROFESSION_LABEL_IDS,
} from "@/lib/profession-labels";
import { isServicePlaceId, MAX_ADDRESSES } from "@/lib/service-places";
import {
  isCommunicationLanguageValue,
  MAX_COMMUNICATION_LANGUAGES,
} from "@/lib/communication-languages";
import {
  refineSocialLinksInput,
  SOCIAL_NETWORK_IDS,
} from "@/lib/social-links";
import {
  ADDRESS_MAX,
  canonicalCitySchema,
  DESCRIPTION_MAX,
  localeSchema,
  NAME_MAX,
  nullableText,
  phoneSchema,
  realEmailSchema,
  timeZoneSchema,
} from "@/lib/validation/common";

/** Omit to preserve the stored selection. Explicit selections require a language. */
const communicationLanguagesSchema = z
  .array(z.string())
  .min(1, { message: "communication_language_required" })
  .max(MAX_COMMUNICATION_LANGUAGES)
  .optional()
  .refine(
    (value) =>
      value === undefined ||
      value.every((item) => isCommunicationLanguageValue(item)),
    { message: "invalid_communication_language" },
  );

/** Omitted leaves stored links; [] clears all (#310). */
const socialLinksSchema = z
  .array(
    z.object({
      network: z.string(),
      url: z.string(),
    }),
  )
  .max(SOCIAL_NETWORK_IDS.length)
  .optional()
  .refine(
    (value) => value === undefined || refineSocialLinksInput(value),
    { message: "invalid_social_link" },
  );

const homeVisitMinHoursSchema = z
  .number()
  .int()
  .refine(
    (value) =>
      (HOME_VISIT_MIN_HOURS_OPTIONS as readonly number[]).includes(value),
    { message: "invalid_home_visit_min_hours" },
  );

const bookingLeadHoursSchema = z
  .number()
  .int()
  .refine(
    (value) => (BOOKING_LEAD_HOURS_OPTIONS as readonly number[]).includes(value),
    { message: "invalid_booking_lead_hours" },
  );

const cancelCutoffHoursSchema = z
  .number()
  .int()
  .refine(
    (value) =>
      (CANCEL_CUTOFF_HOURS_OPTIONS as readonly number[]).includes(value),
    { message: "invalid_cancel_cutoff_hours" },
  );

export const masseurProfileSchema = z
  .object({
    name: nullableText(NAME_MAX),
    descriptionEn: nullableText(DESCRIPTION_MAX),
    descriptionUk: nullableText(DESCRIPTION_MAX),
    /** Home-visit total block hours (#298). Omitted leaves the stored value. */
    homeVisitMinHours: homeVisitMinHoursSchema.optional(),
    /** Travel note pair (#298). Omitted leaves stored; empty clears to null. */
    homeVisitTravelNoteEn: nullableText(DESCRIPTION_MAX),
    homeVisitTravelNoteUk: nullableText(DESCRIPTION_MAX),
    city: canonicalCitySchema,
    /** Omitted leaves the stored place types (#282). */
    servicePlaces: z
      .array(z.string())
      .max(4)
      .optional()
      .refine(
        (value) =>
          value === undefined || value.every((item) => isServicePlaceId(item)),
        { message: "invalid_service_place" },
      ),
    /** Omitted leaves the stored address list. Empty lines are dropped later. */
    addresses: z
      .array(z.string().trim().max(ADDRESS_MAX))
      .max(MAX_ADDRESSES, { message: "too_many_addresses" })
      .optional(),
    phone: phoneSchema,
    timezone: timeZoneSchema,
    preferredLocale: localeSchema.optional(),
    massageTypes: z
      .array(z.string())
      .optional()
      .refine(
        (value) =>
          value === undefined ||
          value.every((item) => isMassageTypeValue(item)),
        { message: "invalid_massage_type" },
      ),
    /** Whole years, masseur-only (#278). Null clears the label; omitted leaves it. */
    yearsOfExperience: z
      .union([z.null(), z.number().int().min(0).max(60)])
      .optional(),
    /** Public "Accepts children" label (#279). Omitted leaves the stored flag. */
    acceptsChildren: z.boolean().optional(),
    /** Omitted leaves the stored professions (#285). An empty list is rejected in the route. */
    professionLabels: z
      .array(z.string())
      .max(PROFESSION_LABEL_IDS.length)
      .optional()
      .refine(
        (value) =>
          value === undefined ||
          value.every((item) => isProfessionLabelId(item)),
        { message: "invalid_profession_label" },
      ),
    communicationLanguages: communicationLanguagesSchema,
    /** Omitted leaves stored social links (#310). */
    socialLinks: socialLinksSchema,
  })
  .strict();

const reminderHoursSchema = z.union([
  z.null(),
  z
    .number()
    .int()
    .refine(
      (value) =>
        (REMINDER_HOURS_OPTIONS as readonly number[]).includes(value),
      { message: "invalid_reminder_hours" },
    ),
]);

/** Dedicated save for lead time / cancellation cutoff / reminder (BR-002/004/009). */
export const masseurBookingSettingsSchema = z.object({
  bookingLeadHours: bookingLeadHoursSchema,
  cancelCutoffHours: cancelCutoffHoursSchema,
  reminderHours: reminderHoursSchema,
});

/** Switch for the public page /masseur/<slug> (#235). */
export const masseurPublicProfileSchema = z.object({
  enabled: z.boolean(),
});

export const clientProfileSchema = z
  .object({
    name: nullableText(NAME_MAX),
    email: realEmailSchema.optional(),
    city: canonicalCitySchema.optional(),
    preferredLocale: localeSchema.optional(),
    communicationLanguages: communicationLanguagesSchema,
    /** Omitted leaves stored social links (#310). */
    socialLinks: socialLinksSchema,
  })
  .strict();

export type MasseurProfileInput = z.infer<typeof masseurProfileSchema>;
export type ClientProfileInput = z.infer<typeof clientProfileSchema>;
