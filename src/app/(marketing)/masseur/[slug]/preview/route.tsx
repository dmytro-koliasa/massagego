import { initialsFromName } from "@/lib/initials";
import { getPublicMasseurProfile } from "@/lib/public-masseur-profile";
import { initialsPreviewImage } from "@/lib/seo/initials-preview";

/**
 * Link-preview image for a public masseur page without a photo (#235). Only a
 * visible page has one; anything else is a 404 like the page itself.
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/masseur/[slug]/preview">,
) {
  const { slug } = await context.params;
  const profile = await getPublicMasseurProfile(slug);
  if (!profile) return new Response(null, { status: 404 });

  // Ukrainian first: the page metadata is Ukrainian for everyone (decision 9.1).
  const name = profile.nameUk?.trim() || profile.nameEn?.trim() || "";
  return initialsPreviewImage(initialsFromName(name));
}
