"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Button } from "@/components/form/button";
import { FieldLabel } from "@/components/form/field-label";
import { Input } from "@/components/form/input";
import { useLanguage } from "@/components/language-provider";
import type { CanonicalCity } from "@/lib/city";
import {
  portalRequestHeaders,
  type PublicPortal,
} from "@/lib/portals";
import { CITY_MAX, CITY_QUERY_MIN } from "@/lib/validation";

type CitySuggestion = {
  id: string;
  placeId: string;
  countryCode: string;
  label: string;
  detail: string;
  nameEn: string;
  nameUk: string;
  lat: number | null;
  lon: number | null;
  timeZone?: string | null;
};

type CityAutocompleteProps = {
  value: string;
  onChange: (value: string) => void;
  onSelectCity?: (city: CanonicalCity | null) => void;
  placeholder: string;
  label: string;
  lang: "en" | "uk";
  required?: boolean;
  /** Dual-session hint for authenticated profile/dashboard fetches (#113). */
  portal?: PublicPortal;
  /** Field caption size — matches `FieldLabel` (`sm` default, `md` = 16px bold). */
  labelSize?: "sm" | "md";
  /** Extra classes for the city text input (e.g. larger type on client profile). */
  inputClassName?: string;
};

/**
 * Explicit city search (#113 / H2).
 * Does not call Nominatim on every keystroke — only Search / Enter.
 */
export function CityAutocomplete({
  value,
  onChange,
  onSelectCity,
  placeholder,
  label,
  lang,
  required = false,
  portal,
  labelSize = "sm",
  inputClassName = "",
}: CityAutocompleteProps) {
  const { t } = useLanguage();
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Client-only flag for E2E: wait until handlers are attached (no setState-in-effect).
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [suggestions, setSuggestions] = useState<CitySuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  async function runSearch() {
    // Prefer controlled value; fall back to the live DOM value so automation
    // that updates the input without React onChange can still search.
    const liveQuery =
      value.trim() || inputRef.current?.value.trim() || "";
    if (liveQuery.length < CITY_QUERY_MIN || loading) {
      return;
    }

    setLoading(true);
    setSearched(false);
    setError(null);
    setOpen(true);

    try {
      const headers = portal ? portalRequestHeaders(portal) : undefined;
      const response = await fetch(
        `/api/geocode/city?q=${encodeURIComponent(liveQuery)}&lang=${lang}`,
        { headers },
      );
      if (response.status === 429) {
        const data = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        setSuggestions([]);
        setError(data?.message ?? t.citySearchRateLimited);
        setSearched(true);
        return;
      }
      if (!response.ok) {
        setSuggestions([]);
        setError(t.citySearchError);
        setSearched(true);
        return;
      }
      const data = (await response.json()) as {
        results?: CitySuggestion[];
      };
      setSuggestions(data.results ?? []);
      setSearched(true);
    } catch {
      setSuggestions([]);
      setError(t.citySearchError);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  }

  function pickSuggestion(item: CitySuggestion) {
    onChange(item.label);
    if (inputRef.current) inputRef.current.value = item.label;
    onSelectCity?.({
      placeId: item.placeId,
      countryCode: item.countryCode,
      nameEn: item.nameEn || item.label,
      nameUk: item.nameUk || item.label,
      lat: item.lat,
      lon: item.lon,
      timeZone: item.timeZone ?? null,
    });
    setSuggestions([]);
    setOpen(false);
    setSearched(false);
    setError(null);
  }

  return (
    <div
      ref={wrapRef}
      className="relative block text-left"
      data-testid="city-autocomplete"
      data-hydrated={hydrated ? "true" : "false"}
    >
      <FieldLabel required={required} size={labelSize}>
        {label}
      </FieldLabel>
      <div className="relative">
        <div className="flex items-center">
          <Input
            ref={inputRef}
            type="text"
            required={required}
            role="combobox"
            aria-expanded={open && suggestions.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            autoComplete="off"
            data-testid="city-search-input"
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              onSelectCity?.(null);
              setSuggestions([]);
              setSearched(false);
              setError(null);
              setOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void runSearch();
              }
            }}
            onFocus={() => {
              if (suggestions.length > 0 || searched || error) setOpen(true);
            }}
            placeholder={placeholder}
            maxLength={CITY_MAX}
            fullWidth
            className={[
              "min-w-0 flex-1 rounded-l-[var(--radius-control)] rounded-r-none border-r-0",
              inputClassName,
            ]
              .filter(Boolean)
              .join(" ")}
          />
          <Button
            data-testid="city-search-button"
            loading={loading}
            loadingLabel={t.authPleaseWait}
            className="rounded-l-none"
            onClick={() => {
              void runSearch();
            }}
          >
            {t.citySearchAction}
          </Button>
        </div>

        <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm text-muted">
          <p>{t.citySearchHint}</p>
          <p>
            {t.citySearchData}{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-sm text-foreground underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              © OpenStreetMap
            </a>
          </p>
        </div>

        {open && (suggestions.length > 0 || loading || searched || error) ? (
          <ul
            id={listId}
            role="listbox"
            className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-auto rounded-lg border border-surface-border bg-surface py-1 shadow-lg"
          >
            {error ? (
              <li className="px-3 py-2 text-sm text-muted">{error}</li>
            ) : loading && suggestions.length === 0 ? (
              <li className="px-3 py-2 text-sm text-muted">…</li>
            ) : suggestions.length === 0 ? (
              <li className="px-3 py-2 text-sm text-muted">{t.citySearchEmpty}</li>
            ) : (
              suggestions.map((item) => (
                <li
                  key={item.id}
                  role="option"
                  aria-selected={
                    item.label === value ||
                    item.nameEn === value ||
                    item.nameUk === value
                  }
                >
                  <button
                    type="button"
                    className="flex w-full flex-col gap-0.5 px-3 py-2 text-left transition hover:bg-accent-soft"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pickSuggestion(item)}
                  >
                    <span className="text-sm text-foreground">{item.label}</span>
                    <span className="text-xs text-muted">{item.detail}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
