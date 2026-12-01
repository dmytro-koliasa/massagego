/**
 * #244 — the colour tables in docs/design.md match globals.css.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseThemeVariables } from "./helpers/theme-contrast";

const read = (file: string) =>
  readFileSync(path.resolve(__dirname, "../..", file), "utf8");
const guide = read("docs/design.md").replace(/\r\n/g, "\n");
const variables = parseThemeVariables(read("src/app/globals.css"));

/** Rows like "| `--accent` | `#7e22ce` | `#e879f9` | Use |"; a dash means unchanged. */
const rows = [
  ...guide.matchAll(/^\| `(--[a-z-]+)` \| (`[^|]+`|—) \| (`[^|]+`|—) \|/gm),
].map((match) => ({
  name: match[1],
  light: match[2] === "—" ? null : match[2].slice(1, -1),
  dark: match[3] === "—" ? null : match[3].slice(1, -1),
}));

/** Variables that hold a single colour, not a gradient, shadow or image. */
const colourVariables = [...variables.light]
  .filter(([, value]) => /^(#|rgba?\(|color-mix\()/.test(value))
  .map(([name]) => name);

describe("design guide", () => {
  it("lists colour variables", () => {
    expect(rows.length).toBeGreaterThan(20);
  });

  it("states the light and dark value of every listed variable", () => {
    const mismatches = rows.flatMap(({ name, light, dark }) => {
      const css = {
        light: variables.light.get(name),
        dark: variables.dark.get(name),
      };
      return [
        ...(css.light === (light ?? undefined) || light === null
          ? []
          : [`${name} light: guide ${light}, css ${css.light}`]),
        ...((dark ?? light) === css.dark
          ? []
          : [`${name} dark: guide ${dark ?? light}, css ${css.dark}`]),
      ];
    });
    expect(mismatches).toEqual([]);
  });

  it("documents every colour variable", () => {
    const listed = new Set(rows.map((row) => row.name));
    expect(colourVariables.filter((name) => !listed.has(name))).toEqual([]);
  });

  it("has no variable that does not exist", () => {
    expect(rows.filter(({ name }) => !variables.light.has(name))).toEqual([]);
  });
});
