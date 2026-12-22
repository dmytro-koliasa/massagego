import { SLOT_MS } from "@/lib/booking-constants";
import { resolveTimeZone } from "@/lib/masseur-time";

/** One row of the client's cancellation history (#388). No address, note or phone. */
export type CancelledSession = {
  id: string;
  start: string;
  end: string;
  timeZone: string;
  masseurName: string | null;
  masseurDeleted: boolean;
  cancelledAt: string;
  cancelledBy: "client" | "masseur" | null;
  cancelReason: string | null;
  cancelReasonText: string | null;
};

export const CANCELLED_SESSIONS_LIMIT = 50;

export type CancelledSessionRow = {
  id: string;
  slotStart: Date;
  cancelledAt: Date;
  cancelledBy: "client" | "masseur" | null;
  cancelReason: string | null;
  cancelReasonText: string | null;
  client: { deletedAt: Date | null } | null;
  masseur: { name: string | null; timezone: string | null; deletedAt: Date | null };
};

/** Maps a stored booking to the safe history shape; hides what a deleted account wrote. */
export function toCancelledSession(row: CancelledSessionRow): CancelledSession {
  const masseurDeleted = Boolean(row.masseur.deletedAt);
  const authorDeleted =
    (row.cancelledBy === "client" && Boolean(row.client?.deletedAt)) ||
    (row.cancelledBy === "masseur" && masseurDeleted);
  return {
    id: row.id,
    start: row.slotStart.toISOString(),
    end: new Date(row.slotStart.getTime() + SLOT_MS).toISOString(),
    timeZone: resolveTimeZone(row.masseur.timezone),
    masseurName: masseurDeleted ? null : row.masseur.name,
    masseurDeleted,
    cancelledAt: row.cancelledAt.toISOString(),
    cancelledBy: row.cancelledBy,
    cancelReason: row.cancelReason,
    cancelReasonText: authorDeleted ? null : row.cancelReasonText,
  };
}
