import { redirect } from "next/navigation";
import { auth as adminAuth } from "@/auth/admin";
import { auth as clientAuth } from "@/auth/client";
import { auth as masseurAuth } from "@/auth/masseur";
import type { Portal } from "@/lib/portals";
import { userHasPortal } from "@/lib/portals.server";
import { resolveSafePortalCallback } from "@/lib/safe-internal-path";

function firstSearchParam(
  value: string | string[] | undefined,
): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

function portalAuth(portal: Portal) {
  if (portal === "client") return clientAuth;
  if (portal === "masseur") return masseurAuth;
  return adminAuth;
}

/**
 * Logged-in visitors hitting a portal login URL skip the form (#332):
 * server redirect to `?next=` or the portal default destination.
 */
export async function redirectAuthenticatedPortalVisitor(
  portal: Portal,
  searchParams: Record<string, string | string[] | undefined>,
) {
  // A signed-in user must be able to open the password link sent from the account section.
  if (portal !== "admin" && firstSearchParam(searchParams.resetToken)) return;

  const session = await portalAuth(portal)();
  if (!session?.user?.id || session.user.portal !== portal) return;

  if (portal === "admin" && session.user.adminMfaScope !== "full") {
    if (session.user.adminMfaScope === "enroll" || session.user.adminMfaScope === "recovery") redirect("/admin/mfa");
    return;
  }

  if (portal !== "admin") {
    const allowed = await userHasPortal(session.user.id, portal);
    if (!allowed) return;
  }

  redirect(
    resolveSafePortalCallback(portal, firstSearchParam(searchParams.next)),
  );
}
