import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { requirePortalUser } from "@/lib/portal-session.server";
import { createTelegramLinkToken } from "@/lib/telegram/link";
import { telegramConfigured } from "@/lib/telegram/config";

export async function POST() {
  return withSafeRoute("POST /api/telegram/link", async () => {
  const gate = await requirePortalUser();
  if (!gate.ok) return gate.response;

  if (!telegramConfigured()) {
    return NextResponse.json(
      { error: "telegram_not_configured" },
      { status: 503 },
    );
  }

  const created = await createTelegramLinkToken(gate.userId);
  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: 503 });
  }

  return NextResponse.json({
    url: created.url,
    expiresAt: created.expiresAt.toISOString(),
  });
  });
}
