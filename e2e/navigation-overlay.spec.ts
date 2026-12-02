/**
 * #255 — the loading overlay hides the old page during a slow navigation and
 * does not flash on a fast one.
 */
import { expect, test } from "@playwright/test";

const OVERLAY = 'div[role="status"][aria-busy="true"]';

for (const theme of ["light", "dark"] as const) {
  test(`slow navigation hides the old page (${theme})`, async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([
      { name: "serein-theme", value: theme, url: baseURL! },
    ]);
    await page.addInitScript(
      (value) => localStorage.setItem("serein-theme", value),
      theme,
    );
    await page.goto("/privacy", { waitUntil: "networkidle" });

    // Keep the next page pending so the overlay stays up.
    await page.route("**/terms**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 3_000));
      await route.continue();
    });
    await page.getByRole("link", { name: /terms|умови/i }).first().click();

    const overlay = page.locator(OVERLAY);
    await expect(overlay).toBeVisible({ timeout: 3_000 });
    const style = await overlay.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {
        background: computed.backgroundColor,
        blur: computed.backdropFilter,
      };
    });

    // Computed colours may be rgb, oklab or color(); the alpha follows the slash.
    const alpha = Number(/\/\s*([\d.]+)\)/.exec(style.background)?.[1] ?? 1);
    expect(alpha).toBeGreaterThanOrEqual(0.9);
    expect(style.blur).toMatch(/blur\((?:[89]|\d\d+)(?:\.\d+)?px\)/);
  });

  test(`fast navigation does not flash the overlay (${theme})`, async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([
      { name: "serein-theme", value: theme, url: baseURL! },
    ]);
    await page.goto("/privacy", { waitUntil: "networkidle" });

    await page.evaluate((selector) => {
      const flags = window as unknown as { overlaySeen: boolean };
      flags.overlaySeen = false;
      new MutationObserver(() => {
        if (document.querySelector(selector)) flags.overlaySeen = true;
      }).observe(document.body, { childList: true, subtree: true });
    }, OVERLAY);

    await page.getByRole("link", { name: /terms|умови/i }).first().click();
    await expect(page).toHaveURL(/\/terms$/);
    await page.waitForTimeout(500);

    expect(
      await page.evaluate(
        () => (window as unknown as { overlaySeen: boolean }).overlaySeen,
      ),
    ).toBe(false);
  });
}
