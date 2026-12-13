import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CommunicationLanguageList } from "@/components/communication-language-list";
import { LanguageProvider } from "@/components/language-provider";
import { parseCommunicationLanguages } from "@/lib/communication-languages";

function renderList(raw: string | null, locale: "uk" | "en", asSection = false) {
  return renderToStaticMarkup(
    createElement(
      LanguageProvider,
      { initialLocale: locale } as ComponentProps<typeof LanguageProvider>,
      createElement(CommunicationLanguageList, {
        asSection,
        languages: parseCommunicationLanguages(raw),
      }),
    ),
  );
}

describe("read-only communication languages (#357)", () => {
  it("renders one section heading and no empty card on the public profile", () => {
    const html = renderList('["en"]', "uk", true);
    expect(html).toMatch(/<section[^>]*>.*<h2[^>]*>Мови спілкування<\/h2>.*Англійська.*<\/section>/);
    expect(html).not.toContain("<p");
    expect(renderList("[]", "uk", true)).toBe("");
  });

  it.each([null, "[]", "bad json", '["unknown"]'])("omits empty lists (%s)", raw => {
    expect(renderList(raw, "uk")).toBe("");
  });

  it("localizes a registration language independently of the interface language", () => {
    const html = renderList('["en"]', "uk");
    expect(html).toContain("Мови спілкування");
    expect(html).toContain("Англійська");
    expect(html).not.toContain("<button");
  });

  it("keeps the saved order and omits the toggle for three badges", () => {
    const html = renderList('["pl","it","uk"]', "en");
    expect(html).toContain("Communication languages");
    expect(html).toMatch(/Polish.*Italian.*Ukrainian/);
    expect(html).not.toContain("<button");
  });
});
