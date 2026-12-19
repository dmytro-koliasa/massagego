import { expect, test } from "@playwright/test";

test("privacy page is reachable", async ({ page }) => {
  await page.goto("/privacy");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /Privacy Policy|Політика конфіденційності/,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "MassageGo" }).first(),
  ).toBeVisible();
});

test("terms page is reachable", async ({ page }) => {
  await page.goto("/terms");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /Terms of Service|Умови використання/,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "MassageGo" }).first(),
  ).toBeVisible();
});

// [width, root font size]; 200% on the narrowest screen is the enlarged-text case.
const narrowViews = [
  [320, "100%"],
  [375, "100%"],
  [390, "100%"],
  [320, "200%"],
] as const;

for (const path of ["/privacy", "/en/privacy", "/terms", "/en/terms"]) {
  test(`${path} fits narrow screens`, async ({ page }) => {
    for (const [width, fontSize] of narrowViews) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await page.addStyleTag({ content: `html { font-size: ${fontSize}; }` });
      await page.evaluate(() => document.fonts.ready);

      const overflow = await page.evaluate(() => {
        const root = document.documentElement;
        const h1 = document.querySelector("h1")!;
        const box = h1.getBoundingClientRect();
        // Below the nav breakpoint the menu button follows the logo link.
        const logo = document.querySelector("header a svg")!;
        const menu = logo.closest("a")!.nextElementSibling!;
        return {
          logoOverMenu: Math.max(
            Math.ceil(
              logo.getBoundingClientRect().right -
                menu.getBoundingClientRect().left,
            ),
            0,
          ),
          document: root.scrollWidth - root.clientWidth,
          heading: Math.max(
            h1.scrollWidth - h1.clientWidth,
            Math.ceil(box.right - root.clientWidth),
            Math.ceil(-box.left),
            0,
          ),
        };
      });
      expect(overflow, `${width}px at ${fontSize}`).toEqual({
        document: 0,
        heading: 0,
        logoOverMenu: 0,
      });
    }
  });
}
