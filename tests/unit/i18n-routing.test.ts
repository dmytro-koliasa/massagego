import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOCALE,
  hreflangLanguages,
  internalLocalePath,
  isNonMarketingPath,
  localeFromPathname,
  localizeMarketingPath,
  pairedMarketingPath,
  publicMasseurPath,
  readLocaleCookie,
  stripLocalePrefix,
} from "@/lib/i18n/routing";

describe("i18n routing (#272)", () => {
  it("defaults empty cookie storage to Ukrainian", () => {
    expect(DEFAULT_LOCALE).toBe("uk");
    expect(readLocaleCookie(undefined)).toBe("uk");
    expect(readLocaleCookie("en")).toBe("en");
  });

  it("localizes marketing paths with Ukrainian unprefixed", () => {
    expect(localizeMarketingPath("/", "uk")).toBe("/");
    expect(localizeMarketingPath("/privacy", "uk")).toBe("/privacy");
    expect(localizeMarketingPath("/", "en")).toBe("/en");
    expect(localizeMarketingPath("/privacy", "en")).toBe("/en/privacy");
    expect(publicMasseurPath("olena", "uk")).toBe("/masseur/olena");
    expect(publicMasseurPath("olena", "en")).toBe("/en/masseur/olena");
  });

  it("builds switcher pairs and strips /en", () => {
    expect(pairedMarketingPath("/privacy", "en")).toBe("/en/privacy");
    expect(pairedMarketingPath("/en/privacy", "uk")).toBe("/privacy");
    expect(stripLocalePrefix("/en/masseur/x")).toBe("/masseur/x");
    expect(localeFromPathname("/en/terms")).toBe("en");
    expect(localeFromPathname("/terms")).toBe("uk");
  });

  it("exposes hreflang with x-default on Ukrainian", () => {
    expect(hreflangLanguages("/privacy")).toEqual({
      uk: "/privacy",
      en: "/en/privacy",
      "x-default": "/privacy",
    });
  });

  it("rewrites internal default-locale paths", () => {
    expect(internalLocalePath("/", "uk")).toBe("/uk");
    expect(internalLocalePath("/privacy", "uk")).toBe("/uk/privacy");
  });

  it("keeps portals and APIs off the marketing rewrite", () => {
    expect(isNonMarketingPath("/client")).toBe(true);
    expect(isNonMarketingPath("/masseur/login")).toBe(true);
    expect(isNonMarketingPath("/masseur/dashboard")).toBe(true);
    expect(isNonMarketingPath("/api/bookings")).toBe(true);
    expect(isNonMarketingPath("/account-deleted")).toBe(true);
    expect(isNonMarketingPath("/account-deleted/pending")).toBe(true);
    expect(isNonMarketingPath("/masseur/olena")).toBe(false);
    expect(isNonMarketingPath("/privacy")).toBe(false);
  });
});
