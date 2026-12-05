import { describe, expect, it } from "vitest";
import { initialsFromName } from "@/lib/initials";

describe("initialsFromName (#235)", () => {
  it("takes the first letters of the first two words", () => {
    expect(initialsFromName("Олена Коваленко")).toBe("ОК");
    expect(initialsFromName("Olena Kovalenko")).toBe("OK");
    expect(initialsFromName("Коваленко Олена Іванівна")).toBe("КО");
  });

  it("keeps Ukrainian letters", () => {
    expect(initialsFromName("Їжак Іван")).toBe("ЇІ");
    expect(initialsFromName("Єва Ґудзь")).toBe("ЄҐ");
    expect(initialsFromName("їжак іван")).toBe("ЇІ");
  });

  it("treats a hyphenated name as one word", () => {
    expect(initialsFromName("Анна-Марія Коваль")).toBe("АК");
    expect(initialsFromName("Анна-Марія")).toBe("АН");
  });

  it("takes two letters from a single word", () => {
    expect(initialsFromName("Олена")).toBe("ОЛ");
    expect(initialsFromName("O")).toBe("O");
  });

  it("ignores extra spaces", () => {
    expect(initialsFromName("  Олена   Коваленко  ")).toBe("ОК");
  });

  it("falls back to a question mark", () => {
    expect(initialsFromName("")).toBe("?");
    expect(initialsFromName("   ")).toBe("?");
    expect(initialsFromName(null)).toBe("?");
    expect(initialsFromName(undefined)).toBe("?");
  });

  it("does not cut a letter outside the basic plane in half", () => {
    expect(initialsFromName("𝒜lice")).toBe("𝒜L");
  });
});
