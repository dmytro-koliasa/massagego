import "server-only";
import { Prisma } from "@/generated/prisma/client";
import {
  cancelledBookingEligibleBefore,
  completedBookingEligibleBefore,
} from "@/lib/booking-cleanup-rules";
import { deleteExpiredInAppNotifications } from "@/lib/notifications/inbox";
import { deleteExpiredOutboxRows } from "@/lib/notifications/outbox-cleanup";
import { prisma } from "@/lib/prisma";
import { deleteExpiredRateLimitBuckets } from "@/lib/rate-limit";

export {
  cancelledBookingEligibleBefore,
  completedBookingEligibleBefore,
} from "@/lib/booking-cleanup-rules";

async function runCleanupStep<T>(
  name: string,
  run: () => Promise<T>,
  fallback: T,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    console.error(`[cleanup] ${name}`, error);
    return fallback;
  }
}

/**
 * Hard-delete cancelled (7d) and completed (3mo) bookings without retention hold
 * or open complaints,
 * expired in-app inbox (~30d), aged outbox rows, and idle rate-limit buckets (#81).
 * Idempotent. Logs counts only (no PII). Booking 7d/3mo policy unchanged.
 */
export async function processBookingCleanup(options?: {
  limit?: number;
  now?: Date;
}): Promise<{
  deletedCancelled: number;
  deletedCompleted: number;
  deletedInAppNotifications: number;
  deletedOutboxTerminal: number;
  deletedOutboxAbandoned: number;
  deletedRateLimitBuckets: number;
}> {
  const now = options?.now ?? new Date();
  const limit = options?.limit ?? 500;
  const cancelledBefore = cancelledBookingEligibleBefore(now);
  const completedBefore = completedBookingEligibleBefore(now);

  const cancelled = await prisma.booking.findMany({
    where: {
      status: "cancelled",
      hasRetentionHold: false,
      complaints: { none: { status: "open" } },
      cancelledAt: { lte: cancelledBefore },
    },
    select: { id: true },
    take: limit,
    orderBy: { cancelledAt: "asc" },
  });

  const completed = await prisma.booking.findMany({
    where: {
      status: "confirmed",
      hasRetentionHold: false,
      complaints: { none: { status: "open" } },
      slotStart: { lte: completedBefore },
    },
    select: { id: true },
    take: limit,
    orderBy: { slotStart: "asc" },
  });

  const cancelledIds = cancelled.map((row) => row.id);
  const completedIds = completed.map((row) => row.id);

  async function deleteEligible(ids: string[], kind: "cancelled" | "completed") {
    if (ids.length === 0) return 0;
    return prisma.$transaction(async tx => {
      // Take locks in a stable order; complaint mutations lock the same row.
      await tx.$queryRaw`SELECT id FROM "Booking" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
      const deleted = await tx.booking.deleteMany({
        where: {
          id: { in: ids },
          hasRetentionHold: false,
          complaints: { none: { status: "open" } },
          ...(kind === "cancelled"
            ? { status: "cancelled" as const, cancelledAt: { lte: cancelledBefore } }
            : { status: "confirmed" as const, slotStart: { lte: completedBefore } }),
        },
      });
      return deleted.count;
    }, { timeout: 20_000 });
  }

  const deletedCancelled = await deleteEligible(cancelledIds, "cancelled");
  const deletedCompleted = await deleteEligible(completedIds, "completed");

  const inbox = await runCleanupStep(
    "in-app",
    () => deleteExpiredInAppNotifications({ now, limit }),
    { deleted: 0 },
  );
  const outbox = await runCleanupStep(
    "outbox",
    () => deleteExpiredOutboxRows({ now, limit }),
    { deletedTerminal: 0, deletedAbandoned: 0 },
  );
  const rateLimits = await runCleanupStep(
    "rate-limit",
    () => deleteExpiredRateLimitBuckets({ now, limit }),
    { deleted: 0 },
  );

  return {
    deletedCancelled,
    deletedCompleted,
    deletedInAppNotifications: inbox.deleted,
    deletedOutboxTerminal: outbox.deletedTerminal,
    deletedOutboxAbandoned: outbox.deletedAbandoned,
    deletedRateLimitBuckets: rateLimits.deleted,
  };
}
