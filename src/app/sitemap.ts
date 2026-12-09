import type { MetadataRoute } from "next";
import { localizeMarketingPath } from "@/lib/i18n/routing";
import { listPublicMasseurPages } from "@/lib/public-masseur-profile";
import { publicMasseurPath } from "@/lib/seo/masseur-metadata";
import {
	buildPublicSiteUrl,
	resolvePublicSiteOrigin,
} from "@/lib/seo/site-origin";

/** Request-time origin (SITE_URL / AUTH_URL) — avoid build-time host freeze. */
export const dynamic = "force-dynamic";

const LOCALES = ["uk", "en"] as const;

/**
 * Indexable public URLs (#203 / #272): marketing and legal pages in both
 * languages, and public masseur cards (uk unprefixed, en under `/en`).
 * Portals and logins are excluded.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
	const origin = resolvePublicSiteOrigin();
	if (!origin.ok) {
		return [];
	}

	const lastModified = new Date();
	const fixed = (
		[
			{ path: "/", priority: 1, changeFrequency: "weekly" as const },
			{ path: "/about", priority: 0.6, changeFrequency: "monthly" as const },
			{ path: "/privacy", priority: 0.5, changeFrequency: "monthly" as const },
			{ path: "/terms", priority: 0.5, changeFrequency: "monthly" as const },
		] as const
	).flatMap(({ path, priority, changeFrequency }) =>
		LOCALES.map((locale) => ({
			url: buildPublicSiteUrl(
				origin.origin,
				localizeMarketingPath(path, locale),
			),
			lastModified,
			changeFrequency,
			priority,
		})),
	);

	const masseurs = (await listPublicMasseurPages()).flatMap(
		({ slug, updatedAt }) =>
			LOCALES.map((locale) => ({
				url: buildPublicSiteUrl(
					origin.origin,
					publicMasseurPath(slug, locale),
				),
				lastModified: updatedAt,
				changeFrequency: "weekly" as const,
				priority: 0.6,
			})),
	);

	return [...fixed, ...masseurs];
}
