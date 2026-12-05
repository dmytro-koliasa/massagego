import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RESERVED_SLUGS, isReservedSlug } from "@/lib/reserved-slugs";

const MASSEUR_PAGES = path.join(process.cwd(), "src", "app", "(portal)", "masseur");

describe("reserved slugs (#235)", () => {
  it("reserves the name of every static folder under /masseur", () => {
    // Route groups "(x)", dynamic "[x]" and private "_x" folders are not URLs.
    const staticSegments = readdirSync(MASSEUR_PAGES, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => !/^[([_]/.test(name));

    expect(staticSegments.length).toBeGreaterThan(0);
    for (const segment of staticSegments) {
      expect(
        isReservedSlug(segment),
        `add "${segment}" to RESERVED_SLUGS (src/lib/reserved-slugs.ts) and check existing slugs`,
      ).toBe(true);
    }
  });

  it("does not reserve more than it needs to", () => {
    expect(RESERVED_SLUGS).toEqual(["login", "dashboard", "notifications"]);
    expect(isReservedSlug("olena-kovalenko")).toBe(false);
    expect(isReservedSlug("login-2")).toBe(false);
  });
});
