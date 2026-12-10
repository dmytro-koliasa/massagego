"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useLanguage } from "@/components/language-provider";
import { MassageGoLogo } from "@/components/massagego-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { useTheme } from "@/components/theme-provider";
import { DESKTOP_MEDIA_QUERY } from "@/lib/breakpoints";
import { isMasseurPortalPath } from "@/lib/i18n/routing";

/**
 * Portal login entry from marketing chrome: full document navigation (#311 follow-up).
 * Soft `Link` to `/client/login` / `/masseur/login` can hang behind NavigationPreloader
 * while the portal route group compiles in dev.
 */
function HeaderNavLink({
	href,
	label,
	active,
	onDark,
}: {
	href: string;
	label: string;
	active: boolean;
	onDark: boolean;
}) {
	return (
		<a
			href={href}
			aria-current={active ? "page" : undefined}
			className={`inline-flex min-h-11 items-center rounded-lg px-2.5 py-2 text-[18px] font-bold tracking-[0.02em] transition sm:px-3 ${
				onDark
					? active
						? "bg-white/12 text-white"
						: "text-white/72 hover:bg-white/8 hover:text-white"
					: active
						? "bg-accent-soft text-foreground"
						: "text-muted hover:bg-accent-soft/70 hover:text-foreground"
			}`}
		>
			{label}
		</a>
	);
}

function MenuIcon({ open }: { open: boolean }) {
	return (
		<span className="relative block h-3.5 w-5" aria-hidden>
			<span
				className={`absolute left-0 block h-0.5 w-full rounded-full bg-current transition duration-300 ${
					open ? "top-1.5 rotate-45" : "top-0 rotate-0"
				}`}
			/>
			<span
				className={`absolute left-0 top-1.5 block h-0.5 w-full rounded-full bg-current transition duration-300 ${
					open ? "scale-x-0 opacity-0" : "scale-x-100 opacity-100"
				}`}
			/>
			<span
				className={`absolute left-0 block h-0.5 w-full rounded-full bg-current transition duration-300 ${
					open ? "top-1.5 -rotate-45" : "top-3 rotate-0"
				}`}
			/>
		</span>
	);
}

/**
 * Marketing chrome (#206): no next-auth / useSession.
 * Portal header with session UI remains `SiteHeader`.
 * Home relies on hero CTAs for portal entry (#190); privacy/terms/about keep login nav
 * via hard navigation (not soft Link) so portal login is not stuck behind the preloader.
 * ≤767px (Tailwind below `md`): centered logo + burger drawer (#306).
 */
