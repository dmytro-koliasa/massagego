import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { revalidatePublicMasseurPaths } from "@/lib/seo/revalidate-public-masseur";

/**
 * Test-only cache bust for Playwright after direct Prisma visibility edits.
 * Disabled unless E2E_REVALIDATE_SECRET is set (CI / local e2e).
 */
export async function POST(request: Request) {
  return withSafeRoute("POST /api/e2e/revalidate-public-masseur", async () => {
  const expected = process.env.E2E_REVALIDATE_SECRET?.trim();
  if (!expected) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const secret = request.headers.get("x-e2e-revalidate-secret");
  if (secret !== expected) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as {
    slug?: unknown;
  } | null;
  const slug = typeof body?.slug === "string" ? body.slug.trim() : "";
  if (!slug) {
    return NextResponse.json({ error: "invalid_slug" }, { status: 400 });
  }

  revalidatePublicMasseurPaths(slug);
  return NextResponse.json({ ok: true });
  });
}
