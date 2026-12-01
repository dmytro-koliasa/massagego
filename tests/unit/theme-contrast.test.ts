/**
 * #228 — declared theme colour pairs meet WCAG 2 AA in light and dark.
 *
 * Add a pair here when a new foreground/background combination is introduced.
 * Not covered: colours written in components, text over images, unlisted pairs.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  contrastFailures,
  contrastRatio,
  parseThemeVariables,
  type ContrastPair,
} from "./helpers/theme-contrast";

const css = readFileSync(
  path.resolve(__dirname, "../../src/app/globals.css"),
  "utf8",
);

/** Page background, and a card (`--surface`) on it. */
const APP_BACKGROUNDS: ContrastPair["on"][] = [
  ["--background"],
  ["--surface", "--background"],
];

const appPairs: ContrastPair[] = APP_BACKGROUNDS.flatMap((base) => {
  const soft: ContrastPair["on"] = ["--accent-soft", ...base];
  return [
    ...["--foreground", "--muted", "--accent"].flatMap((fg) => [
      { fg, on: base, min: 4.5 as const },
      { fg, on: soft, min: 4.5 as const },
    ]),
    // Inactive language and sign-in tabs.
    { fg: "--foreground/75", on: soft, min: 4.5 },
    // Keyboard focus ring and input border.
    { fg: "--ring", on: base, min: 3 },
    { fg: "--surface-border", on: base, min: 3 },
  ];
});

const LANDING_BACKGROUNDS: ContrastPair["on"][] = [
  ["--landing-bg"],
  ["--landing-card", "--landing-bg"],
];

const landingPairs: ContrastPair[] = LANDING_BACKGROUNDS.flatMap((base) => [
  ...["--landing-fg", "--landing-title", "--landing-muted", "--landing-accent"].map(
    (fg) => ({ fg, on: base, min: 4.5 as const }),
  ),
  // Card button chips while the card is hovered.
  { fg: "--landing-accent", on: ["--accent-soft", ...base], min: 4.5 },
  // Card and chip borders.
  { fg: "--landing-border", on: base, min: 3 },
]);

const controlPairs: ContrastPair[] = [
  // Filled accent buttons.
  { fg: "--accent-foreground", on: ["--accent"], min: 4.5 },
  // Calendar toolbar buttons, hovered and pressed.
  {
    fg: "--accent-foreground",
    on: ["color-mix(in srgb, var(--accent) 85%, #000)"],
    min: 4.5,
  },
  {
    fg: "--accent-foreground",
    on: ["color-mix(in srgb, var(--accent) 75%, #000)"],
    min: 4.5,
  },
  // Calendar: selected and booked slots.
  { fg: "#fff", on: ["--calendar-selected"], min: 4.5 },
  { fg: "#fff", on: ["--calendar-booked"], min: 4.5 },
];

const PAIRS = [...appPairs, ...landingPairs, ...controlPairs];

describe("theme colour contrast", () => {
  it("meets WCAG AA for every declared pair in both themes", () => {
    expect(contrastFailures(PAIRS, parseThemeVariables(css))).toEqual([]);
  });

  it("fails on a deliberately low-contrast value", () => {
    const weak = css.replace("--muted: #585270;", "--muted: #b9b6c4;");
    expect(weak).not.toBe(css);
    expect(
      contrastFailures(
        [{ fg: "--muted", on: ["--background"], min: 4.5 }],
        parseThemeVariables(weak),
      ),
    ).toEqual([
      expect.stringMatching(/^light: --muted on --background is .* needs 4\.5:1$/),
    ]);
  });

  it("computes ratios and composites translucent layers", () => {
    const none = new Map<string, string>();
    expect(contrastRatio({ fg: "#000", on: ["#fff"] }, none)).toBeCloseTo(21);
    // Half-transparent black over white is the same grey either way.
    expect(
      contrastRatio({ fg: "#000", on: ["rgba(0, 0, 0, 0.5)", "#fff"] }, none),
    ).toBeCloseTo(
      contrastRatio({ fg: "#000", on: ["#808080"] }, none),
      1,
    );
  });

  it("rejects unknown variables and translucent bottom layers", () => {
    const variables = parseThemeVariables(css).light;
    expect(() =>
      contrastRatio({ fg: "--missing", on: ["--background"] }, variables),
    ).toThrow("Unknown CSS variable --missing");
    expect(() =>
      contrastRatio({ fg: "--muted", on: ["--accent-soft"] }, variables),
    ).toThrow("must be opaque");
  });
});
