import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { IN_APP_NOTIFICATION_PAGE_SIZE } from "@/lib/booking-constants";
import { inAppRetentionCutoff } from "@/lib/notifications/inbox-rules";
import {
  inAppNotificationHref,
  renderInAppNotification,
} from "@/lib/notifications/templates";
import { NOTIFICATION_EVENT_TYPES } from "@/lib/notifications/types";
import type {
  NotificationEventType,
  NotificationPayload,
} from "@/lib/notifications/types";
import { prisma } from "@/lib/prisma";

export { inAppRetentionCutoff } from "@/lib/notifications/inbox-rules";

const SAFE_INBOX_MARKER = "?notificationPrivacy=2";

export type InAppNotificationItem = {
  id: string;
  eventType: NotificationEventType;
  title: string;
  body: string;
  href: string;
  readAt: string | null;
  createdAt: string;
  bookingId: string | null;
};

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

/** Always write an inbox row (independent of email/Telegram prefs). */
export async function createInAppNotification(options: {
  recipientUserId: string;
  bookingId: string;
  eventType: NotificationEventType;
  payload: NotificationPayload;
  deliveryKey?: string;
}, db: Pick<Prisma.TransactionClient, "inAppNotification"> = prisma): Promise<{ id: string }> {
  const rendered = renderInAppNotification(
    options.eventType,
    options.payload,
  );
  const data = {
    userId: options.recipientUserId,
    bookingId: options.bookingId,
    eventType: options.eventType,
    title: truncate(rendered.title, 200),
    body: truncate(rendered.body, 1000),
    href: inAppNotificationHref(options.eventType, options.bookingId) + SAFE_INBOX_MARKER,
    deliveryKey: options.deliveryKey ?? null,
  };
  const row = options.deliveryKey
    ? await db.inAppNotification.upsert({ where: { deliveryKey: options.deliveryKey }, create: data, update: {}, select: { id: true } })
    : await db.inAppNotification.create({ data, select: { id: true } });
  return row;
}

export async function listInAppNotifications(options: {
  userId: string;
  limit?: number;
  cursor?: string | null;
  now?: Date;
}): Promise<{ items: InAppNotificationItem[]; nextCursor: string | null }> {
  const limit = options.limit ?? IN_APP_NOTIFICATION_PAGE_SIZE;
  const cutoff = inAppRetentionCutoff(options.now);
  const take = Math.min(Math.max(limit, 1), 50) + 1;

  const rows = await prisma.inAppNotification.findMany({
    where: {
      userId: options.userId,
      createdAt: { gte: cutoff },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    ...(options.cursor
      ? {
          cursor: { id: options.cursor },
          skip: 1,
        }
      : {}),
    select: {
      id: true,
      eventType: true,
      title: true,
      body: true,
      href: true,
      readAt: true,
      createdAt: true,
      bookingId: true,
    },
  });

  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  return {
    items: slice.map((row) => ({
      id: row.id,
      eventType: row.eventType as NotificationEventType,
      title: row.eventType !== "review_received" && row.eventType !== "free_time_available" && !row.href.endsWith(SAFE_INBOX_MARKER) ? "Session notification / \u041f\u043e\u0432\u0456\u0434\u043e\u043c\u043b\u0435\u043d\u043d\u044f \u043f\u0440\u043e \u0441\u0435\u0430\u043d\u0441" : row.title,
      body: row.eventType !== "review_received" && row.eventType !== "free_time_available" && !row.href.endsWith(SAFE_INBOX_MARKER) ? "Open your account for details. / \u0412\u0456\u0434\u043a\u0440\u0438\u0439\u0442\u0435 \u043a\u0430\u0431\u0456\u043d\u0435\u0442 \u0434\u043b\u044f \u043f\u0435\u0440\u0435\u0433\u043b\u044f\u0434\u0443 \u0434\u0435\u0442\u0430\u043b\u0435\u0439." : row.body,
      href: (NOTIFICATION_EVENT_TYPES as readonly string[]).includes(row.eventType)
        ? inAppNotificationHref(row.eventType as NotificationEventType, row.bookingId) : row.href,
      readAt: row.readAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      bookingId: row.bookingId,
    })),
    nextCursor: hasMore ? (slice[slice.length - 1]?.id ?? null) : null,
  };
}

export async function countUnreadInAppNotifications(
  userId: string,
  now = new Date(),
): Promise<number> {
  const cutoff = inAppRetentionCutoff(now);
  return prisma.inAppNotification.count({
    where: {
      userId,
      readAt: null,
      createdAt: { gte: cutoff },
    },
  });
}

export async function markInAppNotificationRead(options: {
  userId: string;
  id: string;
  now?: Date;
}): Promise<{ ok: true } | { ok: false; error: "not_found" }> {
  const now = options.now ?? new Date();
  const result = await prisma.inAppNotification.updateMany({
    where: { id: options.id, userId: options.userId, readAt: null },
    data: { readAt: now },
  });
  if (result.count === 0) {
    const exists = await prisma.inAppNotification.findFirst({
      where: { id: options.id, userId: options.userId },
      select: { id: true, readAt: true },
    });
    if (!exists) return { ok: false, error: "not_found" };
  }
  return { ok: true };
}

export async function markAllInAppNotificationsRead(options: {
  userId: string;
  now?: Date;
}): Promise<{ updated: number }> {
  const now = options.now ?? new Date();
  const cutoff = inAppRetentionCutoff(now);
  const result = await prisma.inAppNotification.updateMany({
    where: {
      userId: options.userId,
      readAt: null,
      createdAt: { gte: cutoff },
    },
    data: { readAt: now },
  });
  return { updated: result.count };
}

export async function deleteExpiredInAppNotifications(options?: {
  now?: Date;
  limit?: number;
}): Promise<{ deleted: number }> {
  const now = options?.now ?? new Date();
  const limit = options?.limit ?? 500;
  const cutoff = inAppRetentionCutoff(now);
  const expired = await prisma.inAppNotification.findMany({
    where: { createdAt: { lt: cutoff } },
    select: { id: true },
    take: limit,
    orderBy: { createdAt: "asc" },
  });
  if (expired.length === 0) return { deleted: 0 };
  const result = await prisma.inAppNotification.deleteMany({
    where: { id: { in: expired.map((row) => row.id) } },
  });
  return { deleted: result.count };
}
