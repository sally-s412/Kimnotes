import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

test('first run shows seeded library in Vietnamese, in reference order', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('[data-testid=nb-card] .nb-name')).toHaveText(['Dự án', 'Ý tưởng', 'Nghiên cứu', 'Cá nhân']);
  await expect(page.locator('.folder-chip')).toHaveCount(2);
  await expect(page.getByRole('button', { name: /Tạo mới/ })).toBeVisible();
});

test('create notebook in Cover Studio, persists after reload', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: /Tạo mới/ }).click();
  await page.getByRole('menuitem', { name: /Sổ tay/ }).click();
  const studio = page.getByRole('dialog');
  await expect(studio).toBeVisible();
  await page.locator('#nb-name').fill('Sổ kiểm thử');
  // pick another cover
  await studio.locator('.cover-tile .tile-btn').nth(5).click();
  // paper tab: choose grid layout
  await studio.getByRole('tab', { name: 'Mẫu giấy' }).click();
  await studio.locator('.paper-tile .tile-btn').nth(3).click();
  await studio.getByRole('tab', { name: 'Khổ giấy' }).click();
  await studio.getByRole('button', { name: /A5/ }).click();
  await page.getByTestId('studio-submit').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.locator('.dtab.active')).toContainText('Sổ kiểm thử');
  await page.reload();
  await expect(page.locator('.dtab.active')).toContainText('Sổ kiểm thử');
  await page.getByRole('button', { name: 'Thư viện' }).first().click();
  await expect(page.locator('[data-testid=nb-card] .nb-name').first()).toHaveText('Sổ kiểm thử');
});

test('cancel in Cover Studio creates nothing', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: /Tạo mới/ }).click();
  await page.getByRole('menuitem', { name: /Sổ tay/ }).click();
  await page.locator('#nb-name').fill('Không tạo');
  await page.getByRole('button', { name: 'Hủy' }).click();
  await expect(page.locator('[data-testid=nb-card]')).toHaveCount(4);
});

test('folders: create, move notebook in, breadcrumb, cannot move folder into itself', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: /Tạo mới/ }).click();
  await page.getByRole('menuitem', { name: /Thư mục/ }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox').fill('Dự án 2026');
  await dlg.locator('button[type=submit]').click();
  await expect(page.locator('.folder-chip', { hasText: 'Dự án 2026' })).toBeVisible();

  // move "Ý tưởng" into the new folder via its menu
  await page.locator('[data-testid=nb-card]', { hasText: 'Ý tưởng' }).getByRole('button', { name: /^Thêm:/ }).click();
  await page.getByRole('menuitem', { name: /Chuyển đến/ }).click();
  const picker = page.getByRole('dialog');
  await picker.getByRole('button', { name: 'Dự án 2026' }).click();
  await picker.locator('.btn-primary').click();
  await expect(page.locator('[data-testid=nb-card]')).toHaveCount(3);

  await page.locator('.folder-chip', { hasText: 'Dự án 2026' }).click();
  await expect(page.locator('nav.crumbs')).toContainText('Dự án 2026');
  await expect(page.locator('[data-testid=nb-card] .nb-name')).toHaveText(['Ý tưởng']);

  // nested folder, then try to move parent into child: child must be disabled
  await page.getByRole('button', { name: /Tạo mới/ }).click();
  await page.getByRole('menuitem', { name: /Thư mục/ }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Con');
  await page.getByRole('dialog').locator('button[type=submit]').click();
  await page.locator('nav.crumbs').getByRole('button', { name: 'Thư viện' }).click();
  await page.locator('.folder-chip', { hasText: 'Dự án 2026' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Chuyển đến/ }).click();
  const p2 = page.getByRole('dialog');
  await expect(p2.getByRole('button', { name: 'Dự án 2026' })).toBeDisabled();
});

test('trash and restore notebook', async ({ page }) => {
  await openApp(page);
  await page.locator('[data-testid=nb-card]', { hasText: 'Cá nhân' }).getByRole('button', { name: /^Thêm:/ }).click();
  await page.getByRole('menuitem', { name: /thùng rác/i }).click();
  await expect(page.locator('[data-testid=nb-card]')).toHaveCount(3);
  await page.getByRole('link', { name: 'Thùng rác' }).or(page.getByRole('button', { name: 'Thùng rác' })).first().click();
  await expect(page.locator('[data-testid=nb-card]', { hasText: 'Cá nhân' })).toBeVisible();
  await page.locator('[data-testid=nb-card]', { hasText: 'Cá nhân' }).getByRole('button', { name: /^Thêm:/ }).click();
  await page.getByRole('menuitem', { name: 'Khôi phục' }).click();
  await expect(page.locator('[data-testid=nb-card]', { hasText: 'Cá nhân' })).toHaveCount(0);
  await page.waitForTimeout(300);
  await page.reload();
  await page.getByRole('button', { name: 'Thư viện' }).first().click();
  await expect(page.locator('[data-testid=nb-card]')).toHaveCount(4);
});

test('duplicate, rename, pin and favorite', async ({ page }) => {
  await openApp(page);
  const card = page.locator('[data-testid=nb-card]').filter({ has: page.getByText('Nghiên cứu', { exact: true }) });
  await card.getByRole('button', { name: /^Thêm:/ }).click();
  await page.getByRole('menuitem', { name: 'Nhân bản' }).click();
  await expect(page.locator('[data-testid=nb-card]')).toHaveCount(5);
  await card.getByRole('button', { name: /^Thêm:/ }).click();
  await page.getByRole('menuitem', { name: 'Đổi tên' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Nghiên cứu UX');
  await page.getByRole('dialog').locator('button[type=submit]').click();
  const renamed = page.locator('[data-testid=nb-card]', { hasText: 'Nghiên cứu UX' });
  await renamed.getByRole('button', { name: /^Thêm:/ }).click();
  await page.getByRole('menuitem', { name: 'Ghim', exact: true }).click();
  await expect(page.locator('[data-testid=nb-card] .nb-name').first()).toHaveText('Nghiên cứu UX');
  await renamed.getByRole('button', { name: /^Thêm:/ }).click();
  await page.getByRole('menuitem', { name: /Yêu thích/ }).click();
  await page.getByRole('button', { name: 'Yêu thích' }).first().click();
  await expect(page.locator('[data-testid=nb-card] .nb-name')).toHaveText(['Nghiên cứu UX']);
});
