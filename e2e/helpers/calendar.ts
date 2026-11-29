import { expect, type Page } from "@playwright/test";

/**
 * Move an app calendar one week forward. FullCalendar's own toolbar is disabled
 * (`headerToolbar={false}`), so the app renders its own week buttons.
 *
 * Those buttons exist in server HTML before hydration, where a click is lost.
 * FullCalendar renders its day headers only on the client, so waiting for them
 * first, then asserting the date changed, makes the navigation deterministic.
 * On pages with several calendars, pass `"last"` to target the last one.
 */
export async function goToNextWeek(
  page: Page,
  which: "first" | "last" = "first",
): Promise<void> {
  const calendars = page.locator(".fc");
  const buttons = page.getByRole("button", {
    name: /^(Next week|Наступний тиждень)$/,
  });
  const calendar = which === "last" ? calendars.last() : calendars.first();
  const button = which === "last" ? buttons.last() : buttons.first();
  const firstDay = calendar.locator(".fc-col-header-cell[data-date]").first();

  await expect(firstDay).toBeVisible({ timeout: 20_000 });
  const before = await firstDay.getAttribute("data-date");
  await button.click();
  await expect(firstDay).not.toHaveAttribute("data-date", before ?? "");
}
