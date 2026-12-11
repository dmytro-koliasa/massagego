import type { Metadata } from "next";
import { dictionaries, type Locale } from "@/lib/i18n";
import {
	DEFAULT_LOCALE,
	hreflangLanguages,
	localizeMarketingPath,
	readLocaleCookie,
} from "@/lib/i18n/routing";
import type { PublicPortal } from "@/lib/portals";
import {
	buildPublicSiteUrl,
	resolvePublicSiteOrigin,
} from "@/lib/seo/site-origin";

export type PublicPath = "/" | "/about" | "/privacy" | "/terms";

export { readLocaleCookie };

const pages = {
	"/": {
		en: {
			title: "MassageGo — Massage for masseurs and clients",
			description:
				"A calm place for masseurs and clients to meet. Sign in as a masseur for your personal page, or continue as a client.",
		},
		uk: {
			title: "MassageGo — масаж для масажистів і клієнтів",
			description:
				"Спокійне місце, де зустрічаються масажисти та клієнти — оберіть свій шлях, щоб почати.",
		},
	},
	"/about": {
		en: {
			title: "About us — MassageGo",
			description:
				"Who MassageGo is, how booking works for clients and masseurs, and how to contact support.",
		},
		uk: {
			title: "Про нас — MassageGo",
			description:
				"Хто такий MassageGo, як працює запис для клієнтів і масажистів, і як зв’язатися з підтримкою.",
		},
	},
	"/privacy": {
		en: {
			title: "Privacy Policy — MassageGo",
			description:
				"How MassageGo collects and uses personal data for accounts, bookings, and notifications.",
		},
		uk: {
			title: "Політика конфіденційності — MassageGo",
			description:
				"Як MassageGo збирає та використовує персональні дані для акаунтів, бронювань і сповіщень.",
		},
	},
	"/terms": {
		en: {
			title: "Terms of Service — MassageGo",
			description:
				"Terms for using MassageGo as a masseur or client, including accounts, bookings, and notifications.",
		},
		uk: {
			title: "Умови використання — MassageGo",
			description:
				"Умови користування MassageGo для масажистів і клієнтів: акаунти, бронювання та сповіщення.",
		},
	},
} as const;

export const SITE_NAME = "MassageGo";

/** Social preview image (#211): the home hero already served from `public/`. */
const SOCIAL_IMAGE = {
	path: "/media/hero.jpg",
	width: 1600,
	height: 1067,
	alt: {
		en: "A massage therapist pouring oil during a session",
		uk: "Масажист наливає олію під час сеансу",
	},
} as const;

const openGraphLocales = { en: "en_US", uk: "uk_UA" } as const;

export function publicPageCopy(path: PublicPath, locale: Locale) {
	return pages[path][locale];
}

/** Fallback metadata when a layout has no route override (#272: Ukrainian default). */
export function rootMetadata(): Metadata {
	const home = pages["/"][DEFAULT_LOCALE];
	const origin = resolvePublicSiteOrigin();
	return {
		...(origin.ok ? { metadataBase: new URL(origin.origin) } : {}),
		title: home.title,
		description: home.description,
		robots: { index: true, follow: true },
	};
}

function absolutizeLanguages(
	origin: string | null,
	languages: Record<string, string>,
): Record<string, string> {
	if (!origin) return languages;
	return Object.fromEntries(
		Object.entries(languages).map(([key, path]) => [
			key,
			buildPublicSiteUrl(origin, path),
		]),
	);
}

export function publicPageMetadata(
	path: PublicPath,
	locale: Locale,
): Metadata {
	const copy = publicPageCopy(path, locale);
	const origin = resolvePublicSiteOrigin();
	const localizedPath = localizeMarketingPath(path, locale);
	const canonical = origin.ok
		? buildPublicSiteUrl(origin.origin, localizedPath)
		: localizedPath;
	const languages = absolutizeLanguages(
		origin.ok ? origin.origin : null,
		hreflangLanguages(path),
	);
	// Social images must be absolute; without a configured origin, omit them.
	const images = origin.ok
		? [
				{
					url: buildPublicSiteUrl(origin.origin, SOCIAL_IMAGE.path),
					width: SOCIAL_IMAGE.width,
					height: SOCIAL_IMAGE.height,
					alt: SOCIAL_IMAGE.alt[locale],
				},
			]
		: undefined;

	return {
		title: copy.title,
		description: copy.description,
		alternates: { canonical, languages },
		openGraph: {
			type: "website",
			siteName: SITE_NAME,
			title: copy.title,
			description: copy.description,
			locale: openGraphLocales[locale],
			...(origin.ok ? { url: canonical } : {}),
			...(images ? { images } : {}),
		},
		twitter: {
			card: images ? "summary_large_image" : "summary",
			title: copy.title,
			description: copy.description,
			...(images ? { images } : {}),
		},
		robots: { index: true, follow: true },
	};
}

/** Auth / portal surfaces: discoverable for noindex, never in sitemap. */
export const portalRobots: Metadata["robots"] = {
	index: false,
	follow: false,
	nocache: true,
	googleBot: {
		index: false,
		follow: false,
		noimageindex: true,
	},
};

/** Tab title for `/client|masseur/notifications` (localized page + role + brand). */
export function portalNotificationsMetadata(
	portal: PublicPortal,
	locale: Locale,
): Metadata {
	const t = dictionaries[locale];
	const role =
		portal === "client" ? t.headerPortalClient : t.headerPortalMasseur;
	return {
		title: `${t.notifPageTitle} — ${role} — ${SITE_NAME}`,
		robots: portalRobots,
	};
}
