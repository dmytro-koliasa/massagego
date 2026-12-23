import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { goToNextWeek } from "./helpers/calendar";
import { createE2EPrismaClient } from "./helpers/prisma";

test("masseur sees inbox badge after client books and clears it on open", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("inbox");
  const note = "Session preference\nLine two\n" + "x".repeat(165);

  const clientContext = await browser.newContext();
  const clientPage = await clientContext.newPage();
  try {
    await signInAsClient(
      clientPage,
      fixture.clientPhone,
      fixture.clientPassword,
    );

    await clientPage.goto(`/client/masseur/${fixture.masseurSlug}`);
    await expect(
      clientPage.getByRole("heading", {
        level: 1,
        name: fixture.masseurName,
      }),
    ).toBeVisible({ timeout: 15_000 });

    if (fixture.needsNextWeek) {
      await goToNextWeek(clientPage);
    }

    const available = clientPage.locator(".fc-event-available").first();
    await expect(available).toBeVisible({ timeout: 15_000 });
    await available.click();
    await clientPage.locator('textarea[aria-describedby="booking-note-visibility"]').fill(note);
    await clientPage.getByLabel(/Massage type|Вид масажу/).selectOption("classic");
    await clientPage
      .getByRole("button", { name: /^Book now$|^Забронювати$/ })
      .click();
    await expect(
      clientPage.getByText(
        /Booking result|Результат бронювання/,
      ),
    ).toBeVisible({ timeout: 15_000 });
  } finally {
    await clientContext.close();
  }

  const masseurContext = await browser.newContext();
  const page = await masseurContext.newPage();
  try {
    await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);

    const unreadBadge = page.getByLabel(
      /1 unread notifications|1 непрочитаних сповіщень/,
    );
    await expect(unreadBadge).toBeVisible({ timeout: 20_000 });

    // #207: inbox is RSC-seeded; do not require a duplicate client GET on open.
    await page
      .getByRole("link", { name: /Notifications|Сповіщення/ })
      .click();

    await expect(page).toHaveURL(/\/masseur\/notifications\/?$/);
    await expect(
      page.getByRole("heading", { name: /Recent|Останні/ }),
    ).toBeVisible({ timeout: 15_000 });

    const inboxRow = page.getByRole("button", {
      name: /New booking|Нове бронювання/,
    });
    await expect(inboxRow).toBeVisible({ timeout: 15_000 });
    // Spec 037: notifications no longer carry the client's note or a hint about it.
    await expect(inboxRow).not.toContainText(/The client left a note|Є примітка від клієнта/);
    await expect(inboxRow).not.toContainText("Session preference");
    const prisma = createE2EPrismaClient();
    try {
      const deliveries = await prisma.notificationOutbox.findMany({
        where: { booking: { masseur: { email: fixture.masseurEmail } } },
        select: { eventType: true, payloadJson: true },
      });
      expect(deliveries.some(row => row.eventType === "booking_created")).toBe(true);
      for (const row of deliveries) {
        expect(row.payloadJson).not.toContain("Session preference");
        const payload = JSON.parse(row.payloadJson);
        expect(payload).not.toHaveProperty("note");
        expect(Boolean(payload.hasClientNote)).toBe(false);
      }
    } finally {
      await prisma.$disconnect();
    }
    await inboxRow.click();

    // The row opens the session details page, not the dashboard.
    await expect(page).toHaveURL(/\/masseur\/dashboard\/sessions\/[^/]+\/?$/, {
      timeout: 15_000,
    });

    await page.goto("/masseur/dashboard?tab=schedule", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("link", { name: /Notifications|Сповіщення/ }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByLabel(/unread notifications|непрочитаних сповіщень/),
    ).toHaveCount(0);
    if (fixture.needsNextWeek) await goToNextWeek(page);
    await page.locator(".fc-event-booked").first().click();
    await page.setViewportSize({ width: 390, height: 844 });
    const dialog = page.getByRole("dialog");
    // The session card shows the whole note; there is no "Show more" step any more.
    await expect(dialog.getByRole("button", { name: /Show more|Показати більше/ })).toHaveCount(0);
    const content = dialog.getByText("Session preference");
    await expect(content).toContainText(note);
    expect(await content.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.goto(`/masseur/dashboard?slot=${encodeURIComponent(fixture.slotStartIso)}`);
    await expect(content).toContainText(note, { timeout: 15_000 });
    expect(await content.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(page.url()).not.toContain("Session");
  } finally {
    await masseurContext.close();
  }
});
