"use client";

import { useServerInsertedHTML } from "next/navigation";
import { themeInitScript } from "@/components/app-document-shell";

/**
 * Inject blocking theme init (and optional JSON-LD) via the SSR HTML stream.
 * React 19 errors on `<script>` / `next/script` when the locale layout re-renders
 * on soft navigations; useServerInsertedHTML keeps them out of the client tree (#302).
 */
export function ServerInsertedScripts({
  jsonLd,
}: {
  jsonLd?: string | null;
}) {
  useServerInsertedHTML(() => (
    <>
      <script
        id="serein-theme-init"
        dangerouslySetInnerHTML={{ __html: themeInitScript }}
      />
      {jsonLd ? (
        <script
          id="massagego-site-jsonld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd }}
        />
      ) : null}
    </>
  ));

  return null;
}
