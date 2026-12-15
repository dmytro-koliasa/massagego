import { NextResponse } from "next/server";
import { ReviewWriteError } from "@/lib/reviews/writes";

export function reviewWriteResponse(error: unknown): NextResponse | null {
  if (!(error instanceof ReviewWriteError)) return null;
  const status =
    error.code === "review_cap" || error.code === "reply_exists" || error.code === "review_under_complaint"
      ? 409
      : error.code === "not_found"
        ? 404
        : 403;
  return NextResponse.json({ error: error.code }, { status });
}
