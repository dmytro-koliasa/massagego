import { NextResponse } from "next/server";
import { PASSWORD_RESET_IDENTIFIER_LIMIT, PASSWORD_RESET_IP_LIMIT } from "@/lib/auth/auth-rate-limit-policy";
import { mailPasswordLink } from "@/lib/email/password-reset";
import { localInboxAvailable } from "@/lib/email/sender";
import { isSyntheticClientEmail } from "@/lib/email/verification";
import { enforceIpAccountRateLimit, resolveRequestLocale } from "@/lib/http/rate-limit-response";
import { withSafeRoute } from "@/lib/http/safe-route";
import { requirePortalUser } from "@/lib/portal-session.server";
import { isPublicPortal, PORTAL_REQUEST_HEADER } from "@/lib/portals";
import { prisma } from "@/lib/prisma";

/** The signed-in account's own row; the portal must be named explicitly. */
async function loadAccount(request: Request) {
  if (!isPublicPortal(request.headers.get(PORTAL_REQUEST_HEADER))) {
    return { ok: false as const, response: NextResponse.json({ error: "ambiguous_portal" }, { status: 409 }) };
  }
  const gate = await requirePortalUser();
  if (!gate.ok) return { ok: false as const, response: gate.response };
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: gate.userId },
    select: {
      id: true, email: true, emailVerified: true, phone: true, phoneConfirmedAt: true, passwordHash: true,
      accounts: { where: { provider: "google" }, select: { provider: true } },
    },
  });
  const email = user.email && !isSyntheticClientEmail(user.email) ? user.email : null;
  return { ok: true as const, portal: gate.portal, user, email };
}

export async function GET(request: Request) {
  return withSafeRoute("GET /api/account/password-link", async () => {
    const account = await loadAccount(request);
    if (!account.ok) return account.response;
    const { user, email } = account;
    return NextResponse.json({
      hasPassword: Boolean(user.passwordHash),
      hasGoogle: user.accounts.length > 0,
      email,
      emailVerified: Boolean(email && user.emailVerified),
      phone: user.phone,
      phoneConfirmed: Boolean(user.phone && user.phoneConfirmedAt),
    }, { headers: { "Cache-Control": "no-store" } });
  });
}

/** Mail a password link to the account's own address; the request carries none. */
export async function POST(request: Request) {
  return withSafeRoute("POST /api/account/password-link", async () => {
    const account = await loadAccount(request);
    if (!account.ok) return account.response;
    const { user, email, portal } = account;
    const locale = resolveRequestLocale(request);
    const limited = await enforceIpAccountRateLimit({
      request,
      userId: user.id,
      ipScope: "password-link:ip",
      accountScope: "password-link:account",
      ip: PASSWORD_RESET_IP_LIMIT,
      account: PASSWORD_RESET_IDENTIFIER_LIMIT,
      locale,
    });
    if (limited) return limited;
    if (!user.passwordHash) return NextResponse.json({ error: "no_password" }, { status: 400 });
    if (!email) return NextResponse.json({ error: "no_email" }, { status: 400 });
    const sent = (await localInboxAvailable())
      && (await mailPasswordLink({ id: user.id, email, emailVerified: user.emailVerified }, portal, locale));
    return sent ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "send_failed" }, { status: 502 });
  });
}
