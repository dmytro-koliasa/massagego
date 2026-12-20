import { expect, test } from "@playwright/test";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";

test("profile save bar stops above the footer and sticks again on scroll up", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("saveBar");
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await page.goto("/masseur/dashboard?tab=profile");

  const save = page.getByRole("button", { name: /Save changes|Зберегти зміни/ });
  const footer = page.getByRole("contentinfo");
  const bar = page.locator("main > div").filter({ has: save });
  await expect(save).toBeVisible();

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 850 });
    // The calendar can resize as slots load. Measure both edges in the same frame.
    await expect.poll(() => bar.evaluate(el => {
      window.scrollTo(0, document.body.scrollHeight);
      const rect = document.querySelector("footer")!.getBoundingClientRect();
      return {
        atBottom: Math.abs(rect.bottom - window.innerHeight) <= 1,
        overlaps: el.getBoundingClientRect().bottom > rect.top,
      };
    })).toEqual({ atBottom: true, overlaps: false });
    await expect(save).toBeInViewport({ ratio: 1 });
    for (const link of await footer.getByRole("link").all()) {
      await link.click({ trial: true });
    }

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await expect.poll(() => bar.evaluate(el => el.getBoundingClientRect().bottom)).toBeCloseTo(850, 0);
    await expect(save).toBeInViewport({ ratio: 1 });
  }
});
