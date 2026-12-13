import "server-only";

import { auth as clientAuth } from "@/auth/client";
import { auth as masseurAuth } from "@/auth/masseur";
import { prisma } from "@/lib/prisma";
import { clientPhotoPath, isClientPhotoFilename } from "@/lib/upload-url";

export type ClientPhotoAccess =
  | { ok: true }
  | { ok: false; status: 401 | 403 | 404 };

/**
 * Client photos are readable by the owner and by a masseur who has a booking
 * with that client. Everyone else gets no bytes (#343).
 */
export async function authorizeClientPhoto(
  filename: string,
): Promise<ClientPhotoAccess> {
  if (!isClientPhotoFilename(filename)) {
    return { ok: false, status: 404 };
  }

  const owner = await prisma.user.findFirst({
    where: {
      image: clientPhotoPath(filename),
      portal: "client",
      deletedAt: null,
      blockedAt: null,
    },
    select: { id: true },
  });
  if (!owner) return { ok: false, status: 404 };

  const [clientSession, masseurSession] = await Promise.all([
    clientAuth(),
    masseurAuth(),
  ]);
  const clientId = clientSession?.user?.id;
  const masseurId = masseurSession?.user?.id;
  if (!clientId && !masseurId) return { ok: false, status: 401 };

  if (clientId === owner.id) return { ok: true };

  if (masseurId) {
    const masseur = await prisma.user.findFirst({
      where: {
        id: masseurId,
        portal: "masseur",
        deletedAt: null,
        blockedAt: null,
      },
      select: { id: true },
    });
    if (masseur) {
      const booking = await prisma.booking.findFirst({
        where: { masseurId: masseur.id, clientUserId: owner.id },
        select: { id: true },
      });
      if (booking) return { ok: true };
    }
  }

  return { ok: false, status: 403 };
}
