/** Structural differences between two translation dictionaries (#229). */

function kind(value: unknown) {
  if (Array.isArray(value)) return "array";
  return value === null ? "null" : typeof value;
}

/** `{name}` tokens, sorted so word order may differ between languages. */
function placeholders(text: string) {
  return (text.match(/\{[^{}]*\}/g) ?? []).sort().join(" ") || "none";
}

function compare(en: unknown, uk: unknown, path: string): string[] {
  const type = kind(en);
  if (type !== kind(uk)) {
    return [`${path}: ${type} in en, ${kind(uk)} in uk`];
  }

  if (type === "string") {
    const texts = { en: en as string, uk: uk as string };
    const empty = Object.entries(texts)
      .filter(([, text]) => !text.trim())
      .map(([locale]) => `${path}: empty in ${locale}`);
    if (empty.length > 0) return empty;
    const [first, second] = [texts.en, texts.uk].map(placeholders);
    return first === second
      ? []
      : [`${path}: placeholders ${first} in en, ${second} in uk`];
  }

  if (type !== "object" && type !== "array") return [];

  const a = en as Record<string, unknown>;
  const b = uk as Record<string, unknown>;
  if (type === "array") {
    const lengths = [a, b].map((list) => (list as unknown as unknown[]).length);
    if (lengths[0] !== lengths[1]) {
      return [`${path}: ${lengths[0]} items in en, ${lengths[1]} in uk`];
    }
  }

  return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((key) => {
    const next = path ? `${path}.${key}` : key;
    if (!(key in a)) return [`${next}: missing in en`];
    if (!(key in b)) return [`${next}: missing in uk`];
    return compare(a[key], b[key], next);
  });
}

/** One line per difference; empty when the dictionaries match. */
export function dictionaryProblems({ en, uk }: { en: unknown; uk: unknown }) {
  return compare(en, uk, "");
}
