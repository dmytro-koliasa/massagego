import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { createAndSendVerificationLink } from "@/lib/email/verification";
import type { Locale } from "@/lib/i18n";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { requirePortalUser } from "@/lib/portal-session.server";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limit";

export async function POST(request: Request) {
  return withSafeRoute("POST /api/auth/verify-email/resend", async () => {
  const gate = await requirePortalUser();
  if (!gate.ok) return gate.response;

  const limited = await enforceIpAccountRateLimit({
    request,
    userId: gate.userId,
    ipScope: "verify-email-resend:ip",
    accountScope: "verify-email-resend:account",
    ip: RATE_LIMITS.verifyEmailResend,
    account: RATE_LIMITS.verifyEmailResend,
    locale: resolveRequestLocale(request),
  });
  if (limited) return limited;

  const user = await prisma.user.findUnique({
    where: { id: gate.userId },
    select: {
      email: true,
      emailVerified: true,
      preferredLocale: true,
      portal: true,
    },
  });
  if (!user || user.portal !== gate.portal) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (user.emailVerified) {
    return NextResponse.json({ error: "already_verified" }, { status: 400 });
  }

  const locale = (user.preferredLocale === "uk" ? "uk" : "en") as Locale;
  const result = await createAndSendVerificationLink({
    userId: gate.userId,
    email: user.email,
    locale,
  }).catch(() => ({ ok: false, error: "send_failed", retryAfterSec: undefined }) as const);

  if (!result.ok) {
    const status =
      result.error === "resend_too_soon" || result.error === "resend_limit"
        ? 429
        : 400;
    return NextResponse.json(
      { error: status === 429 ? "rate_limited" : "send_failed", retryAfterSec: result.retryAfterSec },
      { status },
    );
  }

  return NextResponse.json({ ok: true, retryAfterSec: 60 });
  });
}
