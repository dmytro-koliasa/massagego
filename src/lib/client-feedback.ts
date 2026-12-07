/** Private tags a masseur keeps about a client (#284). Ready-made ids only. */

export const CLIENT_TAG_IDS = ["on_time", "polite", "recommend"] as const;

export type ClientTagId = (typeof CLIENT_TAG_IDS)[number];

const clientTagIdSet = new Set<string>(CLIENT_TAG_IDS);

export function isClientTagId(value: string): value is ClientTagId {
  return clientTagIdSet.has(value);
}

/** Known ids only, in the constant order, duplicates dropped. */
export function normalizeClientTags(values: readonly string[]): ClientTagId[] {
  const selected = new Set(values.filter(isClientTagId));
  return CLIENT_TAG_IDS.filter((id) => selected.has(id));
}

/**
 * Accepts only known ids. An unknown id is rejected, not dropped,
 * so a free-text value cannot be stored by accident.
 */
export function clientTagsFromInput(
  values: readonly string[],
): { ok: true; tags: ClientTagId[] } | { ok: false } {
  if (values.some((value) => !isClientTagId(value))) return { ok: false };
  return { ok: true, tags: normalizeClientTags(values) };
}

export function parseClientTags(
  raw: string | readonly string[] | null | undefined,
): ClientTagId[] {
  if (raw == null || raw === "" || raw === "[]") return [];
  if (typeof raw !== "string") return normalizeClientTags(raw);
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeClientTags(
      parsed.filter((item): item is string => typeof item === "string"),
    );
  } catch {
    return [];
  }
}

export function serializeClientTags(tags: readonly string[]): string {
  return JSON.stringify(normalizeClientTags(tags));
}
