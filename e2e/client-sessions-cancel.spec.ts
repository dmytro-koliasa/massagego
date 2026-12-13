import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { goToNextWeek } from "./helpers/calendar";

test.use({ hasTouch: true });

test("client can cancel a booking from My sessions", async ({ page }) => {
  test.setTimeout(90_000);
  const fixture = await ensureBookingFixture("sessionsCancel");

  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);

  await page.goto("/client/dashboard", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: /My sessions|Мої сеанси/ }),
  ).toBeVisible({ timeout: 20_000 });

  if (fixture.needsNextWeek) {
    await goToNextWeek(page, "last");
  }

  const session = page.locator(".fc-event-booked-mine").first();
  await expect(session).toBeVisible({ timeout: 20_000 });
  const tip = page.locator(".AvailabilityCalendar [role=tooltip]");
  await session.evaluate(el => el.scrollIntoView({ block: "center" }));
  await session.hover();
  await expect(tip).toBeVisible();
  const hint = await tip.innerText();
  await page.mouse.move(0, 0);
  await expect(tip).toBeHidden();
  await page.keyboard.press("Tab");
  await session.focus();
  await expect(tip).toHaveText(hint);
  await expect(session).toHaveAttribute("aria-describedby", await tip.evaluate(el => el.id));
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  await expect(session).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await session.blur();
  await session.tap();
  await expect(tip).toBeHidden();

  const actions = page.getByRole("dialog");
  await expect(actions).toBeVisible();
  await actions
    .getByRole("button", { name: /Cancel booking|Скасувати бронювання/ })
    .click();

  const cancel = page.getByRole("dialog");
  await expect(cancel.locator("select")).toBeVisible();
  await cancel.locator("select").selectOption("changed_mind");
  await cancel
    .getByRole("button", { name: /Cancel booking|Скасувати бронювання/ })
    .click();

  await expect(
    page.getByText(/Booking cancelled\.|Бронювання скасовано\./),
  ).toBeVisible({ timeout: 15_000 });
});
