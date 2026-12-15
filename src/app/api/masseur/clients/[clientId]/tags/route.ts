import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { clientTagsFromInput } from "@/lib/client-feedback";
import {
  ClientTagError,
  readClientTags,
  writeClientTags,
} from "@/lib/client-feedback.server";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { parseWithSchema } from "@/lib/validation";
import { z } from "@/lib/validation/zod";

type Params = { params: Promise<{ clientId: string }> };

const putSchema = z.object({
  tags: z.array(z.string().max(40)).max(8),
});

async function limit(request: Request, userId: string) {
  return enforceIpAccountRateLimit({
    request,
    userId,
    ipScope: "client-tag:ip",
    accountScope: "client-tag:account",
    ip: RATE_LIMITS.profileWriteIp,
    account: RATE_LIMITS.profileWriteAccount,
    locale: resolveRequestLocale(request),
  });
}

export async function GET(_request: Request, { params }: Params) {
  return withSafeRoute("GET /api/masseur/clients/[clientId]/tags", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;
  const { clientId } = await params;
  try {
    const tags = await readClientTags(gate.userId, clientId);
    if (!tags) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ tags });
  } catch (error) {
    logRouteError("GET /api/masseur/clients/[clientId]/tags", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}

export async function PUT(request: Request, { params }: Params) {
  return withSafeRoute("PUT /api/masseur/clients/[clientId]/tags", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;
  const limited = await limit(request, gate.userId);
  if (limited) return limited;

  const { clientId } = await params;
  const parsed = parseWithSchema(putSchema, await request.json().catch(() => null));
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const tags = clientTagsFromInput(parsed.data.tags);
  if (!tags.ok) {
    return NextResponse.json({ error: "invalid_tags" }, { status: 400 });
  }

  try {
    const saved = await writeClientTags({
      masseurId: gate.userId,
      clientId,
      tags: tags.tags,
    });
    return NextResponse.json({ tags: saved });
  } catch (error) {
    if (error instanceof ClientTagError) {
      return NextResponse.json({ error: error.code }, { status: 404 });
    }
    logRouteError("PUT /api/masseur/clients/[clientId]/tags", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
