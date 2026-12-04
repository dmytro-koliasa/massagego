/**
 * #252 — every CSS variable the app reads is declared somewhere.
 * An undefined variable makes the whole declaration invalid, so the style
 * is silently dropped (the radius of the controls was lost this way).
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const srcDir = path.resolve(__dirname, "../../src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(tsx?|css)$/.test(entry.name) ? [full] : [];
  });
}

const sources = sourceFiles(srcDir).map((file) => ({
  file: path.relative(srcDir, file).replaceAll("\\", "/"),
  text: readFileSync(file, "utf8"),
}));

/** `--name: value;` in a stylesheet, or `variable: '--name'` for next/font. */
const declared = new Set(
  sources.flatMap(({ file, text }) =>
    file.endsWith(".css")
      ? [...text.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1])
      : [...text.matchAll(/variable:\s*['"](--[a-z0-9-]+)['"]/g)].map(
          (match) => match[1],
        ),
  ),
);

describe("CSS variables", () => {
  it("finds declared variables", () => {
    expect(declared.has("--accent")).toBe(true);
    expect(declared.has("--font-sans-family")).toBe(true);
  });

  it("reads no variable that is not declared", () => {
    const undeclared = sources.flatMap(({ file, text }) =>
      [...text.matchAll(/var\((--[a-z0-9-]+)/g)]
        .map((match) => match[1])
        .filter((name) => !declared.has(name))
        .map((name) => `${file}: ${name}`),
    );
    expect([...new Set(undeclared)]).toEqual([]);
  });
});
