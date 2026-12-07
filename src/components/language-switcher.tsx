"use client";

import { useRouter, usePathname } from "next/navigation";
import {
  persistLanguagePreference,
  useLanguage,
} from "@/components/language-provider";
import type { Locale } from "@/lib/i18n";
import { pairedMarketingPath } from "@/lib/i18n/routing";

type Tone = "default" | "onDark";
type Mode = "cookie" | "url";

export function LanguageSwitcher({
  tone = "default",
  mode = "cookie",
}: {
  tone?: Tone;
  mode?: Mode;
}) {
  const { locale, setLocale, t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname() || "/";
  const onDark = tone === "onDark";

  function select(next: Locale) {
    if (mode === "url") {
      persistLanguagePreference(next);
      const href = pairedMarketingPath(pathname, next);
      if (href !== pathname) {
        router.push(href);
      }
      return;
    }
    setLocale(next);
  }

  return (
    <div
      role="group"
      aria-label={t.languageLabel}
      className={`inline-flex h-11 items-stretch rounded-lg p-0.5 ${
        onDark
          ? "border border-white/20 bg-white/10 text-white"
          : "border border-surface-border bg-accent-soft text-foreground"
      }`}
    >
      <LangOption
        active={locale === "uk"}
        label={t.ukrainian}
        onSelect={() => select("uk")}
        onDark={onDark}
      />
      <LangOption
        active={locale === "en"}
        label={t.english}
        onSelect={() => select("en")}
        onDark={onDark}
      />
    </div>
  );
}

function LangOption({
  active,
  label,
  onSelect,
  onDark,
}: {
  active: boolean;
  label: string;
  onSelect: () => void;
  onDark: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`rounded-md px-2.5 sm:px-3.5 text-sm font-medium tracking-[0.04em] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
        active
          ? onDark
            ? "bg-white text-[#141413]"
            : "bg-surface text-foreground shadow-sm"
          : onDark
            ? "text-white/70 hover:text-white"
            : "text-foreground/75 hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
}
