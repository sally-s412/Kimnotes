import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

const card = (page: Page, name: string) => page.locator('[data-testid=nb-card]', { has: page.locator('.nb-name', { hasText: name }) });

async function searchCount(page: Page, q: string) {
  await page.keyboard.press('Control+k');
  await page.locator('.search-panel input').fill(q);
  await page.waitForTimeout(300);
  const n = await page.locator('.search-results .result').count();
  await page.keyboard.press('Escape');
  return n;
}

test('private notebook: PIN setup, hidden from search, unlock to open, gate after reload, relock', async ({ page }) => {
  await openApp(page);
  expect(await searchCount(page, 'ca nhan')).toBeGreaterThan(0);

  // make "Cá nhân" private → first time asks for a new PIN
  await page.getByRole('button', { name: 'Thêm: Cá nhân' }).first().click();
  await page.getByRole('menuitem', { name: 'Đặt làm riêng tư' }).click();
  const dlg = page.getByRole('dialog', { name: 'Đặt mã PIN' });
  await expect(dlg).toBeVisible();
  await dlg.getByLabel('Mã PIN mới').fill('12');
  await dlg.getByLabel('Nhập lại mã PIN').fill('12');
  await dlg.getByRole('button', { name: 'Lưu' }).click();
  await expect(dlg.getByRole('alert')).toContainText('ít nhất 4');
  await dlg.getByLabel('Mã PIN mới').fill('2468');
  await dlg.getByLabel('Nhập lại mã PIN').fill('2468');
  await dlg.getByRole('button', { name: 'Lưu' }).click();
  await expect(dlg).toBeHidden();
  await expect(card(page, 'Cá nhân').locator('.private-veil')).toBeVisible();

  // not searchable while locked
  expect(await searchCount(page, 'ca nhan')).toBe(0);

  // opening asks for the PIN; a wrong PIN is refused
  await page.getByRole('button', { name: /^Mở: Cá nhân/ }).click();
  const unlock = page.getByRole('dialog', { name: 'Sổ riêng tư' });
  await expect(unlock).toBeVisible();
  await unlock.getByLabel('Mã PIN').fill('0000');
  await unlock.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(unlock.getByRole('alert')).toHaveText('Sai mã PIN.');
  await expect(page.getByTestId('editor')).toHaveCount(0);
  await unlock.getByLabel('Mã PIN').fill('2468');
  await unlock.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(page.locator('.dtab.active')).toContainText('Cá nhân');
  await expect(page.locator('.page').first()).toBeVisible();

  // after a reload the restored tab is gated
  await page.reload();
  await expect(page.getByTestId('lock-gate')).toBeVisible();
  await expect(page.locator('.page')).toHaveCount(0);
  await page.getByTestId('lock-gate').getByRole('button', { name: 'Mở khóa' }).click();
  await page.getByRole('dialog', { name: 'Sổ riêng tư' }).getByLabel('Mã PIN').fill('2468');
  await page.keyboard.press('Enter');
  await expect(page.locator('.page').first()).toBeVisible();
  expect(await searchCount(page, 'ca nhan')).toBeGreaterThan(0);

  // settings: lock again right away
  await page.goto('/#/settings');
  const privacy = page.getByTestId('privacy');
  await expect(privacy).toContainText('1 sổ riêng tư');
  await privacy.getByRole('button', { name: 'Khóa lại ngay' }).click();
  await page.goto('/');
  await expect(card(page, 'Cá nhân').locator('.private-veil')).toBeVisible();

  // making it public again needs the PIN
  await page.getByRole('button', { name: 'Thêm: Cá nhân' }).first().click();
  await page.getByRole('menuitem', { name: 'Bỏ riêng tư' }).click();
  const confirm = page.getByRole('dialog', { name: 'Xác nhận bằng mã PIN' });
  await confirm.getByLabel('Mã PIN').fill('2468');
  await page.keyboard.press('Enter');
  await expect(card(page, 'Cá nhân').locator('.private-veil')).toHaveCount(0);
  expect(await searchCount(page, 'ca nhan')).toBeGreaterThan(0);
});
