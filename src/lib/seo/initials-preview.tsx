import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

/**
 * Link-preview image for a masseur without a photo (#235): the initials in the
 * accent colour on the soft accent background of the catalog placeholder.
 *
 * `ImageResponse` cannot read CSS variables, so the colours are constants that
 * `tests/unit/initials-preview.test.ts` checks against `globals.css`. The font
 * is the site font (Manrope Bold, Latin and Cyrillic subset, SIL OFL) so the
 * image matches the page. Next's built-in font also draws Cyrillic, but it is
 * Regular only and an internal detail of Next.
 */
export const PREVIEW_SIZE = { width: 1200, height: 630 } as const;
/** `--accent` in the light theme. */
export const PREVIEW_ACCENT = "#7e22ce";
/** `--accent-soft` (14% accent) over `--background`, as one solid colour. */
export const PREVIEW_BACKGROUND = "#e4d5f2";

export const PREVIEW_FONT_FILE = path.join(
  process.cwd(),
  "src",
  "assets",
  "fonts",
  "Manrope-Bold-latin-cyrillic.ttf",
);

// Read once, not per request (the font does not depend on the request).
const fontData = await readFile(PREVIEW_FONT_FILE);

export function initialsPreviewImage(initials: string): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: PREVIEW_BACKGROUND,
          color: PREVIEW_ACCENT,
          fontFamily: "Manrope",
          fontSize: 340,
          fontWeight: 700,
          letterSpacing: "-0.03em",
        }}
      >
        {initials}
      </div>
    ),
    {
      ...PREVIEW_SIZE,
      fonts: [{ name: "Manrope", data: fontData, style: "normal", weight: 700 }],
      headers: {
        // The name can change, so do not let caches keep it for a year.
        "Cache-Control": "public, max-age=300",
      },
    },
  );
}
