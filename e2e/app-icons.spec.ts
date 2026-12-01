/**
 * #241 — icons and the web manifest are linked from the page and served.
 */
import { expect, test } from "@playwright/test";

test("pages link the favicon, SVG icon, Apple icon and manifest", async ({
  page,
}) => {
  await page.goto("/privacy", { waitUntil: "domcontentloaded" });
  const links = await page.evaluate(() =>
    [...document.head.querySelectorAll<HTMLLinkElement>("link[rel]")].map(
      (link) => ({
        rel: link.rel,
        href: new URL(link.href).pathname,
        type: link.type,
      }),
    ),
  );

  expect(links).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ rel: "icon", href: "/favicon.ico" }),
      expect.objectContaining({ rel: "icon", type: "image/svg+xml" }),
      expect.objectContaining({ rel: "apple-touch-icon" }),
      expect.objectContaining({ rel: "manifest" }),
    ]),
  );
});

test("every linked icon and manifest icon is served as an image", async ({
  page,
  request,
}) => {
  await page.goto("/privacy", { waitUntil: "domcontentloaded" });
  const hrefs = await page.evaluate(() =>
    [
      ...document.head.querySelectorAll<HTMLLinkElement>(
        "link[rel~=icon], link[rel=apple-touch-icon]",
      ),
    ].map((link) => link.href),
  );
  const manifestHref = await page.evaluate(
    () =>
      document.head.querySelector<HTMLLinkElement>("link[rel=manifest]")?.href,
  );
  expect(hrefs.length).toBeGreaterThanOrEqual(3);
  expect(manifestHref).toBeTruthy();

  const manifestResponse = await request.get(manifestHref!);
  expect(manifestResponse.ok()).toBe(true);
  const manifest = await manifestResponse.json();
  const manifestIcons = (manifest.icons as { src: string }[]).map(
    (icon) => new URL(icon.src, manifestHref!).href,
  );

  for (const href of [...hrefs, ...manifestIcons]) {
    const response = await request.get(href);
    expect(response.status(), href).toBe(200);
    expect(response.headers()["content-type"], href).toMatch(/^image\//);
  }
});
