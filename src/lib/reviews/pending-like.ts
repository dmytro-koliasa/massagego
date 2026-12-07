/** Guest like intent after sign-in (#293). Browser-only; not a secret. */

export const PENDING_LIKE_STORAGE_KEY = "mg:pending-review-like:v1";

export type PendingLike = {
  kind: "review" | "reply";
  id: string;
};

export function readPendingLike(): PendingLike | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_LIKE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingLike;
    if (
      (parsed.kind !== "review" && parsed.kind !== "reply") ||
      typeof parsed.id !== "string" ||
      !parsed.id
    ) {
      return null;
    }
    return { kind: parsed.kind, id: parsed.id };
  } catch {
    return null;
  }
}

export function writePendingLike(pending: PendingLike): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      PENDING_LIKE_STORAGE_KEY,
      JSON.stringify(pending),
    );
  } catch {
    // Private mode / quota — guest still goes to sign-in without auto-like.
  }
}

export function clearPendingLike(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_LIKE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function focusParamForLike(pending: PendingLike): string {
  return pending.kind === "review"
    ? `review-${pending.id}`
    : `reply-${pending.id}`;
}

export function elementIdForLike(pending: PendingLike): string {
  return focusParamForLike(pending);
}
