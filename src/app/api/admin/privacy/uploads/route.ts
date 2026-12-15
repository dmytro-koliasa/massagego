import { withSafeRoute } from "@/lib/http/safe-route";
﻿import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-session.server";
import { writeAdminAuditLog } from "@/lib/admin-audit";
import { enqueueAccountFileDeletions } from "@/lib/account-file-cleanup";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
import { prisma } from "@/lib/prisma";

const schema = z.object({ id: z.string().cuid(), verifiedStopped: z.literal(true) }).strict();
export async function GET() {
  return withSafeRoute("GET /api/admin/privacy/uploads", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const rows = await prisma.accountUploadAttempt.findMany({
    select: { id: true, userId: true, folder: true, filename: true, storage: true, status: true, createdAt: true },
    orderBy: { createdAt: "asc" }, take: 200,
  });
  return NextResponse.json({ rows });
  });
}
export async function PATCH(request: Request) {
  return withSafeRoute("PATCH /api/admin/privacy/uploads", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const updated = await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    const attempt = await tx.accountUploadAttempt.findUnique({ where: { id: parsed.data.id } });
    if (!attempt || !["clients", "masseurs", "gallery"].includes(attempt.folder) ||
      !new RegExp(`^${attempt.userId}-[a-f0-9]{16}\\.(jpg|png)$`).test(attempt.filename) ||
      !/^[a-zA-Z0-9]+$/.test(attempt.userId)) return false;
    const user = await tx.user.findUnique({ where: { id: attempt.userId }, select: { image: true, galleryImages: { select: { url: true } } } });
    const attached = user && [user.image, ...user.galleryImages.map(image => image.url)].some(url => url?.endsWith(`/${attempt.filename}`));
    if (!attached) {
      const url = attempt.folder === "clients" ? `/api/uploads/clients/${attempt.filename}`
        : attempt.storage === "local" ? `/uploads/${attempt.folder}/${attempt.filename}` : `blobkey:${attempt.folder}/${attempt.filename}`;
      await enqueueAccountFileDeletions(tx, [{ ownerId: attempt.userId, url, storage: attempt.storage }]);
    }
    await tx.accountUploadAttempt.delete({ where: { id: attempt.id } });
    await writeAdminAuditLog({ actorUserId: gate.userId, action: "privacy.upload_verified", meta: { attemptId: attempt.id, attached: Boolean(attached) } }, tx);
    return true;
  });
  return updated ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not_found_or_invalid" }, { status: 409 });
  });
}
