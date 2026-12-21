"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/components/language-provider";

/**
 * Saves or removes a favorite masseur (#381). The change shows at once and is
 * rolled back, with a message, when the server refuses or is not reachable.
 * `overrides` hold what the client just did; they win over the server value
 * until the page data is refreshed.
 */
export function useFavorites(onSaved?: (masseurId: string, favorite: boolean) => void) {
  const { t } = useLanguage();
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const busy = useRef(new Set<string>());

  const isFavorite = useCallback(
    (masseurId: string, serverValue: boolean) => overrides[masseurId] ?? serverValue,
    [overrides],
  );

  const toggle = useCallback(
    async (masseurId: string, current: boolean) => {
      // A second tap while the first is on its way does nothing.
      if (busy.current.has(masseurId)) return;
      busy.current.add(masseurId);
      const next = !current;
      setOverrides((state) => ({ ...state, [masseurId]: next }));
      setPending((state) => ({ ...state, [masseurId]: true }));
      try {
        const response = await fetch(
          `/api/client/favorites/${encodeURIComponent(masseurId)}`,
          { method: next ? "PUT" : "DELETE" },
        );
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new FavoriteRequestError(response.status, body?.error);
        }
        onSaved?.(masseurId, next);
      } catch (error) {
        setOverrides((state) => ({ ...state, [masseurId]: current }));
        toast.error(
          error instanceof FavoriteRequestError && error.code === "limit_reached"
            ? t.favoriteLimit
            : error instanceof FavoriteRequestError && error.code === "not_found"
              ? t.favoriteUnavailable
              : t.favoriteError,
        );
      } finally {
        busy.current.delete(masseurId);
        setPending((state) => ({ ...state, [masseurId]: false }));
      }
    },
    [onSaved, t],
  );

  return { isFavorite, toggle, pending };
}

class FavoriteRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
  ) {
    super(code ?? String(status));
  }
}

/** The heart. It never sits inside a link: the caller places it next to one. */
export function FavoriteButton({
  masseurName,
  favorite,
  pending = false,
  onToggle,
  showLabel = false,
  className = "",
}: {
  masseurName: string;
  favorite: boolean;
  pending?: boolean;
  onToggle: () => void;
  showLabel?: boolean;
  className?: string;
}) {
  const { t } = useLanguage();
  const action = favorite ? t.favoriteRemove : t.favoriteAdd;
  return (
    <button
      type="button"
      aria-pressed={favorite}
      aria-busy={pending}
      aria-label={`${action}: ${masseurName}`}
      onClick={onToggle}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-surface-border bg-background/90 px-2 text-sm font-medium text-foreground shadow-sm transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${className}`.trim()}
    >
      <HeartIcon filled={favorite} />
      {showLabel ? <span>{favorite ? t.favoriteSaved : t.favoriteSave}</span> : null}
    </button>
  );
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={filled ? "text-[color:var(--accent)]" : undefined}
    >
      <path d="M20.8 5.6a5.2 5.2 0 0 0-7.4 0L12 7l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 21.8l8.8-8.8a5.2 5.2 0 0 0 0-7.4Z" />
    </svg>
  );
}
