/**
 * HTTP security headers (#224), applied to every response by next.config.ts.
 * Keep this module free of imports: the config file loads it directly.
 */

/** Remote hosts images may come from (next/image and the CSP share this list). */
export const REMOTE_IMAGE_HOSTS = [
  "images.unsplash.com",
  "lh3.googleusercontent.com",
  "*.public.blob.vercel-storage.com",
  "*.blob.vercel-storage.com",
] as const;

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function buildContentSecurityPolicy(isDev: boolean) {
  const directives: string[][] = [
    ["default-src", "'self'"],
    // No nonces: Next.js and the theme/locale bootstrap use inline scripts.
    // The dev server additionally needs eval for React debugging.
    ["script-src", "'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    ["style-src", "'self'", "'unsafe-inline'"],
    [
      "img-src",
      "'self'",
      "data:",
      "blob:",
      ...REMOTE_IMAGE_HOSTS.map((host) => `https://${host}`),
    ],
    // FullCalendar ships its icon font as a data: URL.
    ["font-src", "'self'", "data:"],
    ["connect-src", "'self'", ...(isDev ? ["ws:"] : [])],
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
    ["form-action", "'self'", "https://accounts.google.com"],
    ["frame-ancestors", "'none'"],
    ...(isDev ? [] : [["upgrade-insecure-requests"]]),
  ];

  return directives.map((parts) => parts.join(" ")).join("; ");
}

export function buildSecurityHeaders({ isDev }: { isDev: boolean }) {
  return [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy(isDev) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    },
    // No includeSubDomains or preload until the production domain is chosen (#173).
    ...(isDev
      ? []
      : [
          {
            key: "Strict-Transport-Security",
            value: `max-age=${ONE_YEAR_SECONDS}`,
          },
        ]),
  ];
}
