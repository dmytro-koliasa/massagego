import { AppToaster } from "@/components/app-toaster";
import { NavigationPreloader } from "@/components/navigation-preloader";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeaderMarketing } from "@/components/site-header-marketing";
import { serializeJsonLd, siteJsonLd } from "@/lib/seo/json-ld";

/**
 * Public marketing/legal shell (#206): no AuthSessionProvider / next-auth client.
 */
export default function MarketingLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	const jsonLd = siteJsonLd();

	return (
		<>
			{jsonLd ? (
				<script
					type="application/ld+json"
					dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
				/>
			) : null}
			<NavigationPreloader />
			<SiteHeaderMarketing />
			{children}
			<SiteFooter />
			<AppToaster />
		</>
	);
}
