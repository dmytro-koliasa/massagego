"use client";

import { useEffect, useState } from "react";
import {
  CLIENT_TAG_IDS,
  type ClientTagId,
} from "@/lib/client-feedback";
import type { Dictionary } from "@/lib/i18n";
import { portalRequestHeaders } from "@/lib/portals";

const tagLabelKey = {
  on_time: "clientTagOnTime",
  polite: "clientTagPolite",
  recommend: "clientTagRecommend",
} as const satisfies Record<ClientTagId, keyof Dictionary>;

export function ClientTags({
  clientId,
  t,
}: {
  clientId: string;
  t: Dictionary;
}) {
  const [tags, setTags] = useState<ClientTagId[] | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/masseur/clients/${clientId}/tags`, {
      headers: portalRequestHeaders("masseur"),
    })
      .then(async (response) => {
        if (!response.ok) return null;
        const body = (await response.json()) as { tags?: ClientTagId[] };
        return body.tags ?? [];
      })
      .then((next) => {
        if (!cancelled && next) setTags(next);
      })
      .catch(() => {
        if (!cancelled) setTags([]);
      });
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  if (!tags) return null;

  async function toggle(id: ClientTagId) {
    if (!tags || pending) return;
    const next = tags.includes(id)
      ? tags.filter((tag) => tag !== id)
      : [...tags, id];
    setTags(next);
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch(`/api/masseur/clients/${clientId}/tags`, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          ...portalRequestHeaders("masseur"),
        },
        body: JSON.stringify({ tags: next }),
      });
      if (!response.ok) {
        setTags(tags);
        setFailed(true);
        return;
      }
      const body = (await response.json()) as { tags?: ClientTagId[] };
      setTags(body.tags ?? next);
    } catch {
      setTags(tags);
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-3">
      <p className="text-xs text-muted">{t.clientTagTitle}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {CLIENT_TAG_IDS.map((id) => {
          const on = tags.includes(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              disabled={pending}
              onClick={() => void toggle(id)}
              className={
                on
                  ? "rounded-full border border-accent bg-accent/10 px-2.5 py-1 text-xs font-medium text-foreground disabled:opacity-60"
                  : "rounded-full border border-surface-border px-2.5 py-1 text-xs text-muted transition hover:border-accent disabled:opacity-60"
              }
            >
              {t[tagLabelKey[id]]}
            </button>
          );
        })}
      </div>
      {failed ? (
        <p className="mt-1 text-xs text-muted">{t.clientTagSaveError}</p>
      ) : null}
    </div>
  );
}
