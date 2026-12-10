import {
  anonymisedEmailFor,
  formatDeletedUserLabel,
} from "@/lib/deleted-user";
import { displayPersonName } from "@/lib/person-name";

export type NotificationPartyUser = {
  name?: string | null;
  nameEn?: string | null;
  nameUk?: string | null;
  email?: string | null;
  deletedAt?: Date | null;
  id?: string;
};

/**
 * Name shown in notification payloads. Deleted / anonymised accounts never
 * fall through to `deleted:<id>@invalid.local` (#131). Person name is
 * canonical `name` only (#315).
 */
export function notificationPartyName(
  user: NotificationPartyUser | null | undefined,
  locale: "en" | "uk",
): string {
  if (!user || user.deletedAt) {
    return formatDeletedUserLabel(locale);
  }

  const email = user.email?.trim() || "";
  if (
    email.endsWith("@invalid.local") ||
    (user.id != null && email === anonymisedEmailFor(user.id))
  ) {
    return formatDeletedUserLabel(locale);
  }

  const fromName = displayPersonName(user, locale);
  if (fromName !== formatDeletedUserLabel(locale)) return fromName;
  return email || "User";
}
