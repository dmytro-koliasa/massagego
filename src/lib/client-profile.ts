import { cityDisplayName } from "@/lib/city";
import {
  parseCommunicationLanguages,
  type CommunicationLanguageValue,
} from "@/lib/communication-languages";
import type { Locale } from "@/lib/i18n";
import {
  parseSocialLinks,
  type SocialLink,
} from "@/lib/social-links";

/** Prisma select shared by GET/PATCH/POST/DELETE and the client dashboard page. */
export const CLIENT_PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  image: true,
  city: true,
  cityPlaceId: true,
  cityCountryCode: true,
  cityNameEn: true,
  cityNameUk: true,
  cityLat: true,
  cityLon: true,
  preferredLocale: true,
  communicationLanguages: true,
  socialLinks: true,
} as const;

export type ClientProfileRow = {
  id: string;
  name: string | null;
  email: string;
  emailVerified: Date | null;
  image: string | null;
  city: string | null;
  cityPlaceId: string | null;
  cityCountryCode: string | null;
  cityNameEn: string | null;
  cityNameUk: string | null;
  cityLat: number | null;
  cityLon: number | null;
  preferredLocale: string;
  communicationLanguages: string;
  socialLinks: string;
};

/** Serializable client profile for RSC → client and API responses. */
export type ClientProfile = {
  id: string;
  name: string | null;
  email: string;
  emailVerified: boolean;
  image: string | null;
  city: string | null;
  cityPlaceId: string | null;
  cityCountryCode: string | null;
  cityNameEn: string | null;
  cityNameUk: string | null;
  cityLat: number | null;
  cityLon: number | null;
  cityLabel: string | null;
  communicationLanguages: CommunicationLanguageValue[];
  socialLinks: SocialLink[];
  profileComplete: boolean;
};

export function toClientProfile(
  user: ClientProfileRow,
  displayLocale: Locale,
): ClientProfile {
  const {
    communicationLanguages: rawLanguages,
    socialLinks: rawSocialLinks,
    emailVerified,
    preferredLocale: _preferredLocale,
    ...rest
  } = user;
  return {
    ...rest,
    communicationLanguages: parseCommunicationLanguages(rawLanguages),
    socialLinks: parseSocialLinks(rawSocialLinks),
    cityLabel: cityDisplayName(user, displayLocale),
    profileComplete: Boolean(
      user.cityPlaceId?.trim() &&
        user.email &&
        !user.email.toLowerCase().endsWith("@client.local"),
    ),
    emailVerified: Boolean(emailVerified),
  };
}
