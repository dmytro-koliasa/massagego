import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { reviewWriteResponse } from "@/lib/reviews/http";
import { plainReviewText } from "@/lib/reviews/text";
import {
  createMasseurReply,
  deleteMasseurReply,
  updateMasseurReply,
} from "@/lib/reviews/writes";
import { parseWithSchema } from "@/lib/validation";
import { z } from "@/lib/validation/zod";

type Params = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  body: z.string().max(2000),
});

async function limit(request: Request, userId: string) {
  return enforceIpAccountRateLimit({
    request,
    userId,
    ipScope: "review-write:ip",
    accountScope: "review-write:account",
    ip: RATE_LIMITS.profileWriteIp,
    account: RATE_LIMITS.profileWriteAccount,
    locale: resolveRequestLocale(request),
  });
}

export async function POST(request: Request, { params }: Params) {
  return withSafeRoute("POST /api/masseur/reviews/[id]/reply", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;
  const limited = await limit(request, gate.userId);
  if (limited) return limited;
  const { id } = await params;
  const parsed = parseWithSchema(bodySchema, await request.json().catch(() => null));
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const text = plainReviewText(parsed.data.body, { required: true });
  if (!text.ok) {
    return NextResponse.json({ error: text.error }, { status: 400 });
  }
  try {
    const list = await createMasseurReply({
      masseurId: gate.userId,
      reviewId: id,
      body: text.text,
    });
    return NextResponse.json({ list });
  } catch (error) {
    const mapped = reviewWriteResponse(error);
    if (mapped) return mapped;
    logRouteError("POST /api/masseur/reviews/[id]/reply", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}

export async function PATCH(request: Request, { params }: Params) {
  return withSafeRoute("PATCH /api/masseur/reviews/[id]/reply", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;
  const limited = await limit(request, gate.userId);
  if (limited) return limited;
  const { id } = await params;
  const parsed = parseWithSchema(bodySchema, await request.json().catch(() => null));
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const text = plainReviewText(parsed.data.body, { required: true });
  if (!text.ok) {
    return NextResponse.json({ error: text.error }, { status: 400 });
  }
  try {
    const list = await updateMasseurReply({
      masseurId: gate.userId,
      reviewId: id,
      body: text.text,
    });
    return NextResponse.json({ list });
  } catch (error) {
    const mapped = reviewWriteResponse(error);
    if (mapped) return mapped;
    logRouteError("PATCH /api/masseur/reviews/[id]/reply", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}

export async function DELETE(request: Request, { params }: Params) {
  return withSafeRoute("DELETE /api/masseur/reviews/[id]/reply", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;
  const limited = await limit(request, gate.userId);
  if (limited) return limited;
  const { id } = await params;
  try {
    const list = await deleteMasseurReply({
      masseurId: gate.userId,
      reviewId: id,
    });
    return NextResponse.json({ list });
  } catch (error) {
    const mapped = reviewWriteResponse(error);
    if (mapped) return mapped;
    logRouteError("DELETE /api/masseur/reviews/[id]/reply", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
