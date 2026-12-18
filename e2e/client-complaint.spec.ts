import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { goToNextWeek } from "./helpers/calendar";

test("client can file a complaint about a masseur from My sessions", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const fixture = await ensureBookingFixture("complaint");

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
  await session.click();

  const actions = page.getByRole("dialog");
  await expect(actions).toBeVisible();
  await actions
    .getByRole("button", { name: /Report|Поскаржитися/ })
    .click();

  const report = page.getByRole("dialog");
  await expect(
    report.getByRole("heading", {
      name: /Report this user|Поскаржитися на користувача/,
    }),
  ).toBeVisible();
  await report.locator("select").selectOption("rude");
  await report.locator("textarea").fill("E2E complaint about the session.");
  await report
    .getByRole("button", { name: /Submit report|Надіслати скаргу/ })
    .click();

  await expect(
    page.getByText(/Report submitted\.|Скаргу надіслано\./),
  ).toBeVisible({ timeout: 15_000 });

  const number = await report
    .getByText(/Case number:|Номер звернення:/)
    .textContent();
  const reference = number?.split(": ")[1] ?? "";
  expect(reference).toMatch(/^[A-Z0-9]{8}$/);
  await report
    .getByRole("link", { name: /View my complaints|Переглянути мої звернення/ })
    .click();

  await expect(page).toHaveURL(/\/client\/dashboard#complaints$/);
  const history = page.locator("#complaints");
  await expect(history).toBeInViewport();
  await expect(history.getByText(reference)).toBeVisible();
  await expect(history.getByText("E2E complaint about the session.")).toHaveCount(0);
});
