import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";

export async function GET() {
  return withSafeRoute("GET /api/auth/google-status", async () => {
  const googleConfigured =
    Boolean(process.env.AUTH_GOOGLE_ID?.trim()) &&
    Boolean(process.env.AUTH_GOOGLE_SECRET?.trim());

  return NextResponse.json({ googleConfigured });
  });
}
