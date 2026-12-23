import { expect, test } from "@playwright/test";
import { selectEmptyCalendarHour } from "./helpers/calendar-select";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";

test("masseur can add an availability hour and keep it after save", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const fixture = await ensureBookingFixture("availabilityAdd");

  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await page.goto("/masseur/dashboard?tab=schedule", { waitUntil: "domcontentloaded" });

  await page.waitForResponse(
    (res) =>
      res.url().includes("/api/masseur/availability?") &&
      res.request().method() === "GET" &&
      res.status() < 500,
  );

  await page
    .getByRole("heading", {
      name: /Weekly availability|Тижнева доступність/i,
    })
    .scrollIntoViewIfNeeded();

  if (fixture.needsNextWeek) {
    await page
      .getByRole("button", { name: /Next week|Наступний тиждень/i })
      .click();
    await page.waitForResponse(
      (res) =>
        res.url().includes("/api/masseur/availability?") &&
        res.request().method() === "GET" &&
        res.status() < 500,
    );
  }

  await expect(page.locator(".fc-event-available")).toHaveCount(0, {
    timeout: 20_000,
  });

  const lane = page.locator(".fc-timegrid-slot-lane").nth(3);
  await lane.evaluate(el => el.scrollIntoView({ block: "center" }));
  const box = await lane.boundingBox();
  if (!box) throw new Error("Missing calendar row");
  const tip = page.locator(".AvailabilityCalendar [role=tooltip].fixed");
  await page.mouse.move(box.x + box.width / 14, box.y + box.height / 2);
  await expect(tip).toBeVisible();
  const firstDay = await tip.evaluate(el => el.style.left);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => tip.evaluate(el => el.style.left)).not.toBe(firstDay);
  await selectEmptyCalendarHour(page, fixture.slotStartIso);

  await expect(page.locator(".fc-event-available")).toHaveCount(1, {
    timeout: 10_000,
  });

  // The dashboard saves the profile and the hour changes in one PATCH.
  const availabilityPost = page.waitForResponse(
    (res) =>
      new URL(res.url()).pathname === "/api/masseur/profile" &&
      res.request().method() === "PATCH",
  );

  await page
    .getByRole("button", { name: /Save changes|Зберегти зміни/ })
    .click();

  const post = await availabilityPost;
  expect(
    post.ok(),
    `profile PATCH ${post.status()}: ${await post.text()}`,
  ).toBeTruthy();
  const postBody = post.request().postDataJSON() as {
    changes?: Array<{ start?: string; active?: boolean }>;
  };
  expect(
    postBody.changes?.some(
      (change) =>
        change.start === fixture.slotStartIso && change.active === true,
    ),
    `profile PATCH must include seeded slot ${fixture.slotStartIso}`,
  ).toBeTruthy();

  await expect(
    page.getByText(/Profile saved\.|Профіль збережено\./),
  ).toBeVisible({ timeout: 15_000 });

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForResponse(
    (res) =>
      res.url().includes("/api/masseur/availability?") &&
      res.request().method() === "GET" &&
      res.status() < 500,
  );
  if (fixture.needsNextWeek) {
    await page
      .getByRole("button", { name: /Next week|Наступний тиждень/i })
      .click();
    await page.waitForResponse(
      (res) =>
        res.url().includes("/api/masseur/availability?") &&
        res.request().method() === "GET" &&
        res.status() < 500,
    );
  }

  await expect(page.locator(".fc-event-available")).toHaveCount(1, {
    timeout: 20_000,
  });
});
