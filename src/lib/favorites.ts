import "server-only";

import { listedMasseurWhere } from "@/lib/masseur-catalog";
import { prisma } from "@/lib/prisma";

/** Most masseurs one client can save (#381, decision 5). */
export const FAVORITES_LIMIT = 20;

export type FavoriteCode = "forbidden" | "not_found" | "limit_reached";

export class FavoriteError extends Error {
  readonly code: FavoriteCode;

  constructor(code: FavoriteCode) {
    super(code);
    this.name = "FavoriteError";
    this.code = code;
  }
}

export type FavoriteResult = { favorite: boolean; count: number };

/**
 * Saves a listed masseur for a client. Repeating it keeps one row and is not
 * counted against the limit. The limit is checked under a lock on the client's
 * row, so two parallel requests cannot pass it together.
 */
export async function addFavorite(options: {
  clientUserId: string;
  masseurId: string;
}): Promise<FavoriteResult> {
  return prisma.$transaction(async (tx) => {
    // Lock the client row: serialises this client's writes (limit race).
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "User"
      WHERE "id" = ${options.clientUserId}
        AND "portal" = 'client' AND "deletedAt" IS NULL AND "blockedAt" IS NULL
      FOR UPDATE`;
    if (locked.length === 0) throw new FavoriteError("forbidden");

    const masseur = await tx.user.findFirst({
      where: { id: options.masseurId, portal: "masseur", ...listedMasseurWhere },
      select: { id: true },
    });
    if (!masseur) throw new FavoriteError("not_found");

    const existing = await tx.favoriteMasseur.findUnique({
      where: {
        clientUserId_masseurUserId: {
          clientUserId: options.clientUserId,
          masseurUserId: masseur.id,
        },
      },
      select: { id: true },
    });
    const count = await tx.favoriteMasseur.count({
      where: { clientUserId: options.clientUserId },
    });
    if (existing) return { favorite: true, count };
    if (count >= FAVORITES_LIMIT) throw new FavoriteError("limit_reached");

    await tx.favoriteMasseur.create({
      data: { clientUserId: options.clientUserId, masseurUserId: masseur.id },
    });
    return { favorite: true, count: count + 1 };
  });
}

/** Removes a favorite. A missing row is not an error. */
export async function removeFavorite(options: {
  clientUserId: string;
  masseurId: string;
}): Promise<FavoriteResult> {
  await prisma.favoriteMasseur.deleteMany({
    where: {
      clientUserId: options.clientUserId,
      masseurUserId: options.masseurId,
    },
  });
  const count = await prisma.favoriteMasseur.count({
    where: { clientUserId: options.clientUserId },
  });
  return { favorite: false, count };
}

/** Is this masseur saved by the client? Used by the profile page. */
export async function isFavorite(
  clientUserId: string,
  masseurId: string,
): Promise<boolean> {
  const row = await prisma.favoriteMasseur.findUnique({
    where: {
      clientUserId_masseurUserId: { clientUserId, masseurUserId: masseurId },
    },
    select: { id: true },
  });
  return row !== null;
}
