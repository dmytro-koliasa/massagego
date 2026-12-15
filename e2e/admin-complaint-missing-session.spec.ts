import { expect, test } from '@playwright/test';
import { signInAsAdmin } from './helpers/admin-auth';
import { ensureAdminForE2E } from './helpers/ensure-admin';
import { ensureOpenComplaint } from './helpers/ensure-open-complaint';
import { createE2EPrismaClient } from './helpers/prisma';

test('admin can reopen a complaint whose session was deleted (#394)', async ({ page }) => {
  test.setTimeout(120_000);
  const admin = await ensureAdminForE2E();
  const complaint = await ensureOpenComplaint('retention');
  const prisma = createE2EPrismaClient();
  try {
    const row = await prisma.complaint.update({ where: { id: complaint.complaintId }, data: { status: 'resolved' } });
    if (!row.bookingId) throw new Error('test session missing');
    await prisma.booking.delete({ where: { id: row.bookingId } });
    await signInAsAdmin(page, admin.email, admin.password);
    await page.goto('/admin/complaints');
    await page.getByRole('button', { name: /^Resolved$|^Вирішено$/ }).first().click();
    const card = page.locator('li').filter({ hasText: complaint.body });
    await expect(card).toBeVisible({ timeout: 15_000 });
    await expect(card.getByText(/related session or review is unavailable|Пов’язаний сеанс або відгук недоступний/i)).toBeVisible();
    await card.getByRole('button', { name: /^Open$|^Відкриті$/ }).click();
    await expect(card).toHaveCount(0, { timeout: 15_000 });
    await page.getByRole('button', { name: /^Open$|^Відкриті$/ }).first().click();
    await expect(card.getByText(/related session or review is unavailable|Пов’язаний сеанс або відгук недоступний/i)).toBeVisible({ timeout: 15_000 });
    expect(await prisma.complaint.findUniqueOrThrow({ where: { id: complaint.complaintId } })).toMatchObject({ status: 'open', bookingId: null });
  } finally {
    await prisma.$disconnect();
  }
});
