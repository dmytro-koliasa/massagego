/**
 * Initials for an avatar placeholder or a preview image (#235).
 *
 * Two or more words: the first letter of the first two ("Олена Коваленко" →
 * "ОК", "Olena Kovalenko" → "OK"; a hyphenated name is one word). One word:
 * its first two letters. Nothing usable: "?". Letters are taken by code
 * point so that a letter outside the basic plane is not cut in half.
 */
export function initialsFromName(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letters =
    words.length >= 2
      ? [Array.from(words[0])[0], Array.from(words[1])[0]]
      : Array.from(words[0]).slice(0, 2);
  return letters.join("").toUpperCase();
}
