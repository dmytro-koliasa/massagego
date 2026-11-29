import type { Locator, Page } from "@playwright/test";

/**
 * Week-forward control of the app calendars. FullCalendar's own toolbar is
 * disabled (`headerToolbar={false}`), so there is no `.fc-next-button`.
 */
export function nextWeekButton(page: Page): Locator {
  return page.getByRole("button", { name: /^(Next week|Наступний тиждень)$/ });
}
