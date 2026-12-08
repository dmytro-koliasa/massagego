import { toast } from "sonner";
import { hasConsecutiveHourRun } from "@/lib/home-visit-rules";

export const THAI_MASSAGE_TYPE = "thai";

export const THAI_HINT_TOAST_ID = "thai-massage-hint";

/** True when at least two selected starts form an adjacent hour pair. */
export function hasConsecutiveHourPair(starts: Iterable<string | Date>): boolean {
  return hasConsecutiveHourRun(starts, 2);
}

/** Persistent toast: stays until the user closes it (BR-014). */
export function showPersistentThaiHint(message: string) {
  toast.message(message, {
    id: THAI_HINT_TOAST_ID,
    duration: Infinity,
    closeButton: true,
  });
}
