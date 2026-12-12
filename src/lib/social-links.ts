/** Fixed social network catalog for #310 profile links. */

export const SOCIAL_NETWORK_IDS = [
  "instagram",
  "telegram",
  "facebook",
  "tiktok",
  "youtube",
  "website",
] as const;

export type SocialNetworkId = (typeof SOCIAL_NETWORK_IDS)[number];

export const SOCIAL_URL_MAX = 300;

export type SocialLink = {
  network: SocialNetworkId;
  url: string;
};

/** Guest/public DTO: network ids only (no URLs). */
export type SocialNetworkPublic = {
  network: SocialNetworkId;
};

const networkSet = new Set<string>(SOCIAL_NETWORK_IDS);

export function isSocialNetworkId(value: unknown): value is SocialNetworkId {
  return typeof value === "string" && networkSet.has(value);
}

/**
 * Validate and normalize a social URL. Empty/whitespace → null (clear).
 * Only absolute https URLs ≤ SOCIAL_URL_MAX.
 */
export function normalizeSocialUrl(
  raw: string | null | undefined,
): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > SOCIAL_URL_MAX) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  return parsed.href;
}

export function isValidSocialUrl(raw: string | null | undefined): boolean {
  if (raw == null) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return normalizeSocialUrl(trimmed) !== null;
}

/** Parse stored JSON; drop unknown networks and invalid URLs; one URL per network. */
export function parseSocialLinks(raw: string | null | undefined): SocialLink[] {
  if (!raw?.trim()) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];

  const byNetwork = new Map<SocialNetworkId, string>();
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const network = (item as { network?: unknown }).network;
    const url = (item as { url?: unknown }).url;
    if (!isSocialNetworkId(network) || typeof url !== "string") continue;
    const normalized = normalizeSocialUrl(url);
    if (!normalized) continue;
    if (!byNetwork.has(network)) {
      byNetwork.set(network, normalized);
    }
  }

  return SOCIAL_NETWORK_IDS.flatMap((network) => {
    const url = byNetwork.get(network);
    return url ? [{ network, url }] : [];
  });
}

export function serializeSocialLinks(links: SocialLink[]): string {
  const cleaned = parseSocialLinks(JSON.stringify(links));
  return JSON.stringify(cleaned);
}

/**
 * Build stored JSON from a partial map (network → url string).
 * Empty / invalid values omit that network.
 */
export function socialLinksFromInput(
  input: Partial<Record<SocialNetworkId, string | null | undefined>> | SocialLink[],
): SocialLink[] {
  if (Array.isArray(input)) {
    return parseSocialLinks(JSON.stringify(input));
  }
  const links: SocialLink[] = [];
  for (const network of SOCIAL_NETWORK_IDS) {
    const normalized = normalizeSocialUrl(input[network]);
    if (normalized) links.push({ network, url: normalized });
  }
  return links;
}

export function socialNetworksPublic(links: SocialLink[]): SocialNetworkPublic[] {
  return links.map(({ network }) => ({ network }));
}

/** Zod-friendly: array of { network, url } with catalog + https rules. */
export function refineSocialLinksInput(
  value: unknown,
): value is SocialLink[] {
  if (!Array.isArray(value)) return false;
  if (value.length > SOCIAL_NETWORK_IDS.length) return false;
  const seen = new Set<SocialNetworkId>();
  for (const item of value) {
    if (!item || typeof item !== "object") return false;
    const network = (item as { network?: unknown }).network;
    const url = (item as { url?: unknown }).url;
    if (!isSocialNetworkId(network) || typeof url !== "string") return false;
    if (seen.has(network)) return false;
    seen.add(network);
    if (!normalizeSocialUrl(url)) return false;
  }
  return true;
}
