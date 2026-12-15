import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { authorizeClientPhoto } from "@/lib/client-photo-access";
import { logRouteError } from "@/lib/http/route-error";
import { openClientPhoto } from "@/lib/uploads";

type RouteContext = {
  params: Promise<{ filename: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  return withSafeRoute("GET /api/uploads/clients/[filename]", async () => {
  const { filename } = await context.params;

  try {
    const access = await authorizeClientPhoto(filename);
    if (!access.ok) {
      return new NextResponse(null, { status: access.status });
    }

    const photo = await openClientPhoto(filename);
    if (!photo) {
      return new NextResponse(null, { status: 404 });
    }

    const body =
      photo.body instanceof Uint8Array
        ? new Blob([Uint8Array.from(photo.body)])
        : photo.body;
    return new NextResponse(body, {
      headers: {
        "Content-Type": photo.contentType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    logRouteError("uploads/clients", error);
    return new NextResponse(null, { status: 500 });
  }
  });
}
