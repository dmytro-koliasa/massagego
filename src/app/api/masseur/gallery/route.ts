import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import {
  ImageProcessError,
  MAX_UPLOAD_BYTES,
} from "@/lib/image-process";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { AccountUploadUnavailableError, withTrackedAccountUpload } from "@/lib/account-upload";
import { enqueueAccountFileDeletions, processAccountFileDeletions } from "@/lib/account-file-cleanup";

const MAX_GALLERY_IMAGES = 3;

export async function GET() {
  return withSafeRoute("GET /api/masseur/gallery", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;

  const images = await prisma.galleryImage.findMany({
    where: { masseurId: gate.userId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      url: true,
      width: true,
      height: true,
      sortOrder: true,
    },
  });

  return NextResponse.json({ images });
  });
}

export async function POST(request: Request) {
  return withSafeRoute("POST /api/masseur/gallery", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;

  const limited = await enforceIpAccountRateLimit({
    request,
    userId: gate.userId,
    ipScope: "gallery-upload:ip",
    accountScope: "gallery-upload:account",
    ip: RATE_LIMITS.galleryUploadIp,
    account: RATE_LIMITS.galleryUploadAccount,
    locale: resolveRequestLocale(request),
  });
  if (limited) return limited;

  try {
    const count = await prisma.galleryImage.count({
      where: { masseurId: gate.userId },
    });
    if (count >= MAX_GALLERY_IMAGES) {
      return NextResponse.json({ error: "too_many" }, { status: 400 });
    }

    const formData = await request.formData();
    const file = formData.get("photo");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "missing_file" }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "too_large" }, { status: 400 });
    }

    const result = await withTrackedAccountUpload(
      { folder: "gallery", userId: gate.userId, portal: "masseur", file },
      async (tx, uploaded) => {
        const count = await tx.galleryImage.count({ where: { masseurId: gate.userId } });
        if (count >= MAX_GALLERY_IMAGES) {
          await enqueueAccountFileDeletions(tx, [{ ownerId: gate.userId, url: uploaded.url, storage: uploaded.storage }]);
          return { image: null, unusedUrl: uploaded.url };
        }
        const last = await tx.galleryImage.findFirst({
          where: { masseurId: gate.userId }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true },
        });
        const image = await tx.galleryImage.create({
          data: { masseurId: gate.userId, url: uploaded.url, width: uploaded.width, height: uploaded.height, sortOrder: (last?.sortOrder ?? -1) + 1 },
          select: { id: true, url: true, width: true, height: true, sortOrder: true },
        });
        return { image, unusedUrl: null };
      },
    );
    if (!result.image) {
      if (result.unusedUrl) await processAccountFileDeletions({ ownerId: gate.userId, urls: [result.unusedUrl] }).catch(() => undefined);
      return NextResponse.json({ error: "too_many" }, { status: 400 });
    }

    const masseur = await prisma.user.findUnique({
      where: { id: gate.userId },
      select: { slug: true },
    });
    const { revalidatePublicMasseurPaths } = await import(
      "@/lib/seo/revalidate-public-masseur"
    );
    revalidatePublicMasseurPaths(masseur?.slug);

    return NextResponse.json({ image: result.image });
  } catch (error) {
    if (error instanceof AccountUploadUnavailableError) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    if (error instanceof ImageProcessError) {
      return NextResponse.json({ error: error.code }, { status: 400 });
    }
    logRouteError("masseur/gallery", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
