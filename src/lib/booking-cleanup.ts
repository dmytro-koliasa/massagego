import "server-only";
import { logRouteError } from "@/lib/http/route-error";
import { Prisma } from "@/generated/prisma/client";
import { processAccountFileDeletions } from "@/lib/account-file-cleanup";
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
    logRouteError(`cleanup/${name}`, error);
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
  deletedAccountFiles: number;
  pendingAccountFiles: number | null;
}> {
  const now = options?.now ?? new Date();
  const limit = options?.limit ?? 500;
  const cancelledBefore = cancelledBookingEligibleBefore(now);
  const completedBefore = completedBookingEligibleBefore(now);

  // A contact task must not outlive its agreed deadline even if a complaint
  // or another independent hold keeps the booking itself longer.
  await runCleanupStep("block-contact-expiry", () => prisma.blockCancellationFollowUp.deleteMany({ where: { deadline: { lte: now } } }), { count: 0 });

  // Released holds must not keep sensitive text until the booking itself expires.
  const released = await prisma.booking.findMany({
    where: {
      OR: [{ client: { is: { deletedAt: { not: null } } } }, { masseur: { deletedAt: { not: null } } }],
      hasRetentionHold: false, complaints: { none: { status: "open" } },
      AND: [{ OR: [
        { note: { not: null } },
        { cancelReasonText: { not: null }, cancelledBy: "client", client: { is: { deletedAt: { not: null } } } },
        { cancelReasonText: { not: null }, cancelledBy: "masseur", masseur: { deletedAt: { not: null } } },
      ] }],
    }, select: { id: true }, take: limit, orderBy: { id: "asc" },
  });
  if (released.length) {
    await prisma.$transaction(async tx => {
      const ids = released.map(row => row.id);
      await tx.$queryRaw`SELECT id FROM "Booking" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
      const eligible = { id: { in: ids }, hasRetentionHold: false, complaints: { none: { status: "open" as const } } };
      await tx.booking.updateMany({ where: { ...eligible, OR: [{ client: { is: { deletedAt: { not: null } } } }, { masseur: { deletedAt: { not: null } } }] }, data: { note: null } });
      await tx.booking.updateMany({ where: { ...eligible, cancelledBy: "client", client: { is: { deletedAt: { not: null } } } }, data: { cancelReasonText: null } });
      await tx.booking.updateMany({ where: { ...eligible, cancelledBy: "masseur", masseur: { deletedAt: { not: null } } }, data: { cancelReasonText: null } });
    }, { timeout: 20_000 });
  }

  // Do not orphan pending or unresolved deliveries: account deletion cannot
  // safely attribute an unlinked notification to its other participant.
  const noUnresolvedDelivery: Prisma.BookingWhereInput = {
    notificationOutbox: { none: { OR: [
      { status: { in: ["pending", "processing", "uncertain", "failed"] } },
      { status: "dead", attemptCount: { gt: 0 }, OR: [{ deliveryKey: null }, { lastError: null }, { lastError: { notIn: ["event_unavailable", "invalid_payload", "max_retry_age"] } }] },
    ] } },
  };
  const noPendingBlockContact: Prisma.BookingWhereInput = {
    OR: [
      { blockCancellationFollowUp: { is: null } },
      { blockCancellationFollowUp: { is: { status: "contacted" } } },
      { blockCancellationFollowUp: { is: { deadline: { lte: now } } } },
    ],
  };

  const cancelled = await prisma.booking.findMany({
    where: {
      status: "cancelled",
      ...noUnresolvedDelivery,
      ...noPendingBlockContact,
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
      ...noUnresolvedDelivery,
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
          ...noUnresolvedDelivery,
          hasRetentionHold: false,
          complaints: { none: { status: "open" } },
          ...(kind === "cancelled"
            ? { status: "cancelled" as const, cancelledAt: { lte: cancelledBefore }, ...noPendingBlockContact }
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
  await runCleanupStep(
    "admin-mfa",
    () => prisma.adminMfa.updateMany({ where: { pendingExpiresAt: { lte: now } }, data: { pendingSecretCiphertext: null, pendingExpiresAt: null } }),
    { count: 0 },
  );
  const accountFiles = await runCleanupStep<{ deleted: number; pending: number | null }>(
    "account-files",
    () => processAccountFileDeletions({ now, limit }),
    { deleted: 0, pending: null },
  );

  return {
    deletedCancelled,
    deletedCompleted,
    deletedInAppNotifications: inbox.deleted,
    deletedOutboxTerminal: outbox.deletedTerminal,
    deletedOutboxAbandoned: outbox.deletedAbandoned,
    deletedRateLimitBuckets: rateLimits.deleted,
    deletedAccountFiles: accountFiles.deleted,
    pendingAccountFiles: accountFiles.pending,
  };
}
