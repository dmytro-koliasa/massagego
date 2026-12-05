import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  PREVIEW_ACCENT,
  PREVIEW_BACKGROUND,
  PREVIEW_FONT_FILE,
  PREVIEW_SIZE,
  initialsPreviewImage,
} from "@/lib/seo/initials-preview";

async function png(initials: string) {
  const response = initialsPreviewImage(initials);
  expect(response.headers.get("content-type")).toBe("image/png");
  return Buffer.from(await response.arrayBuffer());
}

function channels(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

describe("initials preview image (#235)", () => {
  it("is a PNG of the Open Graph size", async () => {
    const bytes = await png("ОК");
    expect(bytes.subarray(1, 4).toString()).toBe("PNG");
    expect(bytes.readUInt32BE(16)).toBe(PREVIEW_SIZE.width);
    expect(bytes.readUInt32BE(20)).toBe(PREVIEW_SIZE.height);
  });

  it("draws different Cyrillic letters differently", async () => {
    // A missing glyph is drawn as the same box for every letter, so initials
    // with letters the font lacks would give byte-identical images. (Latin
    // "OK" is left out on purpose: it looks the same as Cyrillic "ОК".)
    const images = await Promise.all(["ОК", "ЇІ", "ЄҐ", "ДЖ", "AB"].map(png));
    const distinct = new Set(images.map((bytes) => bytes.toString("base64")));
    expect(distinct.size).toBe(5);
  });

  it("needs no network to draw Cyrillic", async () => {
    // A glyph missing from every font makes the renderer look for one online.
    const online = vi.fn(async () => {
      throw new Error("network is not allowed");
    });
    const original = globalThis.fetch;
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
      String(input).startsWith("data:")
        ? original(input, init)
        : online()) as typeof fetch;
    try {
      await png("ЇІ");
      await png("ЄҐ");
    } finally {
      globalThis.fetch = original;
    }
    expect(online).not.toHaveBeenCalled();
  });

  it("uses the colours of the catalog placeholder", () => {
    const css = readFileSync(
      path.join(process.cwd(), "src", "app", "globals.css"),
      "utf8",
    );
    const light = css.slice(css.indexOf(":root"), css.indexOf("}", css.indexOf(":root")));
    const accent = /--accent:\s*(#[0-9a-f]{6})/i.exec(light)?.[1];
    const background = /--background:\s*(#[0-9a-f]{6})/i.exec(light)?.[1];
    const soft = /--accent-soft:\s*rgba\(([^)]+)\)/i.exec(light)?.[1];
    expect(accent?.toLowerCase()).toBe(PREVIEW_ACCENT);

    const [r, g, b, alpha] = soft!.split(",").map((part) => Number(part));
    const base = channels(background!);
    const mixed = [r, g, b].map((value, i) =>
      Math.round(value * alpha + base[i] * (1 - alpha)),
    );
    const expected = channels(PREVIEW_BACKGROUND);
    mixed.forEach((value, i) => {
      expect(Math.abs(value - expected[i])).toBeLessThanOrEqual(1);
    });
  });

  it("ships a font that covers the Ukrainian letters", () => {
    const font = readFileSync(PREVIEW_FONT_FILE);
    // A TrueType file starts with the 0x00010000 version tag.
    expect(font.readUInt32BE(0)).toBe(0x00010000);
    expect(font.length).toBeLessThan(150 * 1024);
    // Glyph coverage was checked when the subset was built (fontTools): Ї І Є Ґ
    // ї і є ґ, А я, Latin A z, hyphen. The tests above guard the rendering.
  });
});
