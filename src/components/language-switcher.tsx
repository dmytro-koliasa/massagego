"use client";

import { useRouter, usePathname } from "next/navigation";
import {
	persistLanguagePreference,
	useLanguage,
} from "@/components/language-provider";
import { SegmentedControl } from "@/components/segmented-control";
import type { Locale } from "@/lib/i18n";
import { pairedMarketingPath } from "@/lib/i18n/routing";

type Tone = "default" | "onDark";
type Mode = "cookie" | "url";

export function LanguageSwitcher({
	tone = "default",
	mode = "cookie",
}: {
	tone?: Tone;
	mode?: Mode;
}) {
	const { locale, setLocale, t } = useLanguage();
	const router = useRouter();
	const pathname = usePathname() || "/";

	function select(next: Locale) {
		if (mode === "url") {
			persistLanguagePreference(next);
			const href = pairedMarketingPath(pathname, next);
			if (href !== pathname) {
				router.push(href);
			}
			return;
		}
		setLocale(next);
		// Tab titles are rendered on the server from the locale cookie.
		router.refresh();
	}

	return (
		<SegmentedControl
			ariaLabel={t.languageLabel}
			tone={tone}
			value={locale}
			onChange={select}
			options={[
				{ value: "uk", label: t.ukrainian },
				{ value: "en", label: t.english },
			]}
		/>
	);
}
