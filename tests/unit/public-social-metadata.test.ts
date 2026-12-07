/**
 * #211 — social metadata and site JSON-LD for public pages.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { serializeJsonLd, siteJsonLd } from "@/lib/seo/json-ld";
import { publicPageMetadata } from "@/lib/seo/public-metadata";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("publicPageMetadata social tags (#211)", () => {
  it("emits localized Open Graph and Twitter tags with absolute URLs", () => {
    vi.stubEnv("SITE_URL", "https://www.example.com");

    const metadata = publicPageMetadata("/privacy", "uk");

    expect(metadata.openGraph).toMatchObject({
      type: "website",
      siteName: "MassageGo",
      locale: "uk_UA",
      title: metadata.title,
      description: metadata.description,
      url: "https://www.example.com/privacy",
      images: [{ url: "https://www.example.com/media/hero.jpg" }],
    });
    expect(metadata.alternates?.languages).toEqual({
      uk: "https://www.example.com/privacy",
      en: "https://www.example.com/en/privacy",
      "x-default": "https://www.example.com/privacy",
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: metadata.title,
    });
  });

  it("omits URL and image when no public origin is configured", () => {
    vi.stubEnv("SITE_URL", "");
    vi.stubEnv("AUTH_URL", "");

    const metadata = publicPageMetadata("/", "en");

    expect(metadata.openGraph).not.toHaveProperty("url");
    expect(metadata.openGraph).not.toHaveProperty("images");
    expect(metadata.twitter).toMatchObject({ card: "summary" });
  });
});

describe("siteJsonLd (#211)", () => {
  it("describes only the organization and website", () => {
    const data = siteJsonLd({ SITE_URL: "https://www.example.com" });

    expect(data?.["@graph"].map((node) => node["@type"])).toEqual([
      "Organization",
      "WebSite",
    ]);
    expect(data?.["@graph"][0]).toEqual({
      "@type": "Organization",
      "@id": "https://www.example.com/#organization",
      name: "MassageGo",
      url: "https://www.example.com/",
    });
  });

  it("returns null without an origin", () => {
    expect(siteJsonLd({})).toBeNull();
  });

  it("escapes markup so the script element cannot be closed", () => {
    const serialized = serializeJsonLd({ name: "</script><b>" });

    expect(serialized).not.toContain("<");
    expect(JSON.parse(serialized)).toEqual({ name: "</script><b>" });
  });
});
