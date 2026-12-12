"use client";

import { toast } from "sonner";
import { SocialNetworkIcon } from "@/components/icons/social-network-icon";
import { useLanguage } from "@/components/language-provider";
import type { SocialLink, SocialNetworkId } from "@/lib/social-links";

type LockedProps = {
  mode: "locked";
  networks: SocialNetworkId[];
  /** When false, omit the title (parent section already shows it). */
  showHeading?: boolean;
};

type LinkedProps = {
  mode: "linked";
  links: SocialLink[];
  showHeading?: boolean;
};

type SocialLinksRowProps = LockedProps | LinkedProps;

function networkLabel(
  network: SocialNetworkId,
  t: ReturnType<typeof useLanguage>["t"],
) {
  switch (network) {
    case "instagram":
      return t.socialNetworkInstagram;
    case "telegram":
      return t.socialNetworkTelegram;
    case "facebook":
      return t.socialNetworkFacebook;
    case "tiktok":
      return t.socialNetworkTiktok;
    case "youtube":
      return t.socialNetworkYoutube;
    case "website":
      return t.socialNetworkWebsite;
  }
}

/**
 * Public locked icons (buttons + toast) or signed-in real links (#310).
 * Locked mode never renders `<a>` or URLs.
 */
export function SocialLinksRow(props: SocialLinksRowProps) {
  const { t } = useLanguage();
  const showHeading = props.showHeading !== false;

  if (props.mode === "locked") {
    if (props.networks.length === 0) return null;
    return (
      <div className={showHeading ? "mt-6 text-left" : "text-left"}>
        {showHeading ? (
          <p className="text-sm font-medium text-foreground">
            {t.socialLinksTitle}
          </p>
        ) : null}
        <p className={showHeading ? "mt-1 text-sm text-muted" : "text-sm text-muted"}>
          {t.socialLinksLockedHint}
        </p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {props.networks.map((network) => (
            <li key={network}>
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg border border-surface-border bg-background text-foreground transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                aria-label={networkLabel(network, t)}
                onClick={() => toast.warning(t.socialLinksLockedToast)}
              >
                <SocialNetworkIcon network={network} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (props.links.length === 0) return null;

  return (
    <div className={showHeading ? "mt-6 text-left" : "text-left"}>
      {showHeading ? (
        <p className="text-sm font-medium text-foreground">{t.socialLinksTitle}</p>
      ) : null}
      <ul className={showHeading ? "mt-3 flex flex-wrap gap-2" : "flex flex-wrap gap-2"}>
        {props.links.map((link) => (
          <li key={link.network}>
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg border border-surface-border bg-background text-foreground transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              aria-label={networkLabel(link.network, t)}
            >
              <SocialNetworkIcon network={link.network} />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
