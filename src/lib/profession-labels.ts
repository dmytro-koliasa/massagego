/** Profession the masseur states (#285). Stored as a JSON string, like massage types. */

export const PROFESSION_LABEL_IDS = [
  "masseur",
  "rehabilitation_specialist",
  "physiotherapist",
  "manual_therapist",
  "osteopath",
] as const;

export type ProfessionLabelId = (typeof PROFESSION_LABEL_IDS)[number];

const professionLabelIdSet = new Set<string>(PROFESSION_LABEL_IDS);

export function isProfessionLabelId(value: string): value is ProfessionLabelId {
  return professionLabelIdSet.has(value);
}

/** Known ids only, in the constant order, duplicates dropped. */
export function normalizeProfessionLabels(
  values: readonly string[],
): ProfessionLabelId[] {
  const selected = new Set(values.filter(isProfessionLabelId));
  return PROFESSION_LABEL_IDS.filter((id) => selected.has(id));
}

export function serializeProfessionLabels(labels: readonly string[]): string {
  return JSON.stringify(normalizeProfessionLabels(labels));
}

export function parseProfessionLabels(
  raw: string | readonly string[] | null | undefined,
): ProfessionLabelId[] {
  if (raw == null || raw === "" || raw === "[]") return [];
  if (typeof raw !== "string") return normalizeProfessionLabels(raw);
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeProfessionLabels(
      parsed.filter((item): item is string => typeof item === "string"),
    );
  } catch {
    return [];
  }
}
