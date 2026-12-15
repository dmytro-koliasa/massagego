import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/http/route-error";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { prisma } from "@/lib/prisma";
import { accountUploadStorage } from "@/lib/uploads";
import { enqueueAccountFileDeletions, processAccountFileDeletions } from "@/lib/account-file-cleanup";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  return withSafeRoute("DELETE /api/masseur/gallery/[id]", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;

  const { id } = await context.params;

  try {
    const image = await prisma.$transaction(async tx => {
      await lockNotificationPrivacy(tx);
      const owner = await tx.user.findUnique({ where: { id: gate.userId }, select: { deletedAt: true, blockedAt: true } });
      if (!owner || owner.deletedAt || owner.blockedAt) return null;
      const image = await tx.galleryImage.findFirst({
        where: { id, masseurId: gate.userId }, select: { id: true, url: true },
      });
      if (!image) return null;
      await tx.galleryImage.delete({ where: { id: image.id } });
      await enqueueAccountFileDeletions(tx, [{ ownerId: gate.userId, url: image.url, storage: accountUploadStorage(image.url, null) }]);
      return image;
    });

    if (!image) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    await processAccountFileDeletions({ ownerId: gate.userId, urls: [image.url] }).catch(() => undefined);

    const masseur = await prisma.user.findUnique({
      where: { id: gate.userId },
      select: { slug: true },
    });
    const { revalidatePublicMasseurPaths } = await import(
      "@/lib/seo/revalidate-public-masseur"
    );
    revalidatePublicMasseurPaths(masseur?.slug);

    return NextResponse.json({ ok: true });
  } catch (error) {
    logRouteError("masseur/gallery/[id]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
