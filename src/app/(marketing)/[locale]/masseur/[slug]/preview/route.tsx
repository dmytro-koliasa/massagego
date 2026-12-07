import { initialsFromName } from "@/lib/initials";
import { isLocale } from "@/lib/i18n/routing";
import { getPublicMasseurProfile } from "@/lib/public-masseur-profile";
import { initialsPreviewImage } from "@/lib/seo/initials-preview";

/**
 * Link-preview image for a public masseur page without a photo (#235 / #272).
 * Only a visible page has one; anything else is a 404 like the page itself.
 */
export async function GET(
  _request: Request,
  context: {
    params: Promise<{ locale: string; slug: string }>;
  },
) {
  const { locale, slug } = await context.params;
  if (!isLocale(locale)) return new Response(null, { status: 404 });

  const profile = await getPublicMasseurProfile(slug);
  if (!profile) return new Response(null, { status: 404 });

  const name =
    (locale === "uk"
      ? profile.nameUk?.trim() || profile.nameEn?.trim()
      : profile.nameEn?.trim() || profile.nameUk?.trim()) || "";
  return initialsPreviewImage(initialsFromName(name));
}
