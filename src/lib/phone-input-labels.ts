import type { Labels } from "react-phone-number-input";
import ukrainian from "react-phone-number-input/locale/ua.json";
import type { Locale } from "@/lib/i18n";

/**
 * Labels for `react-phone-number-input` (#264). The library names the country
 * list and its countries in English unless it gets `labels`; its Ukrainian
 * locale file is called `ua`. Not `Intl.DisplayNames`: Node and Chromium spell
 * a few countries differently, which breaks hydration.
 */
const labelsCache = new Map<string, Labels>();

/** Same object for the same input, so the field does not re-render for nothing. */
export function phoneInputLabels(locale: Locale, countryLabel: string): Labels {
  const key = `${locale}:${countryLabel}`;
  const cached = labelsCache.get(key);
  if (cached) return cached;
  const labels: Labels =
    locale === "uk"
      ? { ...ukrainian, country: countryLabel }
      : { country: countryLabel };
  labelsCache.set(key, labels);
  return labels;
}
