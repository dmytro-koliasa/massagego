import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { createPortalCookies } from "@/auth/portal-config";
import {
  DEFAULT_LOCALE,
  internalLocalePath,
  isNonMarketingPath,
  isPrefixedLocale,
} from "@/lib/i18n/routing";
import {
  isPortalLoginPath,
  portalHomePath,
  type Portal,
} from "@/lib/portals";
import { portalContinuePath } from "@/lib/safe-internal-path";

async function readPortalToken(req: NextRequest, portal: Portal) {
  return getToken({
    req,
    secret: process.env.AUTH_SECRET,
    cookieName: createPortalCookies(portal).sessionToken.name,
  });
}

/**
 * Edge/Node proxy (#272 + portal auth gates).
 * Marketing: rewrite unprefixed URLs to `/uk/...`, 301 `/uk/...` away, pass `/en/...`.
 * Portals: require the matching session cookie.
 */
export async function proxy(request: NextRequest) {
  return withSafeRoute("proxy", async () => {
  const path = request.nextUrl.pathname;

  if (
    isPortalLoginPath(path, "masseur") ||
    isPortalLoginPath(path, "client") ||
    isPortalLoginPath(path, "admin")
  ) {
    return NextResponse.next();
  }

  if (
    path.startsWith("/masseur/dashboard") ||
    path === "/masseur/preview" ||
    path.startsWith("/masseur/notifications")
  ) {
    const token = await readPortalToken(request, "masseur");
    if (!token?.sub || token.portal !== "masseur") {
      const loginUrl = new URL(portalHomePath("masseur"), request.url);
      loginUrl.searchParams.set(
        "next",
        portalContinuePath(path, request.nextUrl.search),
      );
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (
    path.startsWith("/client/dashboard") ||
    path.startsWith("/client/notifications") ||
    path.startsWith("/client/masseur") ||
    /^\/client\/[^/]+/.test(path)
  ) {
    const token = await readPortalToken(request, "client");
    if (!token?.sub || token.portal !== "client") {
      const loginUrl = new URL(portalHomePath("client"), request.url);
      loginUrl.searchParams.set(
        "next",
        portalContinuePath(path, request.nextUrl.search),
      );
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (path === "/admin" || path.startsWith("/admin/")) {
    const token = await readPortalToken(request, "admin");
    if (!token?.sub || token.portal !== "admin") {
      const loginUrl = new URL(portalHomePath("admin"), request.url);
      loginUrl.searchParams.set(
        "next",
        portalContinuePath(path, request.nextUrl.search),
      );
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (isNonMarketingPath(path)) {
    return NextResponse.next();
  }

  // Legacy / mistaken `/uk` prefix → canonical unprefixed URL.
  if (path === "/uk" || path.startsWith("/uk/")) {
    const url = request.nextUrl.clone();
    url.pathname = path === "/uk" ? "/" : path.slice("/uk".length) || "/";
    return NextResponse.redirect(url, 301);
  }

  if (path === "/en" || path.startsWith("/en/")) {
    const maybe = path.slice(1).split("/")[0] ?? "";
    if (isPrefixedLocale(maybe)) {
      return NextResponse.next();
    }
  }

  if (
    path === `/${DEFAULT_LOCALE}` ||
    path.startsWith(`/${DEFAULT_LOCALE}/`)
  ) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = internalLocalePath(path, DEFAULT_LOCALE);
  return NextResponse.rewrite(url);
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\..*$).*)"],
};
