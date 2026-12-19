/**
 * #402 — inline links on the About page are recognisable without hover.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const prefix of ["", "/en"]) {
  for (const theme of ["light", "dark"] as const) {
    test(`${prefix}/about inline links (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      await page.addInitScript((value) => {
        localStorage.setItem("serein-theme", value);
        document.cookie = `serein-theme=${value};path=/`;
      }, theme);
      await page.goto(`${prefix}/about`);
      await expect(page.locator("html")).toHaveClass(
        theme === "dark" ? /dark/ : /^(?!.*\bdark\b)/,
      );

      const email = page.locator('main a[href^="mailto:"]');
      const privacy = page.locator(`main a[href="${prefix}/privacy"]`);
      const terms = page.locator(`main a[href="${prefix}/terms"]`);
      for (const link of [email, privacy, terms]) {
        await expect(link).toHaveCSS("text-decoration-line", "underline");
        await link.hover();
        await expect(link).toHaveCSS("text-decoration-thickness", "2px");
      }

      const axe = await new AxeBuilder({ page })
        .withRules(["link-in-text-block"])
        .analyze();
      expect(axe.violations).toEqual([]);

      await email.focus();
      for (const link of [privacy, terms]) {
        await page.keyboard.press("Tab");
        await expect(link).toBeFocused();
        await expect(link).not.toHaveCSS("box-shadow", "none");
      }
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`${prefix}/terms$`));
    });
  }
}
