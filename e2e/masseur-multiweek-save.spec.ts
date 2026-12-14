import { expect, test } from '@playwright/test';
import { ensureBookingFixture } from './helpers/ensure-booking-fixture';
import { signInAsMasseur } from './helpers/masseur-auth';
import { goToNextWeek } from './helpers/calendar';

test('saves two full weeks together and refuses to exceed the limit (#370)', async ({ page }) => {
  test.setTimeout(240_000);
  const fixture = await ensureBookingFixture('multiweekSave');
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await page.locator('#profile-name').fill('Two Week Draft');
  await page.getByRole('button', { name: /Repeat week|Повторити тиждень/ }).click();
  await expect(page.getByText(/Save your profile and schedule before repeating|Збережіть профіль і розклад/)).toBeVisible();

  await goToNextWeek(page);
  await goToNextWeek(page);
  const allWeek = page.getByRole('checkbox', { name: /Mark all remaining slots|Позначити всі слоти тижня/ });
  await allWeek.check();
  await expect(page.getByText(/Unsaved hours: 126 \/ 252|Незбережені години: 126 \/ 252/)).toBeVisible();
  await goToNextWeek(page);
  await allWeek.check();
  await expect(page.getByText(/Unsaved hours: 252 \/ 252|Незбережені години: 252 \/ 252/)).toBeVisible();
  await goToNextWeek(page);
  await allWeek.click();
  await expect(page.getByText(/Save your changes before adding more hours|Збережіть зміни, перш ніж додавати години/)).toBeVisible();
  await expect(allWeek).not.toBeChecked();
  await expect(page.getByText(/Unsaved hours: 252 \/ 252|Незбережені години: 252 \/ 252/)).toBeVisible();
  await page.getByRole('button', { name: /Save profile|Зберегти профіль/ }).click();
  await expect(page.getByText(/Profile saved\.|Профіль збережено\./)).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.locator('#profile-name')).toHaveValue('Two Week Draft');
  await goToNextWeek(page);
  await goToNextWeek(page);
  await expect(page.locator('.fc-event-available')).toHaveCount(126, { timeout: 20_000 });
  await goToNextWeek(page);
  await expect(page.locator('.fc-event-available')).toHaveCount(126, { timeout: 20_000 });
});
