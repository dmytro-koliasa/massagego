import { SLOT_MS } from "@/lib/booking-constants";

/** Allowed home-visit total block lengths (road + session together) (#298). */
export const HOME_VISIT_MIN_HOURS_OPTIONS = [2, 3] as const;
export type HomeVisitMinHours = (typeof HOME_VISIT_MIN_HOURS_OPTIONS)[number];
export const DEFAULT_HOME_VISIT_MIN_HOURS: HomeVisitMinHours = 2;

/** Clamp stored/incoming values to 2|3; anything else becomes the default. */
export function parseHomeVisitMinHours(
  value: number | null | undefined,
): HomeVisitMinHours {
  if (value === 3) return 3;
  if (value === 2) return 2;
  return DEFAULT_HOME_VISIT_MIN_HOURS;
}

/** True when both locale travel notes are non-blank. */
export function hasHomeVisitTravelNotes(
  noteEn: string | null | undefined,
  noteUk: string | null | undefined,
): boolean {
  return Boolean(noteEn?.trim() && noteUk?.trim());
}

/**
 * True when sorted unique hour starts contain a contiguous run of at least
 * `minHours` adjacent slots (SLOT_MS apart).
 */
export function hasConsecutiveHourRun(
  starts: Iterable<string | Date>,
  minHours: number,
): boolean {
  const needed = Math.max(1, Math.floor(minHours));
  const times = [
    ...new Set(
      [...starts]
        .map((start) =>
          start instanceof Date ? start.getTime() : new Date(start).getTime(),
        )
        .filter((time) => Number.isFinite(time)),
    ),
  ].sort((a, b) => a - b);

  if (times.length < needed) return false;
  if (needed === 1) return true;

  let run = 1;
  for (let i = 1; i < times.length; i += 1) {
    if (times[i]! - times[i - 1]! === SLOT_MS) {
      run += 1;
      if (run >= needed) return true;
    } else {
      run = 1;
    }
  }
  return false;
}

export type HomeVisitCreateError =
  | "massage_type_required"
  | "HOME_VISIT_MIN_HOURS";

/**
 * Server-side home-visit create gate: massage type required and ≥ N consecutive
 * hour starts (N = total block including travel).
 */
export function homeVisitCreateRequirementsOk(input: {
  massageType?: string | null;
  slotStarts: Iterable<string | Date>;
  minHours: number | null | undefined;
}): { ok: true } | { ok: false; error: HomeVisitCreateError } {
  if (!input.massageType?.trim()) {
    return { ok: false, error: "massage_type_required" };
  }
  const minHours = parseHomeVisitMinHours(input.minHours);
  if (!hasConsecutiveHourRun(input.slotStarts, minHours)) {
    return { ok: false, error: "HOME_VISIT_MIN_HOURS" };
  }
  return { ok: true };
}
