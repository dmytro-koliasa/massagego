import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { deleteAccountUpload } from "@/lib/uploads";

export type AccountFileToDelete = {
  ownerId: string;
  url: string;
  storage: "local" | "blob" | null;
};

/** Persist the intent in the same transaction as account anonymisation. */
export async function enqueueAccountFileDeletions(
  tx: Pick<Prisma.TransactionClient, "accountFileDeletionTask">,
  files: AccountFileToDelete[],
): Promise<void> {
  if (!files.length) return;
  await tx.accountFileDeletionTask.createMany({
    data: files,
    skipDuplicates: true,
  });
}

/** Idempotent: retain failures and unknown provenance for later review. */
export async function processAccountFileDeletions(options?: {
  ownerId?: string;
  urls?: string[];
  now?: Date;
  limit?: number;
}): Promise<{ deleted: number; pending: number }> {
  const now = options?.now ?? new Date();
  const urls = options?.urls;
  if (urls && urls.length === 0) return { deleted: 0, pending: 0 };
  const where = { ...(urls ? { url: { in: urls } } : {}), ...(options?.ownerId ? { ownerId: options.ownerId } : {}) };
  const tasks = await prisma.accountFileDeletionTask.findMany({
    where: { ...where, nextAttemptAt: { lte: now }, storage: { not: null } },
    orderBy: { nextAttemptAt: "asc" },
    take: Math.min(Math.max(options?.limit ?? 100, 1), 500),
  });

  let deleted = 0;
  for (const task of tasks) {
    try {
      await deleteAccountUpload(task.url, task.storage, task.ownerId);
      const removed = await prisma.accountFileDeletionTask.deleteMany({ where: { id: task.id } });
      deleted += removed.count;
    } catch {
      const minutes = Math.min(60, 2 ** Math.min(task.attemptCount, 6));
      await prisma.accountFileDeletionTask.updateMany({
        where: { id: task.id },
        data: {
          attemptCount: { increment: 1 },
          nextAttemptAt: new Date(now.getTime() + minutes * 60_000),
        },
      });
    }
  }
  const pending = await prisma.accountFileDeletionTask.count({ where });
  return { deleted, pending };
}
