/**
 * #241 — the web manifest points to icon files that exist and have the declared size.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

const root = path.resolve(__dirname, "../..");

/** Width and height from a PNG header. */
function pngSize(file: string) {
  const bytes = readFileSync(file);
  expect(bytes.subarray(1, 4).toString("ascii")).toBe("PNG");
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

describe("app icons", () => {
  const web = manifest();

  it("describes the app", () => {
    expect(web).toMatchObject({
      name: "MassageGo",
      short_name: "MassageGo",
      start_url: "/",
      display: "standalone",
      theme_color: "#7e22ce",
      background_color: "#f5f2f8",
    });
  });

  it("lists 192 and 512 icons plus a maskable one", () => {
    const icons = web.icons ?? [];
    expect(
      icons.map((icon) => `${icon.sizes} ${icon.purpose ?? "any"}`).sort(),
    ).toEqual(["192x192 any", "512x512 any", "512x512 maskable"]);
  });

  it("points every icon to a PNG of the declared size", () => {
    for (const icon of web.icons ?? []) {
      const file = path.join(root, "public", icon.src);
      expect(existsSync(file), icon.src).toBe(true);
      expect(pngSize(file), icon.src).toBe(icon.sizes);
    }
  });

  it("has the browser and Apple icons", () => {
    expect(existsSync(path.join(root, "src/app/icon.svg"))).toBe(true);
    expect(existsSync(path.join(root, "src/app/favicon.ico"))).toBe(true);
    expect(pngSize(path.join(root, "src/app/apple-icon.png"))).toBe("180x180");
  });

  it("keeps the default Create Next App images out of public", () => {
    for (const name of [
      "file.svg",
      "globe.svg",
      "next.svg",
      "vercel.svg",
      "window.svg",
    ]) {
      expect(existsSync(path.join(root, "public", name)), name).toBe(false);
    }
  });
});
