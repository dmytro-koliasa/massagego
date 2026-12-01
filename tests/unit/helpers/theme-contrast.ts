/**
 * WCAG 2 contrast for colours declared in `globals.css` (#228).
 *
 * A colour is written as a CSS variable name (`--muted`), a literal (`#fff`,
 * `rgba(…)`), or `color-mix(in srgb, A 55%, B)`. A trailing `/75` scales the
 * alpha, like a Tailwind opacity modifier.
 */
export type Theme = "light" | "dark";
export type ThemeVariables = Record<Theme, Map<string, string>>;

export type ContrastPair = {
  /** Foreground colour: text, or the line of a UI part. */
  fg: string;
  /** Background layers, top first. The last one must be opaque. */
  on: [string, ...string[]];
  /** Required ratio: 4.5 for text, 3 for large text and UI parts. */
  min: 4.5 | 3;
};

type Rgba = [red: number, green: number, blue: number, alpha: number];

function blockDeclarations(css: string, selector: string) {
  const start = css.indexOf(`\n${selector} {`);
  const end = css.indexOf("\n}", start);
  if (start < 0 || end < 0) {
    throw new Error(`No "${selector}" block in the stylesheet`);
  }
  const body = css.slice(start, end).replace(/\/\*[\s\S]*?\*\//g, "");
  return new Map(
    [...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(
      (match) => [match[1], match[2].trim()] as const,
    ),
  );
}

/** Dark theme inherits every variable it does not redefine. */
export function parseThemeVariables(css: string): ThemeVariables {
  const source = `\n${css.replace(/\r\n/g, "\n")}`;
  const light = blockDeclarations(source, ":root");
  const dark = new Map([...light, ...blockDeclarations(source, ".dark")]);
  return { light, dark };
}

function parseColor(value: string, variables: Map<string, string>): Rgba {
  const color = value.trim();

  const modifier = color.match(/^(.*)\/(\d+)$/);
  if (modifier) {
    const [r, g, b, a] = parseColor(modifier[1], variables);
    return [r, g, b, (a * Number(modifier[2])) / 100];
  }

  if (color.startsWith("--")) {
    const declared = variables.get(color);
    if (!declared) throw new Error(`Unknown CSS variable ${color}`);
    return parseColor(declared, variables);
  }

  const variable = color.match(/^var\((--[a-z0-9-]+)\)$/);
  if (variable) return parseColor(variable[1], variables);

  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
    const [r, g, b] = [0, 2, 4].map((i) =>
      parseInt(full.slice(i, i + 2), 16),
    );
    return [r, g, b, 1];
  }

  const rgb = color.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/,
  );
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), Number(rgb[4] ?? 1)];
  }

  const mix = color.match(
    /^color-mix\(in srgb,\s*(.+?)\s+(\d+)%,\s*([^,]+)\)$/,
  );
  if (mix) {
    const share = Number(mix[2]) / 100;
    const first = parseColor(mix[1], variables);
    if (mix[3].trim() === "transparent") {
      return [first[0], first[1], first[2], first[3] * share];
    }
    const second = parseColor(mix[3], variables);
    if (first[3] !== 1 || second[3] !== 1) {
      throw new Error(`Only opaque colours can be mixed: ${color}`);
    }
    const [r, g, b] = [0, 1, 2].map(
      (i) => first[i] * share + second[i] * (1 - share),
    );
    return [r, g, b, 1];
  }

  throw new Error(`Unsupported colour: ${color}`);
}

/** Paints a possibly translucent colour over an opaque one. */
function over(top: Rgba, bottom: Rgba): Rgba {
  const [r, g, b] = [0, 1, 2].map(
    (i) => top[i] * top[3] + bottom[i] * (1 - top[3]),
  );
  return [r, g, b, 1];
}

function luminance([r, g, b]: Rgba) {
  const [red, green, blue] = [r, g, b].map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrastRatio(
  pair: Pick<ContrastPair, "fg" | "on">,
  variables: Map<string, string>,
) {
  const layers = pair.on.map((layer) => parseColor(layer, variables)).reverse();
  if (layers[0][3] !== 1) {
    throw new Error(`The bottom layer must be opaque: ${pair.on.join(" on ")}`);
  }
  const background = layers.reduce((below, layer) => over(layer, below));
  const foreground = over(parseColor(pair.fg, variables), background);
  const [dark, light] = [luminance(foreground), luminance(background)].sort(
    (a, b) => a - b,
  );
  return (light + 0.05) / (dark + 0.05);
}

export function pairName(pair: Pick<ContrastPair, "fg" | "on">) {
  return `${pair.fg} on ${pair.on.join(" over ")}`;
}

/** One line per pair and theme that is below its required ratio. */
export function contrastFailures(
  pairs: readonly ContrastPair[],
  variables: ThemeVariables,
) {
  return (["light", "dark"] as const).flatMap((theme) =>
    pairs.flatMap((pair) => {
      const ratio = contrastRatio(pair, variables[theme]);
      return ratio < pair.min
        ? [
            `${theme}: ${pairName(pair)} is ${ratio.toFixed(2)}:1, needs ${pair.min}:1`,
          ]
        : [];
    }),
  );
}