export function SiteHeaderMarketing() {
	const { t, locale } = useLanguage();
	const { theme } = useTheme();
	const pathname = usePathname();
	const isHome = pathname === "/" || pathname === "/en";
	const homeOnDark = isHome && theme === "dark";
	const showPortalNav = !isHome;
	const [menuOpen, setMenuOpen] = useState(false);
	const [menuPathname, setMenuPathname] = useState(pathname);
	// Close burger on route change during render (avoid setState-in-effect).
	if (menuPathname !== pathname) {
		setMenuPathname(pathname);
		setMenuOpen(false);
	}
	const panelId = useId();
	const tone = homeOnDark ? "onDark" : "default";
	const menuLabel = menuOpen
		? locale === "uk"
			? "Закрити меню"
			: "Close menu"
		: locale === "uk"
			? "Відкрити меню"
			: "Open menu";

	useEffect(() => {
		if (!menuOpen) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") setMenuOpen(false);
		};
		const onResize = () => {
			if (window.matchMedia(DESKTOP_MEDIA_QUERY).matches) {
				setMenuOpen(false);
			}
		};
		window.addEventListener("keydown", onKey);
		window.addEventListener("resize", onResize);
		return () => {
			window.removeEventListener("keydown", onKey);
			window.removeEventListener("resize", onResize);
		};
	}, [menuOpen]);

	return (
		<>
			<header
				className={`sticky top-0 z-[70] border-b backdrop-blur-xl ${
					homeOnDark
						? "border-[rgba(240,171,252,0.18)] bg-[rgba(5,5,10,0.42)] text-white"
						: isHome
							? "border-[var(--landing-border)] bg-[color-mix(in_srgb,var(--landing-bg)_55%,transparent)] text-[var(--landing-fg)]"
							: "border-surface-border bg-background/80 text-foreground"
				}`}
			>
				{/*
				  ≤767: logo centered, burger top-right; height ≈ 20px + 2.75rem + 10px.
				  ≥768 (`md`): single row with language/theme inline; below lg portal may wrap (#236).
				*/}
				<div className="relative z-[80] mx-auto flex w-full max-w-page flex-col px-[15px] pt-5 pb-2.5 md:min-h-[4.25rem] md:flex-row md:flex-wrap md:items-center md:gap-x-4 md:py-0 lg:h-[4.25rem] lg:flex-nowrap lg:gap-x-6">
					<div className="relative flex min-h-11 w-full items-center justify-center md:contents">
						<Link
							href={pathname?.startsWith("/en") ? "/en" : "/"}
							className={`inline-flex shrink-0 items-center transition hover:opacity-80 ${
								menuOpen ? "pointer-events-none opacity-0" : ""
							} ${
								homeOnDark
									? "text-white"
									: isHome
										? "text-[var(--landing-title)]"
										: "text-foreground"
							}`}
						>
							<MassageGoLogo className="h-[1.35rem] w-auto md:h-[1.65rem]" />
						</Link>

						<button
							type="button"
							className={`absolute right-0 top-1/2 z-[80] flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] md:hidden ${
								menuOpen ? "pointer-events-none opacity-0" : ""
							} ${
								homeOnDark
									? "border-white/20 bg-white/10 text-white hover:bg-white/16"
									: isHome
										? "border-[var(--landing-border)] bg-[color-mix(in_srgb,var(--landing-bg)_40%,transparent)] text-[var(--landing-fg)] hover:border-[var(--landing-accent)]"
										: "border-surface-border bg-accent-soft text-foreground hover:border-accent"
							}`}
							aria-expanded={menuOpen}
							aria-controls={panelId}
							aria-label={menuLabel}
							onClick={() => setMenuOpen(true)}
						>
							<MenuIcon open={false} />
						</button>
					</div>

					{showPortalNav ? (
						<nav
							aria-label={t.roleGroupLabel}
							className="mt-1.5 hidden w-full flex-wrap items-center gap-1 sm:gap-2 md:flex md:w-auto"
						>
							<HeaderNavLink
								href="/masseur/login"
								label={t.masseurTitle}
								active={isMasseurPortalPath(pathname)}
								onDark={homeOnDark}
							/>
							<HeaderNavLink
								href="/client/login"
								label={t.clientTitle}
								active={pathname.startsWith("/client")}
								onDark={homeOnDark}
							/>
						</nav>
					) : null}

					<div className="ml-auto hidden shrink-0 items-center gap-3 md:flex">
						<LanguageSwitcher mode="url" tone={tone} />
						<ThemeToggle tone={tone} />
					</div>
				</div>
			</header>

			{/*
			  Drawer must sit outside the blurred header: `backdrop-filter`
			  makes `position: fixed` resolve against the header box, so the
			  panel was painting beside the viewport instead of sliding over it.
			*/}
			<div
				className={`fixed inset-0 z-[85] bg-black/40 transition-opacity duration-300 md:hidden ${
					menuOpen
						? "pointer-events-auto opacity-100"
						: "pointer-events-none opacity-0"
				}`}
				aria-hidden={!menuOpen}
				onClick={() => setMenuOpen(false)}
			/>
			<aside
				id={panelId}
				className={`fixed top-0 right-0 z-[90] flex h-dvh w-full max-w-[375px] flex-col border-l px-[15px] pt-[15px] pb-6 shadow-xl transition-transform duration-300 ease-out md:hidden ${
					menuOpen ? "translate-x-0" : "translate-x-full"
				} ${
					homeOnDark
						? "border-[rgba(240,171,252,0.18)] bg-[rgba(5,5,10,0.96)] text-white"
						: isHome
							? "border-[var(--landing-border)] bg-[var(--landing-bg)] text-[var(--landing-fg)]"
							: "border-surface-border bg-background text-foreground"
				}`}
				aria-hidden={!menuOpen}
				inert={!menuOpen ? true : undefined}
			>
				<div className="flex min-h-11 w-full items-center justify-between gap-3">
					<div className="flex min-w-0 flex-1 items-center justify-start gap-3">
						<LanguageSwitcher mode="url" tone={tone} />
						<ThemeToggle tone={tone} />
					</div>
					<button
						type="button"
						className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
							homeOnDark
								? "border-white/20 bg-white/10 text-white hover:bg-white/16"
								: isHome
									? "border-[var(--landing-border)] bg-[color-mix(in_srgb,var(--landing-bg)_40%,transparent)] text-[var(--landing-fg)] hover:border-[var(--landing-accent)]"
									: "border-surface-border bg-accent-soft text-foreground hover:border-accent"
						}`}
						aria-label={
							locale === "uk" ? "Закрити меню" : "Close menu"
						}
						onClick={() => setMenuOpen(false)}
					>
						<MenuIcon open />
					</button>
				</div>

				{showPortalNav ? (
					<nav
						aria-label={t.roleGroupLabel}
						className="mt-[31px] flex flex-col gap-[13px]"
					>
						<HeaderNavLink
							href="/masseur/login"
							label={t.masseurTitle}
							active={isMasseurPortalPath(pathname)}
							onDark={homeOnDark}
						/>
						<HeaderNavLink
							href="/client/login"
							label={t.clientTitle}
							active={pathname.startsWith("/client")}
							onDark={homeOnDark}
						/>
					</nav>
				) : null}
			</aside>
		</>
	);
}
