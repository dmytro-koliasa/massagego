/**
 * #226 — error screens are localized and never show details of the error.
 */
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import GlobalError from "@/app/global-error";
import PortalError from "@/app/(portal)/error";
import RootError from "@/app/error";
import { LanguageProvider } from "@/components/language-provider";
import { dictionaries, type Locale } from "@/lib/i18n";

const pathname = vi.hoisted(() => ({ value: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

const SECRET = "connect ECONNREFUSED user@example.com";

function render(
  Boundary: typeof RootError,
  locale: Locale,
  path = "/",
): string {
  pathname.value = path;
  return renderToStaticMarkup(
    createElement(
      LanguageProvider,
      { initialLocale: locale } as ComponentProps<typeof LanguageProvider>,
      createElement(Boundary, { error: new Error(SECRET), retry: () => {} }),
    ),
  );
}

describe("error pages (#226)", () => {
  for (const locale of ["en", "uk"] as const) {
    const t = dictionaries[locale];

    it(`root error offers retry and a way home (${locale})`, () => {
      const html = render(RootError, locale);

      expect(html).toContain(t.errorTitle);
      expect(html).toContain(t.errorRetry);
      expect(html).toContain('href="/"');
      expect(html).toContain(t.statusHomeLink);
      expect(html).not.toContain(SECRET);
    });

    it.each([
      ["/client/masseur/anna", "/client/dashboard"],
      ["/masseur/dashboard", "/masseur/dashboard"],
      ["/admin/audit", "/admin"],
    ])(`portal error on %s links to %s (${locale})`, (path, href) => {
      const html = render(PortalError, locale, path);

      expect(html).toContain(t.errorTitle);
      expect(html).toContain(t.errorRetry);
      expect(html).toContain(`href="${href}"`);
      expect(html).toContain(t.statusDashboardLink);
      expect(html).not.toContain(SECRET);
    });
  }

  it("global error renders its own document without error details", () => {
    const html = renderToStaticMarkup(
      createElement(GlobalError, {
        error: new Error(SECRET),
        retry: () => {},
      }),
    );

    expect(html).toMatch(/^<html lang="uk"/);
    expect(html).toContain(dictionaries.uk.errorTitle);
    expect(html).toContain(dictionaries.uk.errorRetry);
    expect(html).not.toContain(SECRET);
  });
});
