import { expect, test } from '@playwright/test';
import { drawStroke, inkCount, openApp, openNotebook, waitSaved } from './helpers';

test('phone: library, off-canvas nav, open + write + reload', async ({ page }) => {
  await openApp(page);
  // sidebar hidden until the menu button is used
  await expect(page.locator('.sidebar')).not.toBeInViewport();
  await page.getByRole('button', { name: 'Menu' }).first().click();
  await expect(page.locator('.sidebar')).toBeInViewport();
  await page.locator('.scrim').click({ position: { x: 370, y: 400 } });
  await expect(page.locator('[data-testid=nb-card]')).toHaveCount(4);
  const [a, b] = [await page.locator('[data-testid=nb-card]').nth(0).boundingBox(), await page.locator('[data-testid=nb-card]').nth(1).boundingBox()];
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(2); // two columns
  await openNotebook(page, 'Cá nhân');
  await expect(page.locator('.toolbar')).toBeVisible();
  await expect(page.locator('.mobile-pagebar')).toBeVisible();
  await drawStroke(page, [0.2, 0.2], [0.7, 0.25]);
  await waitSaved(page);
  await page.reload();
  await expect.poll(() => inkCount(page)).toBe(1);
});

test('phone: tap targets in toolbar are at least 44px', async ({ page }) => {
  await openApp(page);
  await openNotebook(page, 'Dự án');
  const sizes = await page.locator('.toolbar .tb-btn').evaluateAll((els) => els.map((e) => [e.getBoundingClientRect().width, e.getBoundingClientRect().height]));
  for (const [w, h] of sizes) {
    expect(w).toBeGreaterThanOrEqual(44);
    expect(h).toBeGreaterThanOrEqual(44);
  }
});

test('phone: Cover Studio keeps the create button reachable', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: /Tạo mới/ }).first().click();
  await page.getByRole('menuitem', { name: /Sổ tay/ }).click();
  await expect(page.getByTestId('studio-submit')).toBeInViewport();
  await page.getByRole('tab', { name: 'Mẫu giấy' }).click();
  await page.mouse.wheel(0, 2000);
  await expect(page.getByTestId('studio-submit')).toBeInViewport();
  await page.getByTestId('studio-submit').click();
  await expect(page.getByTestId('editor')).toBeVisible();
});

test('phone: quick note button opens a full-screen text box', async ({ page }) => {
  await openApp(page);
  await page.getByTestId('compose-fab').click();
  const box = page.getByTestId('compose');
  await expect(box).toBeVisible();
  const r = (await box.boundingBox())!;
  expect(r.width).toBeGreaterThan(380);
  await expect(page.getByTestId('compose-save')).toBeInViewport();
  await page.keyboard.type('Mua sữa');
  await page.keyboard.press('Enter');
  await page.keyboard.type('[] trứng');
  await page.getByTestId('compose-save').click();
  await expect(page.getByRole('button', { name: 'Mở: Mua sữa' })).toBeVisible();
});

test('phone: Ghi chú list → detail → back to the same place; tick a to-do', async ({ page }) => {
  await openApp(page);
  for (const t of ['Demo thứ Sáu', 'Đi chợ', 'Gọi mẹ']) {
    await page.getByTestId('compose-fab').click();
    await expect(page.getByTestId('compose').locator('[contenteditable=true]').first()).toBeFocused();
    await page.keyboard.type(t);
    await page.keyboard.press('Enter');
    await page.keyboard.type('[] việc của ' + t);
    await page.getByTestId('compose-save').click();
    await expect(page.getByTestId('compose')).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Menu' }).first().click();
  await page.getByTestId('nav-notes').click();
  await expect(page.getByTestId('notes-fab')).toBeInViewport();
  await page.getByTestId('notes-search').fill('demo');
  await expect(page.getByTestId('note-row')).toHaveCount(1);
  await page.getByTestId('note-row').first().locator('.note-open').click();
  const detail = page.getByTestId('note-detail');
  await expect(detail).toBeInViewport();
  const box = detail.locator('input[type=checkbox]').first();
  await box.check();
  await expect(box).toBeChecked();
  await detail.getByRole('button', { name: 'Quay lại' }).click();
  await expect(page.getByTestId('notes-search')).toHaveValue('demo');
  await expect(page.getByTestId('note-row')).toHaveCount(1);
  // touch targets in the list
  const h = await page.locator('.note-open').first().evaluate((el) => el.getBoundingClientRect().height);
  expect(h).toBeGreaterThanOrEqual(44);
});

test('phone: open a Markdown file, read the table, close leaves the list clean', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Menu' }).first().click();
  await page.getByTestId('nav-notes').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('md-open').click();
  await (await chooser).setFiles({ name: 'SRS.md', mimeType: '', buffer: Buffer.from('# SRS\n\n| A | B | C | D | E | F |\n|---|---|---|---|---|---|\n| một | hai | ba | bốn | năm | sáu sáu sáu sáu sáu sáu |\n\n- [ ] việc\n') });
  await expect(page.getByTestId('md-file')).toBeVisible();
  await expect(page.getByTestId('md-preview').locator('table')).toBeVisible();
  await expect(page.getByTestId('md-mode-split')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await page.getByTestId('md-file').getByRole('button', { name: 'Đóng' }).first().click();
  await expect(page.getByTestId('md-file')).toHaveCount(0);
  await expect(page.getByTestId('note-row')).toHaveCount(0);
});
