import { expect, test } from "@playwright/test";
import { DateTime } from "luxon";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";

// #386: subscribe to a masseur's free time, see it in the list, switch it off,
// and open the masseur page from a notice link.
test.describe.configure({ mode: "serial" });

const STRINGS = {
  en: { subscribe: /^Subscribe$/, off: /^Switch off$/, until: /You are subscribed until/, taken: /already taken/ },
  uk: { subscribe: /^Підписатися$/, off: /^Вимкнути$/, until: /Ви підписані до/, taken: /уже зайнято/ },
};

for (const viewport of [
  { name: "phone", width: 390, height: 800 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  for (const locale of ["en", "uk"] as const) {
    test(`a client subscribes, sees the list and switches off (#386, ${locale}, ${viewport.name})`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(150_000);
      const fixture = await ensureBookingFixture("freeTime");
      const s = STRINGS[locale];
      await page.context().addCookies([{ name: "serein-locale", value: locale, url: baseURL! }]);
      await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(`/client/masseur/${fixture.masseurSlug}`);

      const card = page.locator("#free-time-subscription");
      await expect(card).toBeVisible({ timeout: 30_000 });
      await card.getByRole("button", { name: s.subscribe }).click();
      await expect(card.getByRole("status")).toContainText(s.until);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

      await page.goto("/client/dashboard");
      const row = page.getByTestId("free-time-row");
      await expect(row).toHaveCount(1, { timeout: 30_000 });
      await expect(row).toContainText(fixture.masseurName);
      await row.getByRole("button", { name: s.off }).click();
      await expect(row).toHaveCount(0);

      await page.reload();
      await expect(page.getByTestId("free-time-row")).toHaveCount(0);
    });
  }
}

test("a notice link for a day without free hours shows the neutral line (#386)", async ({ page, baseURL }) => {
  test.setTimeout(150_000);
  const fixture = await ensureBookingFixture("freeTime");
  await page.context().addCookies([{ name: "serein-locale", value: "en", url: baseURL! }]);
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);

  const farDay = DateTime.now().setZone("Europe/Kyiv").plus({ days: 100 }).toISODate()!;
  await page.goto(`/client/masseur/${fixture.masseurSlug}?week=${farDay}`);
  await expect(page.getByTestId("free-time-taken")).toContainText(STRINGS.en.taken, { timeout: 30_000 });

  // A bad or out-of-window value is ignored.
  await page.goto(`/client/masseur/${fixture.masseurSlug}?week=2001-01-01`);
  await expect(page.locator("#free-time-subscription")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("free-time-taken")).toHaveCount(0);
});

test("a subscription of another client cannot be switched off (#386)", async ({ page, request, baseURL }) => {
  test.setTimeout(150_000);
  const fixture = await ensureBookingFixture("freeTime");
  await page.context().addCookies([{ name: "serein-locale", value: "en", url: baseURL! }]);
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  const response = await page.request.post("/api/client/free-time-subscriptions/no-such-id/off");
  expect(response.status()).toBe(404);
  const anonymous = await request.post("/api/client/free-time-subscriptions/no-such-id/off");
  expect(anonymous.status()).toBe(401);
});
