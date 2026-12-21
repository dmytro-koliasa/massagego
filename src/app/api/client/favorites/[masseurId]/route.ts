import { NextResponse } from "next/server";
import { requireClientSession } from "@/lib/client-session.server";
import { FavoriteError, addFavorite, removeFavorite } from "@/lib/favorites";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import { withSafeRoute } from "@/lib/http/safe-route";
import { RATE_LIMITS } from "@/lib/rate-limit";

type Params = { params: Promise<{ masseurId: string }> };

const STATUS = { forbidden: 403, not_found: 404, limit_reached: 409 } as const;

async function handle(
  request: Request,
  { params }: Params,
  action: "add" | "remove",
) {
  const route = `${action === "add" ? "PUT" : "DELETE"} /api/client/favorites/[masseurId]`;
  {
    const gate = await requireClientSession();
    if (!gate.ok) return gate.response;

    const limited = await enforceIpAccountRateLimit({
      request,
      userId: gate.userId,
      ipScope: "favorite-write:ip",
      accountScope: "favorite-write:account",
      ip: RATE_LIMITS.favoriteWriteIp,
      account: RATE_LIMITS.favoriteWriteAccount,
      locale: resolveRequestLocale(request),
    });
    if (limited) return limited;

    const masseurId = (await params).masseurId.trim();
    if (!masseurId || masseurId.length > 64) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    try {
      const options = { clientUserId: gate.userId, masseurId };
      const result =
        action === "add"
          ? await addFavorite(options)
          : await removeFavorite(options);
      return NextResponse.json(result);
    } catch (error) {
      if (error instanceof FavoriteError) {
        return NextResponse.json(
          { error: error.code },
          { status: STATUS[error.code] },
        );
      }
      logRouteError(route, error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  }
}

export async function PUT(request: Request, context: Params) {
  return withSafeRoute("PUT /api/client/favorites/[masseurId]", () =>
    handle(request, context, "add"),
  );
}

export async function DELETE(request: Request, context: Params) {
  return withSafeRoute("DELETE /api/client/favorites/[masseurId]", () =>
    handle(request, context, "remove"),
  );
}
