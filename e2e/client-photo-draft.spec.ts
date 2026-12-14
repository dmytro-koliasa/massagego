import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ensureBookingFixture } from './helpers/ensure-booking-fixture';
import { signInAsClient } from './helpers/client-auth';
import { createE2EPrismaClient } from './helpers/prisma';

const sample = path.join(__dirname, 'fixtures', 'gallery-sample.png');
test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 15_000 });

async function choosePhoto(page: Page) {
  await page.getByRole('button', { name: /^(Add photo|Change photo|Додати фото|Змінити фото)$/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type="file"]').setInputFiles(sample);
  const save = dialog.getByRole('button', { name: /Save photo|Зберегти фото/ });
  await expect(save).toBeEnabled({ timeout: 20_000 });
  await save.click();
}

test('photo changes preserve the profile draft, including edits during upload (#371)', async ({ page }) => {
  test.setTimeout(180_000);
  const fixture = await ensureBookingFixture('clientPhotoDraft');
  const prisma = createE2EPrismaClient();
  try {
    await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
    await page.getByRole('button', { name: 'ENG' }).click();
    const name = page.locator('#client-profile-name');
    const saveProfile = page.getByRole('button', { name: /^Save profile$|^Зберегти профіль$/ });
    await name.fill('Photo Draft Before');
    const city = page.getByTestId('city-search-input');
    await page.route('**/api/geocode/city?*', route => route.fulfill({ json: { results: [{
      id: 'test-lviv', placeId: 'test-lviv', countryCode: 'UA', label: 'Lviv', detail: 'Ukraine', nameEn: 'Lviv', nameUk: 'Львів', lat: 49.84, lon: 24.03,
    }] } }));
    await city.fill('Lviv');
    await page.getByTestId('city-search-button').click();
    await page.getByRole('option', { name: /Lviv/ }).click();
    await page.getByRole('textbox', { name: 'Instagram' }).fill('https://instagram.com/testprofile');
    const languages = page.getByRole('combobox', { name: 'Preferred language for communication' });
    await languages.fill('Italian');
    await page.getByRole('option', { name: 'Italian' }).click();
    let release!: () => void;
    let received!: () => void;
    const paused = new Promise<void>(resolve => { release = resolve; });
    const started = new Promise<void>(resolve => { received = resolve; });
    await page.route('**/api/client/profile', async route => {
      if (route.request().method() !== 'POST') return route.continue();
      received();
      await paused;
      await route.continue();
    });
    await choosePhoto(page);
    await started;
    await expect(saveProfile).toBeDisabled();
    await name.fill('Photo Draft During');
    release();
    await expect(page.getByText(/Photo updated\.|Фото оновлено\./)).toBeVisible({ timeout: 30_000 });
    await expect(name).toHaveValue('Photo Draft During');
    await expect(city).toHaveValue('Lviv');
    await expect(page.getByRole('textbox', { name: 'Instagram' })).toHaveValue('https://instagram.com/testprofile');
    await expect(page.getByRole('button', { name: 'Remove Italian' })).toBeVisible();
    const user = await prisma.user.findFirstOrThrow({ where: { phone: fixture.clientPhone, portal: 'client' } });
    expect(user.name).not.toBe('Photo Draft During');
    expect(user.image).toBeTruthy();
    await page.unroute('**/api/client/profile');
    await page.getByRole('button', { name: /^Delete photo$|^Видалити фото$/ }).click();
    await expect(page.getByText(/Photo removed\.|Фото видалено\./)).toBeVisible({ timeout: 30_000 });
    await expect(name).toHaveValue('Photo Draft During');
    await expect(city).toHaveValue('Lviv');
    let releaseSave!: () => void;
    let saveReceived!: () => void;
    const savePaused = new Promise<void>(resolve => { releaseSave = resolve; });
    const saveStarted = new Promise<void>(resolve => { saveReceived = resolve; });
    await page.route('**/api/client/profile', async route => {
      if (route.request().method() !== 'PATCH') return route.continue();
      saveReceived();
      await savePaused;
      await route.continue();
    });
    await saveProfile.click();
    await saveStarted;
    await expect(page.getByRole('button', { name: /^Add photo$|^Додати фото$/ })).toBeDisabled();
    await name.fill('Photo Draft Later');
    releaseSave();
    await expect(page.getByText(/Profile saved\.|Профіль збережено\./)).toBeVisible();
    await expect(name).toHaveValue('Photo Draft Later');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe('Photo Draft During');
    await page.unroute('**/api/client/profile');
    await saveProfile.click();
    await expect.poll(async () => (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe('Photo Draft Later');
    await page.reload();
    await expect(name).toHaveValue('Photo Draft Later');
    const saved = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(saved.image).toBeNull();
    expect(saved.cityPlaceId).toBe('test-lviv');
    expect(saved.communicationLanguages).toContain('it');
  } finally {
    await prisma.$disconnect();
  }
});

test('a lost photo response is checked without repeating the upload (#371)', async ({ page }) => {
  test.setTimeout(180_000);
  const fixture = await ensureBookingFixture('clientPhotoDraft');
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  const name = page.locator('#client-profile-name');
  await name.fill('Unsent client draft');
  let uploads = 0;
  await page.route('**/api/client/profile', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    uploads++;
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    await route.abort('connectionreset');
  });
  await choosePhoto(page);
  await expect(page.getByText(/result of the photo change is unknown|Результат зміни фото невідомий/)).toBeVisible({ timeout: 30_000 });
  await expect(name).toHaveValue('Unsent client draft');
  const continueButton = page.getByRole('button', { name: /Continue with current photo|Продовжити з поточним фото/ });
  await expect(continueButton).toBeEnabled({ timeout: 20_000 });
  expect(uploads).toBe(1);
  await continueButton.click();
  await page.unroute('**/api/client/profile');
  let deletions = 0;
  await page.route('**/api/client/profile', async route => {
    if (route.request().method() !== 'DELETE') return route.continue();
    deletions++;
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    await route.abort('connectionreset');
  });
  await page.getByRole('button', { name: /^Delete photo$|^Видалити фото$/ }).click();
  await expect(page.getByText(/Photo removed\.|Фото видалено\./)).toBeVisible();
  expect(deletions).toBe(1);
  await expect(page.getByText(/result of the photo change is unknown|Результат зміни фото невідомий/)).toHaveCount(0);
  await expect(name).toHaveValue('Unsent client draft');
});

test('a session refresh failure does not report a photo save failure (#371)', async ({ page }) => {
  test.setTimeout(180_000);
  const fixture = await ensureBookingFixture('clientPhotoDraft');
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  const name = page.locator('#client-profile-name');
  await name.fill('Keep this draft');
  await page.route('**/api/auth/client/session*', route => route.fulfill({ status: 503, body: '{}' }));
  await choosePhoto(page);
  await expect(page.getByText(/Photo updated\.|Фото оновлено\./)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Save any profile edits before reloading|Перед оновленням сторінки збережіть/)).toBeVisible();
  await expect(name).toHaveValue('Keep this draft');
  await page.unroute('**/api/auth/client/session*');
  await page.getByRole('button', { name: /^Delete photo$|^Видалити фото$/ }).click();
  await expect(page.getByText(/Photo removed\.|Фото видалено\./)).toBeVisible();
});

test('cancelled and rejected photo uploads preserve the draft (#371)', async ({ page }) => {
  test.setTimeout(180_000);
  const fixture = await ensureBookingFixture('clientPhotoDraft');
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  const name = page.locator('#client-profile-name');
  await name.fill('Draft after cancellation');
  await page.getByRole('button', { name: /^(Add photo|Додати фото)$/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(name).toHaveValue('Draft after cancellation');
  await page.route('**/api/client/profile', route => {
    if (route.request().method() !== 'POST') return route.continue();
    return route.fulfill({ status: 400, json: { error: 'too_large' } });
  });
  await choosePhoto(page);
  await expect(page.getByText(/Photo must be smaller|Фото має бути меншим/)).toBeVisible();
  await expect(name).toHaveValue('Draft after cancellation');
  await expect(page.getByText(/result of the photo change is unknown|Результат зміни фото невідомий/)).toHaveCount(0);
});
