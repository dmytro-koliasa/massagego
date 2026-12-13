import { masseurProfileSchema } from "@/lib/validation/profile";
import { describe, expect, it } from "vitest";
import {
  filterCommunicationLanguageSuggestions,
  getCommunicationLanguageLabel,
  parseCommunicationLanguages,
  resolveCommunicationLanguageId,
  serializeCommunicationLanguages,
} from "@/lib/communication-languages";

describe("communication languages", () => {
  it("parses catalog ids and remaps legacy custom labels", () => {
    expect(
      parseCommunicationLanguages(
        '["uk","en","uk","custom:Polish","custom:невідома"]',
      ),
    ).toEqual(["uk", "en", "pl"]);
  });

  it("resolves aliases to catalog ids only", () => {
    expect(resolveCommunicationLanguageId("Українська")).toBe("uk");
    expect(resolveCommunicationLanguageId("English")).toBe("en");
    expect(resolveCommunicationLanguageId("polski")).toBe("pl");
    expect(resolveCommunicationLanguageId("made-up-language")).toBeNull();
  });

  it("round-trips serialization", () => {
    const raw = serializeCommunicationLanguages(["uk", "de"]);
    expect(parseCommunicationLanguages(raw)).toEqual(["uk", "de"]);
  });

  it("labels follow the site locale with capital letters", () => {
    expect(getCommunicationLanguageLabel("uk", "en")).toBe("Ukrainian");
    expect(getCommunicationLanguageLabel("uk", "uk")).toBe("Українська");
    expect(getCommunicationLanguageLabel("pl", "uk")).toBe("Польська");
  });

  it("suggests matching predefined languages and skips selected", () => {
    expect(
      filterCommunicationLanguageSuggestions("pol", "en", []).map((s) => s.id),
    ).toContain("pl");
    expect(
      filterCommunicationLanguageSuggestions("пол", "uk", ["pl"]).map(
        (s) => s.label,
      ),
    ).not.toContain("Польська");
  });
});

describe("masseur communication languages", () => {
  const languages = masseurProfileSchema.shape.communicationLanguages;

  it("allows existing accounts to omit languages and accepts catalog IDs", () => {
    expect(languages.parse(undefined)).toBeUndefined();
    expect(languages.parse(["en", "uk"])).toEqual(["en", "uk"]);
  });

  it("rejects empty, unknown and oversized selections", () => {
    for (const value of [[], ["unknown"], Array(9).fill("en")]) {
      expect(languages.safeParse(value).success).toBe(false);
    }
  });
});
