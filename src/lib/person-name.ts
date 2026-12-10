import {
  DELETED_USER_NAME_KEY,
  formatDeletedUserLabel,
} from "@/lib/deleted-user";

export type PersonNameFields = {
  name?: string | null;
  nameEn?: string | null;
  nameUk?: string | null;
  deletedAt?: Date | string | null;
};

/**
 * One-shot backfill into `User.name` (#315 Decision 3).
 * Pure so unit tests cover priority without the DB.
 */
export function canonicalizePersonName(fields: {
  name?: string | null;
  nameEn?: string | null;
  nameUk?: string | null;
}): string | null {
  const existing = fields.name?.trim() || "";
  if (existing) return existing;

  const uk = fields.nameUk?.trim() || "";
  const en = fields.nameEn?.trim() || "";

  if (uk && !en) return uk;
  if (en && !uk) return en;
  if (uk && en) return uk === en ? uk : uk;
  return null;
}

/**
 * Canonical person display name (#315). Ignores UI locale / En/Uk pair.
 */
export function displayPersonName(
  user: PersonNameFields | null | undefined,
  locale: "en" | "uk" = "en",
): string {
  if (!user || user.deletedAt) {
    return formatDeletedUserLabel(locale);
  }
  const name = user.name?.trim() || "";
  if (name) return name;
  // Legacy rows before backfill: still resolve via canonicalize.
  return canonicalizePersonName(user) || formatDeletedUserLabel(locale);
}

/** Name stamped onto reviews at write time (#315 / reviews). */
export function storedPersonName(user: PersonNameFields): string {
  if (user.deletedAt) return DELETED_USER_NAME_KEY;
  return (
    user.name?.trim() ||
    canonicalizePersonName(user) ||
    DELETED_USER_NAME_KEY
  );
}
