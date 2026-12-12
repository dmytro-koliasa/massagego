import { describe, expect, it } from "vitest";
import {
  normalizeSocialUrl,
  parseSocialLinks,
  refineSocialLinksInput,
  serializeSocialLinks,
  socialLinksFromInput,
  socialNetworksPublic,
  SOCIAL_URL_MAX,
} from "@/lib/social-links";

describe("normalizeSocialUrl (#310)", () => {
  it("accepts https URLs and returns href", () => {
    expect(normalizeSocialUrl("https://instagram.com/demo")).toBe(
      "https://instagram.com/demo",
    );
  });

  it("trims and rejects empty", () => {
    expect(normalizeSocialUrl("  ")).toBeNull();
    expect(normalizeSocialUrl("")).toBeNull();
    expect(normalizeSocialUrl(null)).toBeNull();
  });

  it("rejects http, relative, and dangerous schemes", () => {
    expect(normalizeSocialUrl("http://instagram.com/demo")).toBeNull();
    expect(normalizeSocialUrl("/relative")).toBeNull();
    expect(normalizeSocialUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeSocialUrl("data:text/html,hi")).toBeNull();
  });

  it("rejects overlong URLs", () => {
    const long = `https://example.com/${"a".repeat(SOCIAL_URL_MAX)}`;
    expect(long.length).toBeGreaterThan(SOCIAL_URL_MAX);
    expect(normalizeSocialUrl(long)).toBeNull();
  });

  it("rejects URLs with userinfo", () => {
    expect(normalizeSocialUrl("https://user:pass@example.com/x")).toBeNull();
  });
});

describe("parseSocialLinks / serialize (#310)", () => {
  it("round-trips a valid catalog list", () => {
    const links = [
      { network: "instagram" as const, url: "https://instagram.com/a" },
      { network: "telegram" as const, url: "https://t.me/b" },
    ];
    const raw = serializeSocialLinks(links);
    expect(parseSocialLinks(raw)).toEqual(links);
  });

  it("drops unknown networks, invalid urls, and duplicates", () => {
    const raw = JSON.stringify([
      { network: "myspace", url: "https://example.com/x" },
      { network: "instagram", url: "http://bad.example" },
      { network: "instagram", url: "https://instagram.com/first" },
      { network: "instagram", url: "https://instagram.com/second" },
      { network: "website", url: "https://example.com" },
    ]);
    expect(parseSocialLinks(raw)).toEqual([
      { network: "instagram", url: "https://instagram.com/first" },
      { network: "website", url: "https://example.com/" },
    ]);
  });

  it("returns [] for garbage JSON", () => {
    expect(parseSocialLinks("not-json")).toEqual([]);
    expect(parseSocialLinks("{}")).toEqual([]);
    expect(parseSocialLinks(null)).toEqual([]);
  });
});

describe("socialLinksFromInput / public (#310)", () => {
  it("builds from a partial map and omits empties", () => {
    expect(
      socialLinksFromInput({
        instagram: "https://instagram.com/x",
        telegram: "  ",
        facebook: "http://facebook.com/x",
      }),
    ).toEqual([{ network: "instagram", url: "https://instagram.com/x" }]);
  });

  it("strips urls for the public DTO", () => {
    expect(
      socialNetworksPublic([
        { network: "youtube", url: "https://youtube.com/@x" },
      ]),
    ).toEqual([{ network: "youtube" }]);
  });
});

describe("refineSocialLinksInput (#310)", () => {
  it("accepts a clean array", () => {
    expect(
      refineSocialLinksInput([
        { network: "tiktok", url: "https://tiktok.com/@x" },
      ]),
    ).toBe(true);
  });

  it("rejects duplicates and bad urls", () => {
    expect(
      refineSocialLinksInput([
        { network: "tiktok", url: "https://tiktok.com/@a" },
        { network: "tiktok", url: "https://tiktok.com/@b" },
      ]),
    ).toBe(false);
    expect(
      refineSocialLinksInput([
        { network: "website", url: "http://example.com" },
      ]),
    ).toBe(false);
  });
});
