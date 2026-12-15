import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { prisma } from "@/lib/prisma";
import { getOwnPublicProfileState } from "@/lib/public-profile-state";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { masseurPublicProfileSchema, parseWithSchema } from "@/lib/validation";

/** Public page switch (#235): only the masseur themself, never an admin or client. */
export async function GET() {
  return withSafeRoute("GET /api/masseur/public-profile", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;

  const state = await getOwnPublicProfileState(gate.userId);
  if (!state) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ state });
  });
}

export async function PATCH(request: Request) {
  return withSafeRoute("PATCH /api/masseur/public-profile", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;

  const limited = await enforceIpAccountRateLimit({
    request,
    userId: gate.userId,
    ipScope: "profile-write:ip",
    accountScope: "profile-write:account",
    ip: RATE_LIMITS.profileWriteIp,
    account: RATE_LIMITS.profileWriteAccount,
    locale: resolveRequestLocale(request),
  });
  if (limited) return limited;

  try {
    const body = await request.json().catch(() => null);
    const parsed = parseWithSchema(masseurPublicProfileSchema, body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id: gate.userId },
      data: { publicProfileEnabled: parsed.data.enabled },
      select: { id: true, slug: true },
    });

    const { revalidatePublicMasseurPaths } = await import(
      "@/lib/seo/revalidate-public-masseur"
    );
    revalidatePublicMasseurPaths(updated.slug);

    const state = await getOwnPublicProfileState(gate.userId);
    return NextResponse.json({ state });
  } catch (error) {
    logRouteError("masseur/public-profile", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
