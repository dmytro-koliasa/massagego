import { dictionaries, type Locale } from "@/lib/i18n";

const pluralRules: Record<Locale, Intl.PluralRules> = {
  en: new Intl.PluralRules("en"),
  uk: new Intl.PluralRules("uk"),
};

/**
 * Label for a masseur's years of practice (#278). Empty stays hidden.
 * Zero is its own phrase; other counts follow the locale's plural rules.
 */
export function yearsOfExperienceLabel(
  years: number | null | undefined,
  locale: Locale,
): string | null {
  if (years == null || !Number.isInteger(years) || years < 0 || years > 60) {
    return null;
  }

  const copy = dictionaries[locale];
  if (years === 0) return copy.yearsExperienceZero;

  const category = pluralRules[locale].select(years);
  const template =
    category === "one"
      ? copy.yearsExperienceOne
      : category === "few"
        ? copy.yearsExperienceFew
        : copy.yearsExperienceMany;
  return template.replaceAll("{count}", String(years));
}
