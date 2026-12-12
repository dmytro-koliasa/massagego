import "server-only";

import { listedMasseurWhere } from "@/lib/masseur-catalog";
import { prisma } from "@/lib/prisma";
import { parseSocialLinks, type SocialLink } from "@/lib/social-links";

/**
 * Full social URLs for a publicly listed masseur (#310).
 * Call only after a signed-in client session is verified — never embed in guest HTML.
 */
export async function getPublicMasseurSocialLinks(
  slug: string,
): Promise<SocialLink[] | null> {
  const trimmed = slug.trim();
  if (!trimmed) return null;

  const user = await prisma.user.findFirst({
    where: {
      AND: [
        { portal: "masseur", slug: trimmed, publicProfileEnabled: true },
        listedMasseurWhere,
      ],
    },
    select: { socialLinks: true },
  });
  if (!user) return null;
  return parseSocialLinks(user.socialLinks);
}
