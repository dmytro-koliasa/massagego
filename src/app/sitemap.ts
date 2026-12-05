import type { MetadataRoute } from "next";
import { listPublicMasseurPages } from "@/lib/public-masseur-profile";
import { publicMasseurPath } from "@/lib/seo/masseur-metadata";
import {
	buildPublicSiteUrl,
	resolvePublicSiteOrigin,
} from "@/lib/seo/site-origin";

/** Request-time origin (SITE_URL / AUTH_URL) — avoid build-time host freeze. */
export const dynamic = "force-dynamic";

/**
 * Indexable public URLs only (#203): marketing and legal pages, and the public
 * masseur cards whose owners switched them on and whose profile is complete
 * (#235). Portals and logins are excluded.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
	const origin = resolvePublicSiteOrigin();
	if (!origin.ok) {
		return [];
	}

	const lastModified = new Date();
	const pages = (
		[
			{ path: "/", priority: 1, changeFrequency: "weekly" as const },
			{ path: "/privacy", priority: 0.5, changeFrequency: "monthly" as const },
			{ path: "/terms", priority: 0.5, changeFrequency: "monthly" as const },
		] as const
	).map(({ path, priority, changeFrequency }) => ({
		url: buildPublicSiteUrl(origin.origin, path),
		lastModified,
		changeFrequency,
		priority,
	}));

	const masseurs = (await listPublicMasseurPages()).map(({ slug, updatedAt }) => ({
		url: buildPublicSiteUrl(origin.origin, publicMasseurPath(slug)),
		lastModified: updatedAt,
		changeFrequency: "weekly" as const,
		priority: 0.6,
	}));

	return [...pages, ...masseurs];
}
