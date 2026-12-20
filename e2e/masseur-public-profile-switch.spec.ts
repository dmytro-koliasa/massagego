import { expect, test } from "@playwright/test";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";

/**
 * #235 — the "Profile visibility" block in the masseur dashboard: the public
 * page is off by default, switching it on shows the link and a copy button,
 * switching it off hides them again.
 */
test("masseur switches the public page on and off", async ({ page, context }) => {
  test.setTimeout(90_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const fixture = await ensureBookingFixture("publicProfile");

  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await page.goto("/masseur/dashboard?tab=profile", { waitUntil: "domcontentloaded" });

  const section = page.locator("section").filter({
    has: page.getByRole("heading", { name: /Profile visibility|Видимість профілю/ }),
  });
  const toggle = section.getByRole("switch", {
    name: /Public page|Публічна сторінка/,
  });
  await expect(toggle).toBeEnabled({ timeout: 20_000 });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(
    section.getByRole("textbox", {
      name: /Link to your public page|Посилання на вашу публічну сторінку/,
    }),
  ).toHaveCount(0);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  const link = section.getByRole("textbox", {
    name: /Link to your public page|Посилання на вашу публічну сторінку/,
  });
  await expect(link).toHaveValue(
    new RegExp(`/masseur/${fixture.masseurSlug}$`),
  );
  await expect(
    section.getByText(/Public page: open to everyone|Публічна сторінка: відкрита для всіх/),
  ).toBeVisible();

  const expected = await link.inputValue();
  await section.getByRole("button", { name: /Copy link|Скопіювати посилання/ }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(expected);

  // The state is stored: it survives a reload.
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(toggle).toHaveAttribute("aria-checked", "true", { timeout: 20_000 });

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(link).toHaveCount(0);
});
