export const COMMUNICATION_LANGUAGE_CATALOG = {
  uk: {
    en: "Ukrainian",
    uk: "Українська",
    aliases: ["українська", "украинский", "ukrainian", "ua"],
  },
  en: {
    en: "English",
    uk: "Англійська",
    aliases: ["english", "англійська", "английский"],
  },
  pl: {
    en: "Polish",
    uk: "Польська",
    aliases: ["polski", "польский", "польська"],
  },
  de: {
    en: "German",
    uk: "Німецька",
    aliases: ["deutsch", "немецкий", "німецька"],
  },
  fr: {
    en: "French",
    uk: "Французька",
    aliases: ["français", "francais", "французский", "французька"],
  },
  es: {
    en: "Spanish",
    uk: "Іспанська",
    aliases: ["español", "espanol", "испанский", "іспанська"],
  },
  it: {
    en: "Italian",
    uk: "Італійська",
    aliases: ["italiano", "итальянский", "італійська"],
  },
  pt: {
    en: "Portuguese",
    uk: "Португальська",
    aliases: ["português", "portugues", "португальский", "португальська"],
  },
  ro: {
    en: "Romanian",
    uk: "Румунська",
    aliases: ["română", "romana", "румынский", "румунська"],
  },
  hu: {
    en: "Hungarian",
    uk: "Угорська",
    aliases: ["magyar", "венгерский", "угорська"],
  },
  cs: {
    en: "Czech",
    uk: "Чеська",
    aliases: ["čeština", "cestina", "чешский", "чеська"],
  },
  sk: {
    en: "Slovak",
    uk: "Словацька",
    aliases: ["slovenčina", "slovencina", "словацкий", "словацька"],
  },
  bg: {
    en: "Bulgarian",
    uk: "Болгарська",
    aliases: ["български", "болгарский", "болгарська"],
  },
  hr: {
    en: "Croatian",
    uk: "Хорватська",
    aliases: ["hrvatski", "хорватский", "хорватська"],
  },
  sr: {
    en: "Serbian",
    uk: "Сербська",
    aliases: ["српски", "сербский", "сербська"],
  },
  lt: {
    en: "Lithuanian",
    uk: "Литовська",
    aliases: ["lietuvių", "lietuviu", "литовский", "литовська"],
  },
  lv: {
    en: "Latvian",
    uk: "Латиська",
    aliases: ["latviešu", "latviesu", "латышский", "латиська"],
  },
  et: {
    en: "Estonian",
    uk: "Естонська",
    aliases: ["eesti", "эстонский", "естонська"],
  },
  tr: {
    en: "Turkish",
    uk: "Турецька",
    aliases: ["türkçe", "turkce", "турецкий", "турецька"],
  },
  el: {
    en: "Greek",
    uk: "Грецька",
    aliases: ["ελληνικά", "греческий", "грецька"],
  },
  ka: {
    en: "Georgian",
    uk: "Грузинська",
    aliases: ["ქართული", "грузинский", "грузинська"],
  },
  hy: {
    en: "Armenian",
    uk: "Вірменська",
    aliases: ["հայերեն", "армянский", "вірменська"],
  },
  az: {
    en: "Azerbaijani",
    uk: "Азербайджанська",
    aliases: ["azərbaycan", "azerbaycan", "азербайджанский", "азербайджанська"],
  },
  ru: {
    en: "Russian",
    uk: "Російська",
    aliases: ["русский", "російська", "russian"],
  },
  ar: {
    en: "Arabic",
    uk: "Арабська",
    aliases: ["العربية", "арабский", "арабська"],
  },
  he: {
    en: "Hebrew",
    uk: "Іврит",
    aliases: ["עברית", "иврит", "іврит"],
  },
  zh: {
    en: "Chinese",
    uk: "Китайська",
    aliases: ["中文", "mandarin", "китайский", "китайська"],
  },
  ja: {
    en: "Japanese",
    uk: "Японська",
    aliases: ["日本語", "японский", "японська"],
  },
  ko: {
    en: "Korean",
    uk: "Корейська",
    aliases: ["한국어", "корейский", "корейська"],
  },
  vi: {
    en: "Vietnamese",
    uk: "В’єтнамська",
    aliases: ["tiếng việt", "tieng viet", "вьетнамский", "в’єтнамська"],
  },
  nl: {
    en: "Dutch",
    uk: "Нідерландська",
    aliases: ["nederlands", "голландский", "нідерландська"],
  },
  sv: {
    en: "Swedish",
    uk: "Шведська",
    aliases: ["svenska", "шведский", "шведська"],
  },
} as const;

