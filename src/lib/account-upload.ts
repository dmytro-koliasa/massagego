import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
import { prisma } from "@/lib/prisma";
import { prepareAccountUpload, writePreparedUpload, type StoredUpload, type UploadFolder } from "@/lib/uploads";

export class AccountUploadUnavailableError extends Error {}

/** Persist an attempt before storage I/O; account deletion waits for its result. */
export async function withTrackedAccountUpload<T>(
  options: { userId: string; portal: "client" | "masseur"; folder: UploadFolder; file: File },
  commit: (tx: Prisma.TransactionClient, upload: StoredUpload) => Promise<T>,
): Promise<T> {
  const prepared = await prepareAccountUpload({ folder: options.folder, ownerId: options.userId, file: options.file });
  const attempt = await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    const rows = await tx.$queryRaw<{ deletedAt: Date | null; blockedAt: Date | null; portal: string }[]>`
      SELECT "deletedAt", "blockedAt", portal FROM "User" WHERE id = ${options.userId} FOR UPDATE
    `;
    const user = rows[0];
    if (!user || user.deletedAt || user.blockedAt || user.portal !== options.portal) throw new AccountUploadUnavailableError();
    return tx.accountUploadAttempt.create({ data: {
      userId: options.userId, folder: prepared.folder, filename: prepared.filename, storage: prepared.storage,
    }, select: { id: true } });
  });

  try {
    const upload = await writePreparedUpload(prepared);
    return await prisma.$transaction(async tx => {
      // Completion must be able to finish while deletion holds the barrier
      // and waits for already-started attempts. The attempt is removed in
      // the same transaction as the profile/gallery update.
      const rows = await tx.$queryRaw<{ deletedAt: Date | null; blockedAt: Date | null; portal: string }[]>`
        SELECT "deletedAt", "blockedAt", portal FROM "User" WHERE id = ${options.userId} FOR UPDATE
      `;
      const user = rows[0];
      if (!user || user.deletedAt || user.blockedAt || user.portal !== options.portal) throw new AccountUploadUnavailableError();
      const result = await commit(tx, upload);
      await tx.accountUploadAttempt.delete({ where: { id: attempt.id } });
      return result;
    });
  } catch (error) {
    // A lost storage or commit response is not evidence that no file exists.
    await prisma.accountUploadAttempt.updateMany({
      where: { id: attempt.id, status: "processing" },
      data: { status: "uncertain" },
    }).catch(() => undefined);
    throw error;
  }
}
