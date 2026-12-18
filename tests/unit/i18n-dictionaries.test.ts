/**
 * #229 — the English and Ukrainian dictionaries have the same structure.
 */
import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/en";
import { uk } from "@/lib/i18n/uk";
import { dictionaryProblems } from "./helpers/dictionary-diff";

/** A copy of the dictionary without its first key. */
function withoutFirstKey(dictionary: Record<string, unknown>) {
  const [first, ...rest] = Object.entries(dictionary);
  return { removed: first[0], copy: Object.fromEntries(rest) };
}

describe("i18n dictionaries", () => {
  it("English and Ukrainian match", () => {
    expect(dictionaryProblems({ en, uk })).toEqual([]);
  });

  it("keeps the account deletion texts readable in Ukrainian", () => {
    for (const text of [
      uk.deleteResultTitle,
      uk.deleteResultText,
      uk.deleteResultFilesPending,
      uk.deleteResultRetention,
      uk.deleteAccountIoPending,
    ]) {
      expect(text).toMatch(/[а-яіїєґ]/i);
      expect(text).not.toContain("??");
    }
  });

  it("reports a key removed from the Ukrainian dictionary", () => {
    const { removed, copy } = withoutFirstKey(uk);
    expect(dictionaryProblems({ en, uk: copy })).toEqual([
      `${removed}: missing in uk`,
    ]);
  });

  it("reports a key removed from the English dictionary", () => {
    const { removed, copy } = withoutFirstKey(en);
    expect(dictionaryProblems({ en: copy, uk })).toEqual([
      `${removed}: missing in en`,
    ]);
  });

  it("compares nested objects, arrays and value types", () => {
    expect(
      dictionaryProblems({
        en: { menu: { title: "Menu" }, steps: ["a", "b"], count: "1" },
        uk: { menu: {}, steps: ["а"], count: 1 },
      }),
    ).toEqual([
      "menu.title: missing in uk",
      "steps: 2 items in en, 1 in uk",
      "count: string in en, number in uk",
    ]);
    expect(
      dictionaryProblems({ en: { list: ["a"] }, uk: { list: { 0: "а" } } }),
    ).toEqual(["list: array in en, object in uk"]);
  });

  it("reports empty strings", () => {
    expect(
      dictionaryProblems({ en: { title: " " }, uk: { title: "" } }),
    ).toEqual(["title: empty in en", "title: empty in uk"]);
  });

  it("reports different placeholders and ignores their order", () => {
    expect(
      dictionaryProblems({
        en: { a: "Call {phone}", b: "{n} of {total}", c: "{n} and {n}" },
        uk: { a: "Телефонуйте {tel}", b: "Усього {total}: {n}", c: "{n}" },
      }),
    ).toEqual([
      "a: placeholders {phone} in en, {tel} in uk",
      "c: placeholders {n} {n} in en, {n} in uk",
    ]);
  });
});
