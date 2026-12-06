import { DELETED_USER_NAME_KEY } from "@/lib/deleted-user";

/**
 * Name copied onto a review or reply at write time.
 * Email is never used. A deleted account stores the shared label key.
 */
export function storedPersonName(user: {
  name?: string | null;
  nameEn?: string | null;
  nameUk?: string | null;
  preferredLocale?: string | null;
  deletedAt?: Date | null;
}): string {
  if (user.deletedAt) return DELETED_USER_NAME_KEY;
  const locale = user.preferredLocale === "uk" ? "uk" : "en";
  const localized =
    locale === "uk"
      ? user.nameUk?.trim() || user.nameEn?.trim()
      : user.nameEn?.trim() || user.nameUk?.trim();
  return localized || user.name?.trim() || DELETED_USER_NAME_KEY;
}
