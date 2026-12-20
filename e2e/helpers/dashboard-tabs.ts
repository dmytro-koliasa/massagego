import { expect, type Page } from "@playwright/test";

const NAMES = { schedule: /^(Розклад|Schedule)/, profile: /^(Профіль|Profile)/ };

/** Switches the masseur dashboard tab in place, keeping unsaved drafts (#390). */
export async function openDashboardTab(page: Page, tab: keyof typeof NAMES) {
  const button = page.getByRole("tab", { name: NAMES[tab] });
  await button.click();
  await expect(button).toHaveAttribute("aria-selected", "true");
}
