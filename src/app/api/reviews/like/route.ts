import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import { requirePortalUser } from "@/lib/portal-session.server";
import { RATE_LIMITS } from "@/lib/rate-limit";
import {
  ReviewLikeError,
  toggleReplyLike,
  toggleReviewLike,
} from "@/lib/reviews/likes";
import { parseWithSchema } from "@/lib/validation";
import { z } from "@/lib/validation/zod";

const bodySchema = z.object({
  kind: z.enum(["review", "reply"]),
  id: z.string().trim().min(1).max(64),
});

export async function POST(request: Request) {
  return withSafeRoute("POST /api/reviews/like", async () => {
  const gate = await requirePortalUser();
  if (!gate.ok) return gate.response;

  const limited = await enforceIpAccountRateLimit({
    request,
    userId: gate.userId,
    ipScope: "review-like:ip",
    accountScope: "review-like:account",
    ip: RATE_LIMITS.profileWriteIp,
    account: RATE_LIMITS.profileWriteAccount,
    locale: resolveRequestLocale(request),
  });
  if (limited) return limited;

  const parsed = parseWithSchema(bodySchema, await request.json().catch(() => null));
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const result =
      parsed.data.kind === "review"
        ? await toggleReviewLike({
            userId: gate.userId,
            reviewId: parsed.data.id,
          })
        : await toggleReplyLike({
            userId: gate.userId,
            replyId: parsed.data.id,
          });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ReviewLikeError) {
      const status =
        error.code === "not_found"
          ? 404
          : error.code === "own_content"
            ? 403
            : 403;
      return NextResponse.json({ error: error.code }, { status });
    }
    logRouteError("POST /api/reviews/like", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
