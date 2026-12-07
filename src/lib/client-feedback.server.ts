import "server-only";
import {
  parseClientTags,
  serializeClientTags,
  type ClientTagId,
} from "@/lib/client-feedback";
import { prisma } from "@/lib/prisma";

export class ClientTagError extends Error {
  constructor(readonly code: "not_found") {
    super(code);
    this.name = "ClientTagError";
  }
}

async function bookedTogether(masseurId: string, clientId: string) {
  const booking = await prisma.booking.findFirst({
    where: { masseurId, clientUserId: clientId },
    select: { id: true },
  });
  return booking != null;
}

/** Tags for a client this masseur has booked. Null when they have no booking together. */
export async function readClientTags(
  masseurId: string,
  clientId: string,
): Promise<ClientTagId[] | null> {
  if (!(await bookedTogether(masseurId, clientId))) return null;
  const row = await prisma.clientFeedback.findUnique({
    where: { masseurId_clientId: { masseurId, clientId } },
    select: { tags: true },
  });
  return parseClientTags(row?.tags);
}

export async function writeClientTags(input: {
  masseurId: string;
  clientId: string;
  tags: readonly ClientTagId[];
}): Promise<ClientTagId[]> {
  if (!(await bookedTogether(input.masseurId, input.clientId))) {
    throw new ClientTagError("not_found");
  }
  const tags = serializeClientTags(input.tags);
  const row = await prisma.clientFeedback.upsert({
    where: {
      masseurId_clientId: {
        masseurId: input.masseurId,
        clientId: input.clientId,
      },
    },
    create: {
      masseurId: input.masseurId,
      clientId: input.clientId,
      tags,
    },
    update: { tags },
    select: { tags: true },
  });
  return parseClientTags(row.tags);
}
