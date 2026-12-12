import type { NextAuthConfig } from "next-auth";
import type { Portal } from "@/lib/portals";
import {
  isPortalLoginPath,
  portalAuthBasePath,
  portalHomePath,
} from "@/lib/portals";
import { portalContinuePath } from "@/lib/safe-internal-path";

const useSecureCookies = process.env.NODE_ENV === "production";

function cookieName(portal: Portal, name: string) {
  const prefix = useSecureCookies ? "__Secure-" : "";
  return `${prefix}authjs.${portal}.${name}`;
}

function cookieOptions(httpOnly = true) {
  return {
    httpOnly,
    sameSite: "lax" as const,
    path: "/",
    secure: useSecureCookies,
  };
}

export function createPortalCookies(portal: Portal) {
  return {
    sessionToken: {
      name: cookieName(portal, "session-token"),
      options: cookieOptions(true),
    },
    callbackUrl: {
      name: cookieName(portal, "callback-url"),
      options: cookieOptions(false),
    },
    csrfToken: {
      name: cookieName(portal, "csrf-token"),
      options: cookieOptions(true),
    },
    pkceCodeVerifier: {
      name: cookieName(portal, "pkce-code-verifier"),
      options: {
        ...cookieOptions(true),
        maxAge: 60 * 15,
      },
    },
    state: {
      name: cookieName(portal, "state"),
      options: {
        ...cookieOptions(true),
        maxAge: 60 * 15,
      },
    },
    nonce: {
      name: cookieName(portal, "nonce"),
      options: cookieOptions(true),
    },
  };
}

export function createPortalAuthConfig(portal: Portal): NextAuthConfig {
  return {
    basePath: portalAuthBasePath(portal),
    pages: {
      signIn: portalHomePath(portal),
      error: portalHomePath(portal),
    },
    cookies: createPortalCookies(portal),
    providers: [],
    trustHost: true,
    session: { strategy: "jwt" },
    callbacks: {
      authorized({ auth, request }) {
        const isLoggedIn = Boolean(auth?.user);
        const path = request.nextUrl.pathname;

        if (isPortalLoginPath(path, portal)) {
          return true;
        }

        if (portal === "masseur" && path.startsWith("/masseur/dashboard")) {
          if (isLoggedIn) return true;
          const loginUrl = new URL(portalHomePath("masseur"), request.nextUrl);
          loginUrl.searchParams.set(
            "next",
            portalContinuePath(path, request.nextUrl.search),
          );
          return Response.redirect(loginUrl);
        }

        if (
          portal === "client" &&
          (path.startsWith("/client/dashboard") ||
            path.startsWith("/client/notifications") ||
            path.startsWith("/client/masseur") ||
            /^\/client\/[^/]+/.test(path))
        ) {
          if (isLoggedIn) return true;
          const loginUrl = new URL(portalHomePath("client"), request.nextUrl);
          loginUrl.searchParams.set(
            "next",
            portalContinuePath(path, request.nextUrl.search),
          );
          return Response.redirect(loginUrl);
        }

        if (
          portal === "admin" &&
          (path === "/admin" || path.startsWith("/admin/")) &&
          !isPortalLoginPath(path, "admin")
        ) {
          if (isLoggedIn) return true;
          const loginUrl = new URL(portalHomePath("admin"), request.nextUrl);
          loginUrl.searchParams.set(
            "next",
            portalContinuePath(path, request.nextUrl.search),
          );
          return Response.redirect(loginUrl);
        }

        return true;
      },
    },
  };
}
