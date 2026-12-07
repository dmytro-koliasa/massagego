/** Same length as a complaint body. */
export const REVIEW_TEXT_MAX = 500;

export type PlainTextError = "invalid_text" | "text_required" | "text_too_long";

/**
 * Review and reply text is stored as written.
 * Control characters other than newline and tab are dropped.
 * `<` and the word `script` stay: the page renders the string as text.
 */
export function plainReviewText(
  value: unknown,
  options: { required: boolean; max?: number },
): { ok: true; text: string } | { ok: false; error: PlainTextError } {
  if (typeof value !== "string") {
    return { ok: false, error: "invalid_text" };
  }
  const max = options.max ?? REVIEW_TEXT_MAX;
  let text = "";
  for (const char of value.trim()) {
    if (char === "\n" || char === "\t") {
      text += char;
      continue;
    }
    const code = char.codePointAt(0) ?? 0;
    if (code < 32 || code === 127) continue;
    text += char;
  }
  if (options.required && text.length === 0) {
    return { ok: false, error: "text_required" };
  }
  if (text.length > max) {
    return { ok: false, error: "text_too_long" };
  }
  return { ok: true, text };
}
