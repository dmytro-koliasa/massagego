import {
  DELETED_USER_NAME_KEY,
  formatDeletedUserLabel,
} from "@/lib/deleted-user";

export type PersonNameFields = {
  name?: string | null;
  deletedAt?: Date | string | null;
};

/**
 * Canonical person display name (#315). Ignores UI locale.
 */
export function displayPersonName(
  user: PersonNameFields | null | undefined,
  locale: "en" | "uk" = "en",
): string {
  if (!user || user.deletedAt) {
    return formatDeletedUserLabel(locale);
  }
  return user.name?.trim() || formatDeletedUserLabel(locale);
}

/** Name stamped onto reviews at write time (#315 / reviews). */
export function storedPersonName(user: PersonNameFields): string {
  if (user.deletedAt) return DELETED_USER_NAME_KEY;
  return user.name?.trim() || DELETED_USER_NAME_KEY;
}
