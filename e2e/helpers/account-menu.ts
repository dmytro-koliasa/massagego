import type { Page } from "@playwright/test";

/** SiteHeader account trigger (name + avatar). Sign out lives in its dropdown. */
export const ACCOUNT_MENU_BUTTON = /Account menu|Меню акаунта/;
export const SIGN_OUT_ITEM = /Sign out|Вийти/;

export async function openAccountMenu(page: Page) {
  await page.getByRole("button", { name: ACCOUNT_MENU_BUTTON }).click();
}
