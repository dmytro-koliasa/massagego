import { SITE_NAME } from "@/lib/seo/public-metadata";
import {
	buildPublicSiteUrl,
	resolvePublicSiteOrigin,
	type SiteOriginEnv,
} from "@/lib/seo/site-origin";

/**
 * Site-level structured data for public pages (#211).
 * Name and URL only: no addresses, prices, reviews or personal data.
 * Returns null when no public origin is configured.
 */
export function siteJsonLd(env: SiteOriginEnv = process.env) {
	const origin = resolvePublicSiteOrigin(env);
	if (!origin.ok) return null;

	const url = buildPublicSiteUrl(origin.origin, "/");
	const organizationId = `${url}#organization`;

	return {
		"@context": "https://schema.org",
		"@graph": [
			{ "@type": "Organization", "@id": organizationId, name: SITE_NAME, url },
			{
				"@type": "WebSite",
				"@id": `${url}#website`,
				name: SITE_NAME,
				url,
				publisher: { "@id": organizationId },
			},
		],
	};
}

/** Escape `<` so a value cannot close the surrounding script element. */
export function serializeJsonLd(data: unknown): string {
	return JSON.stringify(data).replace(/</g, "\\u003c");
}
