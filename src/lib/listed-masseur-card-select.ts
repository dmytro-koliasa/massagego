import type { Prisma } from "@/generated/prisma/client";

/**
 * Fields a stranger may see on a public card (#235, #340).
 * Phone, street address, email, and the account id are not in this select.
 */
export const listedCardSelect = {
  slug: true,
  name: true,
  image: true,
  descriptionEn: true,
  descriptionUk: true,
  massageTypes: true,
  city: true,
  cityNameEn: true,
  cityNameUk: true,
  yearsOfExperience: true,
  acceptsChildren: true,
  servicePlaces: true,
  professionLabels: true,
  communicationLanguages: true,
  socialLinks: true,
  galleryImages: {
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, url: true, width: true, height: true },
  },
} satisfies Prisma.UserSelect;

/**
 * Same card, plus what a signed-in client needs to book (#336).
 * Only the client booking page uses this select.
 */
export const bookableMasseurSelect = {
  ...listedCardSelect,
  id: true,
  phone: true,
  timezone: true,
  bookingLeadHours: true,
  homeVisitMinHours: true,
  homeVisitTravelNoteEn: true,
  homeVisitTravelNoteUk: true,
  addresses: {
    orderBy: { sortOrder: "asc" },
    select: { text: true },
  },
} satisfies Prisma.UserSelect;
