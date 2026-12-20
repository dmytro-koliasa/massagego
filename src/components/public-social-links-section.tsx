"use client";

import { useEffect, useState } from "react";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import { SocialLinksRow } from "@/components/social-links-row";
import { useLanguage } from "@/components/language-provider";
import type { SocialLink, SocialNetworkId } from "@/lib/social-links";

type Props = {
  preview?: boolean;
  slug: string;
  /** Networks only — safe for guest/ISR HTML (#310). */
  networks: SocialNetworkId[];
};

/**
 * Public card social section: locked toast for guests; real new-tab links
 * when a client session can load URLs (keeps URLs out of ISR HTML).
 */
export function PublicSocialLinksSection({ slug, networks, preview = false }: Props) {
  const { t } = useLanguage();
  const [links, setLinks] = useState<SocialLink[] | null>(null);

  useEffect(() => {
    if (preview || networks.length === 0) return;

    let cancelled = false;

    async function load() {
      try {
        const sessionRes = await fetch("/api/auth/client/session", {
          credentials: "include",
          cache: "no-store",
        });
        if (!sessionRes.ok || cancelled) return;
        const session = (await sessionRes.json()) as {
          user?: { id?: string } | null;
        };
        if (!session?.user?.id || cancelled) return;

        const linksRes = await fetch(
          `/api/masseurs/by-slug/${encodeURIComponent(slug)}/social-links`,
          { credentials: "include", cache: "no-store" },
        );
        if (!linksRes.ok || cancelled) return;
        const data = (await linksRes.json()) as { links?: SocialLink[] };
        if (!cancelled && Array.isArray(data.links)) {
          setLinks(data.links);
        }
      } catch {
        // Stay on locked UI if session/links cannot be loaded.
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [slug, networks.length, preview]);

  if (networks.length === 0) return null;

  const showLinked = links !== null && links.length > 0;

  return (
    <SectionCard aria-labelledby="public-masseur-social" className="mt-8">
      <SectionTitle id="public-masseur-social">{t.socialLinksTitle}</SectionTitle>
      <div className="mt-4">
        {showLinked ? (
          <SocialLinksRow mode="linked" links={links} showHeading={false} />
        ) : (
          <SocialLinksRow
            mode="locked"
            networks={networks}
            showHeading={false}
          />
        )}
      </div>
    </SectionCard>
  );
}
