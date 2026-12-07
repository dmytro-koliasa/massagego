import "server-only";

import { DEFAULT_MASSEUR_TIME_ZONE } from "@/lib/booking-constants";
import { listedMasseurWhere } from "@/lib/masseur-catalog";
import { prisma } from "@/lib/prisma";
import { averageToOneDecimal, roundAverageToHalf } from "@/lib/reviews/score";
import type { ReviewDto, ReviewListDto } from "@/lib/reviews/types";

type ReviewRow = {
  id: string;
  authorId: string;
  authorName: string;
  stars: number;
  body: string;
  createdAt: Date;
  editedAt: Date | null;
  reply: {
    authorName: string;
    body: string;
    createdAt: Date;
    editedAt: Date | null;
  } | null;
};

function toList(
  rows: ReviewRow[],
  timeZone: string,
  viewerId: string | null,
): ReviewListDto {
  const items: ReviewDto[] = rows.map((row) => ({
    id: row.id,
    authorName: row.authorName,
    stars: row.stars,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
    mine: viewerId !== null && row.authorId === viewerId,
    reply: row.reply
      ? {
          authorName: row.reply.authorName,
          body: row.reply.body,
          createdAt: row.reply.createdAt.toISOString(),
          editedAt: row.reply.editedAt?.toISOString() ?? null,
        }
      : null,
  }));
  if (items.length === 0) {
    return { timeZone, summary: null, items };
  }
  const sum = items.reduce((total, item) => total + item.stars, 0);
  return {
    timeZone,
    summary: {
      count: items.length,
      average: averageToOneDecimal(sum, items.length),
      drawing: roundAverageToHalf(sum / items.length),
    },
    items,
  };
}

const reviewSelect = {
  id: true,
  authorId: true,
  authorName: true,
  stars: true,
  body: true,
  createdAt: true,
  editedAt: true,
  reply: {
    select: {
      authorName: true,
      body: true,
      createdAt: true,
      editedAt: true,
    },
  },
} as const;

/** Reviews of one masseur, newest edit or creation first. `authorId` is not returned. */
export async function listMasseurReviews(
  masseurId: string,
  options: { timeZone: string; viewerId: string | null },
): Promise<ReviewListDto> {
  const rows = await prisma.masseurReview.findMany({
    where: { masseurId, hiddenAt: null },
    orderBy: [{ listedAt: "desc" }, { id: "desc" }],
    select: reviewSelect,
  });
  return toList(rows, options.timeZone, options.viewerId);
}

/**
 * Reviews for a visible public page. The masseur id stays on the server.
 * An unknown or hidden slug returns an empty list.
 */
export async function listVisibleMasseurReviews(
  slug: string,
): Promise<ReviewListDto> {
  const user = await prisma.user.findFirst({
    where: {
      AND: [
        { portal: "masseur", slug, publicProfileEnabled: true },
        listedMasseurWhere,
      ],
    },
    select: { id: true, timezone: true },
  });
  if (!user) {
    return {
      timeZone: DEFAULT_MASSEUR_TIME_ZONE,
      summary: null,
      items: [],
    };
  }
  return listMasseurReviews(user.id, {
    timeZone: user.timezone,
    viewerId: null,
  });
}
