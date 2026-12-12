"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { useLanguage } from "@/components/language-provider";
import { initialsFromName } from "@/lib/initials";
import { LanguageSwitcher } from "@/components/language-switcher";
import { MassageGoLogo } from "@/components/massagego-logo";
import { Preloader } from "@/components/preloader";
import { ThemeToggle } from "@/components/theme-toggle";
import { useTheme } from "@/components/theme-provider";
import type { Portal } from "@/lib/portals";
import {
  isPortalLoginPath,
  portalDefaultCallback,
  portalHomePath,
} from "@/lib/portals";
import { DESKTOP_MEDIA_QUERY } from "@/lib/breakpoints";
import { isMasseurPortalPath } from "@/lib/i18n/routing";
import { shouldSkipImageOptimization } from "@/lib/upload-url";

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

function resolvePortal(pathname: string | null): Portal {
  if (pathname?.startsWith("/client")) return "client";
  if (pathname?.startsWith("/admin")) return "admin";
  return "masseur";
}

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
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex h-11 items-center rounded-lg border px-2.5 text-sm font-medium tracking-[0.02em] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:px-3 ${
        onDark
          ? active
            ? "border-white/40 bg-white/16 text-white"
            : "border-white/20 bg-white/10 text-white/72 hover:bg-white/16 hover:text-white"
          : active
            ? "border-accent bg-accent-soft text-foreground"
            : "border-surface-border bg-accent-soft text-muted hover:border-accent hover:text-foreground"
      }`}
    >
      {label}
    </Link>
  );
}

export function SiteHeader() {
  const { t, locale } = useLanguage();
  const { theme } = useTheme();
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const portal = resolvePortal(pathname);
  const isHome = pathname === "/";
  const homeOnDark = isHome && theme === "dark";
  const onAdminSurface = pathname?.startsWith("/admin") ?? false;
  // Marketing chrome: no Admin; home relies on hero CTAs for portal entry (#190).
  // ≤991px: burger drawer holds roles + lang/theme/account; desktop from 992px (`nav:`).
  const showPortalNav = !isHome;
  const showAdminNav = onAdminSurface;
  // SessionProvider remounts per portal (`key={portal}`); on login pages that
  // briefly yields status "loading" and flashed an empty accent skeleton (#161).
  const onLoginPage =
    isPortalLoginPath(pathname, "client") ||
    isPortalLoginPath(pathname, "masseur") ||
    isPortalLoginPath(pathname, "admin");
  const [signingOut, setSigningOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [menusPathname, setMenusPathname] = useState(pathname);
  // Close overlays on route change during render (avoid setState-in-effect).
  if (menusPathname !== pathname) {
    setMenusPathname(pathname);
    setMenuOpen(false);
    setAccountOpen(false);
  }
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const accountMenuId = useId();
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
      if (window.matchMedia(DESKTOP_MEDIA_QUERY).matches) setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!accountOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccountOpen(false);
    };
    const onPointerDown = (event: MouseEvent | PointerEvent) => {
      const root = accountMenuRef.current;
      if (root && !root.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [accountOpen]);

  const signOutTarget = pathname.startsWith("/client")
    ? portalHomePath("client")
    : pathname.startsWith("/admin")
      ? portalHomePath("admin")
      : pathname.startsWith("/masseur")
        ? portalHomePath("masseur")
        : "/";

  const portalLabel =
    portal === "client"
      ? t.headerPortalClient
      : portal === "admin"
        ? t.headerPortalAdmin
        : t.headerPortalMasseur;
  const displayName =
    session?.user?.name?.trim() ||
    session?.user?.email?.trim() ||
    t.masseurFallbackName;

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await signOut({ callbackUrl: signOutTarget });
  }

  const tone = homeOnDark ? "onDark" : "default";
  const showAccountChrome = !isHome && !onLoginPage;

  return (
    <>
      <header
        className={`sticky top-0 z-50 border-b backdrop-blur-xl ${
          homeOnDark
            ? "border-[rgba(240,171,252,0.18)] bg-[rgba(5,5,10,0.42)] text-white"
            : isHome
              ? "border-[var(--landing-border)] bg-[color-mix(in_srgb,var(--landing-bg)_55%,transparent)] text-[var(--landing-fg)]"
              : "border-surface-border bg-background/80 text-foreground"
        }`}
      >
        <div className="mx-auto flex min-h-[4.25rem] w-full max-w-page items-center gap-x-4 px-[15px] nav:h-[4.25rem] nav:gap-x-6">
          <Link
            href="/"
            className={`inline-flex min-h-11 shrink-0 items-center transition hover:opacity-80 ${
              homeOnDark
                ? "text-white"
                : isHome
                  ? "text-[var(--landing-title)]"
                  : "text-foreground"
            }`}
          >
            <MassageGoLogo className="h-[1.35rem] w-auto sm:h-[1.65rem]" />
          </Link>

          {showPortalNav ? (
            <nav
              aria-label={t.roleGroupLabel}
              className="hidden items-center gap-1 sm:gap-2 nav:flex"
            >
              <HeaderNavLink
                href={portalDefaultCallback("masseur")}
                label={t.masseurTitle}
                active={isMasseurPortalPath(pathname)}
                onDark={homeOnDark}
              />
              <HeaderNavLink
                href={portalDefaultCallback("client")}
                label={t.clientTitle}
                active={pathname.startsWith("/client")}
                onDark={homeOnDark}
              />
              {showAdminNav ? (
                <HeaderNavLink
                  href={portalDefaultCallback("admin")}
                  label={t.adminTitle}
                  active={pathname.startsWith("/admin")}
                  onDark={homeOnDark}
                />
              ) : null}
            </nav>
          ) : null}

          <div className="ml-auto hidden shrink-0 items-center gap-1.5 sm:gap-3 nav:flex">
            <LanguageSwitcher tone={tone} />
            <ThemeToggle tone={tone} />

            {showAccountChrome ? (
              status === "loading" ? (
                <span className="h-11 w-28 animate-pulse rounded-lg bg-accent-soft" />
              ) : session?.user ? (
                <div className="relative" ref={accountMenuRef}>
                  <button
                    type="button"
                    aria-expanded={accountOpen}
                    aria-controls={accountMenuId}
                    aria-haspopup="menu"
                    title={`${displayName} · ${portalLabel}`}
                    onClick={() => setAccountOpen((open) => !open)}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg py-1 pl-1.5 pr-1 transition hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:gap-2.5 sm:pl-2"
                  >
                    <span className="sr-only">{t.headerAccountMenu}</span>
                    <span className="hidden max-w-[9rem] truncate text-sm font-medium tracking-[0.01em] text-foreground nav:inline">
                      {displayName}
                    </span>
                    <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-surface-border bg-accent-soft">
                      {session.user.image ? (
                        <Image
                          key={session.user.image}
                          src={session.user.image}
                          alt=""
                          fill
                          sizes="44px"
                          className="object-cover"
                          unoptimized={shouldSkipImageOptimization(
                            session.user.image,
                          )}
                        />
                      ) : (
                        <span
                          className="flex h-full w-full items-center justify-center text-xs font-semibold tracking-[0.04em] text-foreground"
                          aria-hidden
                        >
                          {initialsFromName(
                            session.user.name?.trim() || session.user.email,
                          )}
                        </span>
                      )}
                    </span>
                  </button>

                  {accountOpen ? (
                    <div
                      id={accountMenuId}
                      role="menu"
                      className="absolute top-[calc(100%+0.35rem)] right-0 z-[60] min-w-[12.5rem] rounded-lg border border-surface-border bg-background py-1.5 shadow-lg"
                    >
                      <Link
                        role="menuitem"
                        href={portalDefaultCallback(portal)}
                        onClick={() => setAccountOpen(false)}
                        className="block px-3.5 py-2 text-left text-sm text-foreground transition hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]"
                      >
                        {t.headerGoToCabinet}
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountOpen(false);
                          void handleSignOut();
                        }}
                        disabled={signingOut}
                        className="block w-full cursor-pointer px-3.5 py-2 text-left text-sm text-muted transition hover:bg-accent-soft hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {t.dashboardSignOut}
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null
            ) : null}
          </div>

          <button
            type="button"
            className={`ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] nav:hidden ${
              menuOpen ? "pointer-events-none opacity-0" : ""
            } ${
              homeOnDark
                ? "border-white/20 bg-white/10 text-white hover:bg-white/16"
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
      </header>

      {/*
        Drawer outside the blurred header so `position: fixed` uses the
        viewport (backdrop-filter on the header otherwise traps it).
      */}
      <div
        className={`fixed inset-0 z-[85] bg-black/40 transition-opacity duration-300 nav:hidden ${
          menuOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
        aria-hidden={!menuOpen}
        onClick={() => setMenuOpen(false)}
      />
      <aside
        id={panelId}
        className={`fixed top-0 right-0 z-[90] flex h-dvh w-full max-w-[375px] flex-col border-l border-surface-border bg-background px-[15px] pt-[15px] pb-6 text-foreground shadow-xl transition-transform duration-300 ease-out nav:hidden ${
          menuOpen ? "translate-x-0" : "translate-x-full"
        }`}
        aria-hidden={!menuOpen}
        inert={!menuOpen ? true : undefined}
      >
        <div className="flex min-h-11 w-full items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center justify-start gap-3">
            <LanguageSwitcher tone="default" />
            <ThemeToggle tone="default" />
          </div>
          <button
            type="button"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-surface-border bg-accent-soft text-foreground transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            aria-label={locale === "uk" ? "Закрити меню" : "Close menu"}
            onClick={() => setMenuOpen(false)}
          >
            <MenuIcon open />
          </button>
        </div>

        {showAccountChrome && session?.user ? (
          <div className="mt-6 border-b border-surface-border pb-4">
            <div className="flex items-center gap-3">
              <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-surface-border bg-accent-soft">
                {session.user.image ? (
                  <Image
                    key={session.user.image}
                    src={session.user.image}
                    alt=""
                    fill
                    sizes="44px"
                    className="object-cover"
                    unoptimized={shouldSkipImageOptimization(
                      session.user.image,
                    )}
                  />
                ) : (
                  <span
                    className="flex h-full w-full items-center justify-center text-xs font-semibold tracking-[0.04em] text-foreground"
                    aria-hidden
                  >
                    {initialsFromName(
                      session.user.name?.trim() || session.user.email,
                    )}
                  </span>
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {displayName}
                </p>
                <p className="mt-0.5 text-xs text-muted">{portalLabel}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-1">
              <Link
                href={portalDefaultCallback(portal)}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-2 py-2 text-sm text-foreground transition hover:bg-accent-soft"
              >
                {t.headerGoToCabinet}
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void handleSignOut();
                }}
                disabled={signingOut}
                className="rounded-lg px-2 py-2 text-left text-sm text-muted transition hover:bg-accent-soft hover:text-foreground disabled:opacity-60"
              >
                {t.dashboardSignOut}
              </button>
            </div>
          </div>
        ) : null}

        {showPortalNav ? (
          <nav
            aria-label={t.roleGroupLabel}
            className="mt-[23px] flex flex-col gap-[13px]"
          >
            <HeaderNavLink
              href={portalDefaultCallback("masseur")}
              label={t.masseurTitle}
              active={isMasseurPortalPath(pathname)}
              onDark={false}
            />
            <HeaderNavLink
              href={portalDefaultCallback("client")}
              label={t.clientTitle}
              active={pathname.startsWith("/client")}
              onDark={false}
            />
            {showAdminNav ? (
              <HeaderNavLink
                href={portalDefaultCallback("admin")}
                label={t.adminTitle}
                active={pathname.startsWith("/admin")}
                onDark={false}
              />
            ) : null}
          </nav>
        ) : null}
      </aside>

      {signingOut ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background">
          <Preloader label={t.authPleaseWait} />
        </div>
      ) : null}
    </>
  );
}