export type CommunicationLanguageId =
  keyof typeof COMMUNICATION_LANGUAGE_CATALOG;

export type CommunicationLanguageValue = CommunicationLanguageId;

export const MAX_COMMUNICATION_LANGUAGES = 8;

const catalogIds = Object.keys(
  COMMUNICATION_LANGUAGE_CATALOG,
) as CommunicationLanguageId[];

const catalogIdSet = new Set<string>(catalogIds);

export function isCommunicationLanguageId(
  value: string,
): value is CommunicationLanguageId {
  return catalogIdSet.has(value);
}

export function isCommunicationLanguageValue(
  value: string,
): value is CommunicationLanguageValue {
  return isCommunicationLanguageId(value);
}

function readCustomLabel(raw: string) {
  try {
    return decodeURIComponent(raw).trim().replace(/\s+/g, " ");
  } catch {
    return raw.trim().replace(/\s+/g, " ");
  }
}

/** Map legacy free-text / aliases onto a catalog id. */
export function resolveCommunicationLanguageId(
  raw: string,
): CommunicationLanguageId | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isCommunicationLanguageId(trimmed)) return trimmed;

  if (trimmed.startsWith("custom:")) {
    return resolveCommunicationLanguageId(
      readCustomLabel(trimmed.slice("custom:".length)),
    );
  }

  const lower = trimmed.toLowerCase();
  for (const id of catalogIds) {
    const entry = COMMUNICATION_LANGUAGE_CATALOG[id];
    if (entry.en.toLowerCase() === lower) return id;
    if (entry.uk.toLowerCase() === lower) return id;
    if (entry.aliases.some((alias) => alias.toLowerCase() === lower)) {
      return id;
    }
  }
  return null;
}

export function parseCommunicationLanguages(
  raw: string | null | undefined,
): CommunicationLanguageValue[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return normalizeCommunicationLanguageList(parsed);
  } catch {
    return [];
  }
}

export function serializeCommunicationLanguages(
  values: CommunicationLanguageValue[],
) {
  return JSON.stringify(normalizeCommunicationLanguageList(values));
}

function normalizeCommunicationLanguageList(
  values: unknown[],
): CommunicationLanguageValue[] {
  const result: CommunicationLanguageValue[] = [];
  const seen = new Set<string>();

  for (const item of values) {
    if (typeof item !== "string") continue;
    const id = resolveCommunicationLanguageId(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    if (result.length >= MAX_COMMUNICATION_LANGUAGES) break;
  }

  return result;
}

export function getCommunicationLanguageLabel(
  value: string,
  locale: "en" | "uk",
) {
  if (!isCommunicationLanguageId(value)) return value;
  return COMMUNICATION_LANGUAGE_CATALOG[value][locale];
}

function suggestionMatches(
  query: string,
  id: CommunicationLanguageId,
) {
  const q = query.trim().toLowerCase();
  if (!q) return false;
  const entry = COMMUNICATION_LANGUAGE_CATALOG[id];
  if (entry.en.toLowerCase().includes(q)) return true;
  if (entry.uk.toLowerCase().includes(q)) return true;
  if (id.toLowerCase().includes(q)) return true;
  return entry.aliases.some((alias) => alias.toLowerCase().includes(q));
}

export type CommunicationLanguageSuggestion = {
  id: CommunicationLanguageId;
  label: string;
};

export function filterCommunicationLanguageSuggestions(
  query: string,
  locale: "en" | "uk",
  selected: CommunicationLanguageValue[],
  limit = 6,
): CommunicationLanguageSuggestion[] {
  const selectedSet = new Set(selected);
  const results: CommunicationLanguageSuggestion[] = [];

  for (const id of catalogIds) {
    if (selectedSet.has(id)) continue;
    if (!suggestionMatches(query, id)) continue;
    results.push({
      id,
      label: getCommunicationLanguageLabel(id, locale),
    });
    if (results.length >= limit) break;
  }

  return results;
}
