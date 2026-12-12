"use client";

import { toast } from "sonner";
import { FieldLabel } from "@/components/form/field-label";
import { Input } from "@/components/form/input";
import { ClipboardIcon } from "@/components/icons/clipboard-icon";
import { SocialNetworkIcon } from "@/components/icons/social-network-icon";
import { useLanguage } from "@/components/language-provider";
import {
  SOCIAL_NETWORK_IDS,
  SOCIAL_URL_MAX,
  type SocialLink,
  type SocialNetworkId,
} from "@/lib/social-links";

type SocialLinksEditorProps = {
  value: SocialLink[];
  onChange: (next: SocialLink[]) => void;
  disabled?: boolean;
  /** When false, omit the fieldset legend (parent already shows the section title). */
  showHeading?: boolean;
};

function linksToMap(links: SocialLink[]): Record<SocialNetworkId, string> {
  const map = Object.fromEntries(
    SOCIAL_NETWORK_IDS.map((id) => [id, ""]),
  ) as Record<SocialNetworkId, string>;
  for (const link of links) {
    map[link.network] = link.url;
  }
  return map;
}

function mapToLinks(map: Record<SocialNetworkId, string>): SocialLink[] {
  return SOCIAL_NETWORK_IDS.flatMap((network) => {
    const url = map[network].trim();
    return url ? [{ network, url }] : [];
  });
}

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
 * Per-network https URL fields for profile Save (#310).
 */
export function SocialLinksEditor({
  value,
  onChange,
  disabled = false,
  showHeading = true,
}: SocialLinksEditorProps) {
  const { t } = useLanguage();
  const map = linksToMap(value);

  return (
    <fieldset className="text-left" disabled={disabled}>
      {showHeading ? (
        <legend className="section-title text-base">{t.socialLinksTitle}</legend>
      ) : (
        <legend className="sr-only">{t.socialLinksTitle}</legend>
      )}
      <p className={showHeading ? "mt-1 text-sm text-muted" : "text-sm text-muted"}>
        {t.socialLinksHint}
      </p>
      <ul className="mt-4 space-y-4">
        {SOCIAL_NETWORK_IDS.map((network) => {
          const id = `social-${network}`;
          return (
            <li key={network}>
              <FieldLabel as="label" htmlFor={id}>
                {networkLabel(network, t)}
              </FieldLabel>
              <div className="flex items-center gap-3">
                <span
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-surface-border bg-background text-foreground"
                  aria-hidden
                >
                  <SocialNetworkIcon network={network} />
                </span>
                <div className="relative min-w-0 flex-1">
                  <Input
                    id={id}
                    type="url"
                    inputMode="url"
                    autoComplete="url"
                    placeholder="https://"
                    maxLength={SOCIAL_URL_MAX}
                    value={map[network]}
                    onChange={(event) => {
                      onChange(
                        mapToLinks({
                          ...map,
                          [network]: event.target.value,
                        }),
                      );
                    }}
                    fullWidth
                    className="pr-12"
                  />
                  <button
                    type="button"
                    className="absolute right-0.5 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:bg-accent-soft hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label={t.socialLinkCopy}
                    disabled={disabled || !map[network].trim()}
                    onClick={() => {
                      const text = map[network].trim();
                      if (!text) return;
                      void navigator.clipboard.writeText(text).then(
                        () => toast.success(t.socialLinkCopied),
                        () => toast.error(t.profileSaveError),
                      );
                    }}
                  >
                    <ClipboardIcon />
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
