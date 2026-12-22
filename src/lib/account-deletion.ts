import "server-only";
import { logRouteError } from "@/lib/http/route-error";
import {
  lockClientBookings,
  lockMasseurBookings,
} from "@/lib/booking-conflict";
import {
  anonymisedEmailFor,
  DELETED_USER_NAME_KEY,
} from "@/lib/deleted-user";
import { queueClientDeletedCancellationNotice } from "@/lib/notifications/outbox";
import { prisma } from "@/lib/prisma";
import { accountUploadStorage } from "@/lib/uploads";
import { enqueueAccountFileDeletions, processAccountFileDeletions } from "@/lib/account-file-cleanup";
import { waitForAccountIO } from "@/lib/account-deletion-io";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
import { redactAccountNotifications } from "@/lib/notifications/redact-account";

export type DeleteAccountResult =
  | { ok: true; fileCleanupPending: boolean }
  | {
      ok: false;
      error: "already_deleted" | "masseur_has_future_bookings" | "not_found" | "upload_unresolved" | "notification_unresolved";
      futureBookingCount?: number;
    };

class DeletionAbort extends Error {
  readonly result: Extract<DeleteAccountResult, { ok: false }>;
  constructor(result: Extract<DeleteAccountResult, { ok: false }>) {
    super(result.error);
    this.result = result;
  }
}

export async function countMasseurFutureBookings(
  masseurId: string,
  now = new Date(),
): Promise<number> {
  return prisma.booking.count({
    where: {
      masseurId,
      status: "confirmed",
      slotStart: { gt: now },
    },
  });
}

/**
 * Self-service account deletion (BR-011 / #83): anonymise User under the same
 * advisory locks as booking writes so concurrent book+delete cannot leave an
 * active booking on a deleted masseur. Upload blobs are removed after commit.
 */
