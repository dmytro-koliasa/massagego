import { openDashboardTab } from "./helpers/dashboard-tabs";
import { expect, test } from "@playwright/test";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";
import { goToNextWeek } from "./helpers/calendar";

test.describe.configure({ mode: "serial" });

test("failed saves restore the draft and edits made during a save remain unsaved (#369)", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("dashboardSave");
  const prisma = createE2EPrismaClient();
  try {
    await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
    const name = page.locator("#profile-name");
    const save = page.getByRole("button", { name: /Save changes|Зберегти зміни/ });
    await openDashboardTab(page, "profile");
    await name.fill("First Draft");
    await page.route("**/api/masseur/profile", async route => {
      if (route.request().method() !== "PATCH") return route.continue();
      await route.fulfill({ status: 409, json: { error: "slot_booked", start: fixture.slotStartIso } });
    });
    await save.click();
    await expect(page.getByRole("button", { name: /Remove conflicting change|Прибрати конфліктну зміну/ })).toBeVisible();
    expect((await prisma.user.findUniqueOrThrow({
      where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
    })).name).not.toBe("First Draft");
    await page.unroute("**/api/masseur/profile");
    await page.reload();
    await page.getByRole("button", { name: /Restore draft|Відновити чернетку/ }).click();
    await expect(name).toHaveValue("First Draft");
    await openDashboardTab(page, "schedule");
    if (fixture.needsNextWeek) await goToNextWeek(page);

    let release!: () => void;
    let received!: () => void;
    const paused = new Promise<void>(resolve => { release = resolve; });
    const started = new Promise<void>(resolve => { received = resolve; });
    await page.route("**/api/masseur/profile", async route => {
      if (route.request().method() !== "PATCH") return route.continue();
      received();
      await paused;
      await route.continue();
    });
    await save.click();
    await started;
    await openDashboardTab(page, "profile");
    await name.fill("Later Draft");
    await openDashboardTab(page, "schedule");
    await page.locator(".fc-event-available").first().click();
    await page.getByRole("dialog").getByRole("button", { name: /Make unavailable|Зробити недоступним/ }).click();
    release();
    await expect(page.getByText(/Profile saved\.|Профіль збережено\./)).toBeVisible();
    await expect(name).toHaveValue("Later Draft");
    await expect(page.getByText(/changes that have not been saved|У вас є незбережені зміни\./)).toBeVisible();
    expect((await prisma.user.findUniqueOrThrow({
      where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
    })).name).toBe("First Draft");
    expect(await prisma.availabilitySlot.count({
      where: { masseur: { email: fixture.masseurEmail }, start: new Date(fixture.slotStartIso) },
    })).toBe(1);
    await page.reload();
    await page.getByRole("button", { name: /Restore draft|Відновити чернетку/ }).click();
    await expect(name).toHaveValue("Later Draft");
    if (fixture.needsNextWeek) await goToNextWeek(page);
    await expect(page.locator(".fc-event-available")).toHaveCount(0);
  } finally {
    await prisma.$disconnect();
  }
});

test("a lost response is checked without repeating the save (#369)", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("dashboardSave");
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await openDashboardTab(page, "schedule");
  if (fixture.needsNextWeek) await goToNextWeek(page);
  await page.locator(".fc-event-available").first().click();
  await page.getByRole("dialog").getByRole("button", { name: /Make unavailable|Зробити недоступним/ }).click();
  let writes = 0;
  await page.route("**/api/masseur/profile", async route => {
    if (route.request().method() !== "PATCH") return route.continue();
    writes++;
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    await route.abort("connectionreset");
  });
  await openDashboardTab(page, "profile");
  await page.locator("#profile-name").fill("  Recovered Save  ");
  await page.getByRole("button", { name: /Save changes|Зберегти зміни/ }).click();
  await expect(page.getByText(/Profile saved\.|Профіль збережено\./)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#profile-name")).toHaveValue("Recovered Save");
  await expect(page.getByText(/changes that have not been saved|У вас є незбережені зміни\./)).toHaveCount(0);
  expect(writes).toBe(1);
  await expect(page.getByRole("button", { name: /Check saved changes|Перевірити збережені зміни/ })).toHaveCount(0);
  await expect(page.locator(".fc-event-available")).toHaveCount(0);
});

test("an uncertain save survives a reload and can be checked later (#369)", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("dashboardSave");
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  let writes = 0;
  let canCheck = false;
  await page.route("**/api/masseur/profile*", async route => {
    if (route.request().method() === "PATCH") {
      writes++;
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      return route.abort("connectionreset");
    }
    if (!canCheck) return route.fulfill({ status: 503, json: { error: "offline" } });
    return route.continue();
  });
  await openDashboardTab(page, "profile");
  await page.locator("#profile-name").fill("Saved Before Reload");
  await page.getByRole("button", { name: /Save changes|Зберегти зміни/ }).click();
  await expect(page.getByText(/does not confirm the save|не підтверджують збереження/)).toBeVisible({ timeout: 20_000 });
  await page.reload();
  await page.getByRole("button", { name: /Restore draft|Відновити чернетку/ }).click();
  await expect(page.getByText(/does not confirm the save|не підтверджують збереження/)).toBeVisible({ timeout: 20_000 });
  canCheck = true;
  const check = page.getByRole("button", { name: /Check saved changes|Перевірити збережені зміни/ });
  await expect(check).toBeEnabled();
  await check.click();
  await expect(page.getByText(/Profile saved\.|Профіль збережено\./)).toBeVisible({ timeout: 20_000 });
  expect(writes).toBe(1);
});

test("a session refresh failure does not report a failed save (#369)", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("dashboardSave");
  const prisma = createE2EPrismaClient();
  try {
    await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
    await page.route("**/api/auth/masseur/session*", async route => {
      await route.fulfill({ status: 503, json: { error: "test" } });
    });
    await openDashboardTab(page, "profile");
    await page.locator("#profile-name").fill("Saved Despite Refresh Failure");
    await page.getByRole("button", { name: /Save changes|Зберегти зміни/ }).click();
    await expect(page.getByText(/Profile saved\.|Профіль збережено\./)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/interface could not be refreshed|не вдалося оновити дані інтерфейсу/)).toBeVisible({ timeout: 15_000 });
    expect((await prisma.user.findUniqueOrThrow({
      where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
    })).name).toBe("Saved Despite Refresh Failure");
  } finally {
    await prisma.$disconnect();
  }
});
