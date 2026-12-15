import { expect, test } from '@playwright/test';
import { signInAsClient } from './helpers/client-auth';
import { ensureBookingFixture } from './helpers/ensure-booking-fixture';
import { goToNextWeek } from './helpers/calendar';
import { createE2EPrismaClient } from './helpers/prisma';

test('a client sees a clear error if the session disappears before submitting (#394)', async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture('expiredComplaint');
  if (!fixture.bookingId) throw new Error('test session missing');
  const prisma = createE2EPrismaClient();
  try {
    await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
    if (fixture.needsNextWeek) await goToNextWeek(page, 'last');
    await page.locator('.fc-event-booked-mine').first().click();
    await page.getByRole('dialog').getByRole('button', { name: /Report|Поскаржитися/ }).click();
    const report = page.getByRole('dialog');
    await report.locator('textarea').fill('Unsent complaint draft');
    await prisma.booking.delete({ where: { id: fixture.bookingId } });
    await report.getByRole('button', { name: /Submit report|Надіслати скаргу/ }).click();
    await expect(page.getByText(/This session is no longer available|Цей сеанс більше недоступний/)).toBeVisible();
    await expect(report.locator('textarea')).toHaveValue('Unsent complaint draft');
    await expect(page.getByText(/Report submitted\.|Скаргу надіслано\./)).toHaveCount(0);
  } finally {
    await prisma.$disconnect();
  }
});