export async function deleteOwnAccount(options: {
  userId: string;
  portal: "client" | "masseur";
}): Promise<DeleteAccountResult> {
  const user = await prisma.user.findFirst({
    where: { id: options.userId, portal: options.portal },
    select: { id: true, deletedAt: true, portal: true, slug: true },
  });
  if (!user) return { ok: false, error: "not_found" };
  if (user.deletedAt) return { ok: false, error: "already_deleted" };
  const publicSlug = options.portal === "masseur" ? user.slug : null;

  let cancelledIds: string[] = [];
  const now = new Date();

  try {
    await prisma.$transaction(async (tx) => {
      await lockNotificationPrivacy(tx);
      const unresolved = await waitForAccountIO(tx, user.id);
      if (unresolved) throw new DeletionAbort({ ok: false, error: unresolved });
      // Advisory locks BEFORE User FOR UPDATE. Booking insert takes FOR KEY SHARE
      // on the masseur/client row; holding FOR UPDATE first then waiting on the
      // advisory deadlocks with a concurrent book that already holds the advisory
      // (more visible under Prisma 7 / adapter-pg).
      if (options.portal === "masseur") {
        await lockMasseurBookings(tx, user.id);
      }
      if (options.portal === "client") {
        await lockClientBookings(tx, user.id);
      }

      // Complaint creation locks the booking before referencing users; use the same order.
      if (options.portal === "client") {
        await tx.$queryRaw`SELECT id FROM "Booking" WHERE "clientUserId" = ${user.id} ORDER BY id FOR UPDATE`;
      } else {
        await tx.$queryRaw`SELECT id FROM "Booking" WHERE "masseurId" = ${user.id} ORDER BY id FOR UPDATE`;
      }

      const locked = await tx.$queryRaw<
        { id: string; deletedAt: Date | null }[]
      >`SELECT id, "deletedAt" FROM "User" WHERE id = ${user.id} FOR UPDATE`;
      const row = locked[0];
      if (!row) {
        throw new DeletionAbort({ ok: false, error: "not_found" });
      }
      if (row.deletedAt) {
        throw new DeletionAbort({ ok: false, error: "already_deleted" });
      }

      if (options.portal === "masseur") {
        const futureBookingCount = await tx.booking.count({
          where: {
            masseurId: user.id,
            status: "confirmed",
            slotStart: { gt: now },
          },
        });
        if (futureBookingCount > 0) {
          throw new DeletionAbort({
            ok: false,
            error: "masseur_has_future_bookings",
            futureBookingCount,
          });
        }
      }

      if (options.portal === "client") {
        const future = await tx.booking.findMany({
          where: {
            clientUserId: user.id,
            status: "confirmed",
            slotStart: { gt: now },
          },
          select: { id: true },
        });
        if (future.length > 0) {
          const claimed = await tx.booking.updateMany({
            where: {
              id: { in: future.map((b) => b.id) },
              status: "confirmed",
            },
            data: {
              status: "cancelled",
              cancelledBy: "client",
              cancelledAt: now,
              cancelReason: "client_account_deleted",
              cancelReasonText: null,
            },
          });
          if (claimed.count > 0) {
            const won = await tx.booking.findMany({
              where: {
                id: { in: future.map((b) => b.id) },
                status: "cancelled",
                cancelledBy: "client",
                cancelledAt: now,
              },
              select: { id: true },
            });
            cancelledIds = won.map((b) => b.id);
          }
        }
      }

      const assets = await tx.user.findUniqueOrThrow({
        where: { id: user.id },
        select: { image: true, imageStorage: true, galleryImages: { select: { url: true } } },
      });
      const files = [
        ...(assets.image ? [{ ownerId: user.id, url: assets.image, storage: accountUploadStorage(assets.image, assets.imageStorage) }] : []),
        ...assets.galleryImages.map(image => ({ ownerId: user.id, url: image.url, storage: accountUploadStorage(image.url, null) })),
      ];
      await enqueueAccountFileDeletions(tx, files);
      await tx.galleryImage.deleteMany({ where: { masseurId: user.id } });
      await tx.clientFeedback.deleteMany({ where: { OR: [{ clientId: user.id }, { masseurId: user.id }] } });
      await tx.complaint.updateMany({ where: { OR: [{ reporterId: user.id }, { targetId: user.id }], status: { not: "open" } }, data: { body: "", adminNote: null } });
      const unheldBookings = {
        ...(options.portal === "client" ? { clientUserId: user.id } : { masseurId: user.id }),
        hasRetentionHold: false,
        complaints: { none: { status: "open" as const } },
      };
      await tx.booking.updateMany({ where: unheldBookings, data: { note: null } });
      await tx.booking.updateMany({ where: { ...unheldBookings, cancelledBy: options.portal }, data: { cancelReasonText: null } });

      await tx.session.deleteMany({ where: { userId: user.id } });
      await tx.account.deleteMany({ where: { userId: user.id } });
      await tx.notificationPreference.deleteMany({ where: { userId: user.id } });
      await tx.notificationOutbox.deleteMany({ where: { userId: user.id } });
      await tx.inAppNotification.deleteMany({ where: { userId: user.id } });
      await tx.masseurReviewLike.deleteMany({ where: { userId: user.id } });
      await tx.masseurReviewReplyLike.deleteMany({ where: { userId: user.id } });
      // The account is only marked deleted, so the cascade does not run (#381).
      await tx.favoriteMasseur.deleteMany({
        where: { OR: [{ clientUserId: user.id }, { masseurUserId: user.id }] },
      });
      await tx.freeTimeSubscription.deleteMany({
        where: { OR: [{ clientUserId: user.id }, { masseurUserId: user.id }] },
      });
      // Free-time notices to clients name this masseur and link to the profile (#386): remove them, also ones being delivered (completion writes use updateMany).
      if (publicSlug) {
        const link = `/client/masseur/${encodeURIComponent(publicSlug)}?week=`;
        await tx.inAppNotification.deleteMany({
          where: { eventType: "free_time_available", href: { startsWith: link } },
        });
        await tx.notificationOutbox.deleteMany({
          where: {
            eventType: "free_time_available",
            payloadJson: { contains: link },
          },
        });
      }
      await tx.verificationToken.deleteMany({
        where: {
          OR: [
            { identifier: `email-verify:${user.id}` },
            { identifier: `password-reset:${user.id}` },
            { identifier: `email-reclaim:${user.id}` },
            { identifier: `telegram-link:${user.id}` },
          ],
        },
      });

      if (options.portal === "client") {
        await tx.booking.updateMany({
          where: { clientUserId: user.id },
          data: {
            clientName: DELETED_USER_NAME_KEY,
            clientPhone: "",
            clientAddress: null,
          },
        });
        await tx.masseurReview.updateMany({
          where: { authorId: user.id },
          data: { authorName: DELETED_USER_NAME_KEY },
        });
      }

      if (options.portal === "masseur") {
        await tx.masseurReview.updateMany({ where: { masseurId: user.id }, data: { hiddenAt: now } });
        await tx.masseurReviewReply.updateMany({
          where: { review: { masseurId: user.id } },
          data: { authorName: DELETED_USER_NAME_KEY },
        });
      }

      await tx.masseurAddress.deleteMany({ where: { userId: user.id } });

      await tx.user.update({
        where: { id: user.id },
        data: {
          deletedAt: now,
          name: null,
          slug: null,
          email: anonymisedEmailFor(user.id),
          emailVerified: null,
          phone: null,
          image: null,
          imageStorage: null,
          descriptionEn: null,
          descriptionUk: null,
          massageTypes: "[]",
          city: null,
          cityPlaceId: null,
          cityCountryCode: null,
          cityNameEn: null,
          cityNameUk: null,
          cityLat: null,
          cityLon: null,
          servicePlaces: "[]",
          homeVisitMinHours: 2,
          homeVisitTravelNoteEn: null,
          homeVisitTravelNoteUk: null,
          professionLabels: "[]",
          socialLinks: "[]",
          communicationLanguages: "[]",
          passwordHash: null,
          telegramChatId: null,
          telegramLinkedAt: null,
          telegramAwaitingPhoneConfirm: false,
          phoneConfirmedAt: null,
          emailVerifyLastSentAt: null,
          emailVerifySendWindowStart: null,
          emailVerifySendCount: 0,
        },
      });
      await redactAccountNotifications(tx, user.id);
      for (const bookingId of cancelledIds) await queueClientDeletedCancellationNotice(tx, bookingId);
    }, { timeout: 15_000 });
  } catch (error) {
    if (error instanceof DeletionAbort) {
      return error.result;
    }
    throw error;
  }

  let fileCleanupPending = true;
  try {
    fileCleanupPending = (await processAccountFileDeletions({ ownerId: user.id })).pending > 0;
  } catch (error) {
    logRouteError("account-deletion/files", error);
  }


  if (publicSlug) {
    const { revalidatePublicMasseurPaths } = await import("@/lib/seo/revalidate-public-masseur");
    revalidatePublicMasseurPaths(publicSlug);
  }

  return { ok: true, fileCleanupPending };
}
