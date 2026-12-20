import { expect, test } from '@playwright/test';
import { drawStroke, inkCount, openApp, openNotebook, waitSaved } from './helpers';

test('draw a stroke → saved → survives reload; undo/redo per stroke', async ({ page }) => {
  await openApp(page);
  await openNotebook(page, 'Cá nhân');
  const before = await inkCount(page);
  await drawStroke(page, [0.2, 0.3], [0.6, 0.35]);
  await drawStroke(page, [0.2, 0.4], [0.6, 0.45]);
  await expect.poll(() => inkCount(page)).toBe(before + 2);
  await page.keyboard.press('Control+z');
  await expect.poll(() => inkCount(page)).toBe(before + 1);
  await page.keyboard.press('Control+Shift+z');
  await expect.poll(() => inkCount(page)).toBe(before + 2);
  await waitSaved(page);
  await page.reload();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect.poll(() => inkCount(page)).toBe(before + 2);
});

test('eraser removes a stroke; lasso selects and deletes', async ({ page }) => {
  await openApp(page);
  await openNotebook(page, 'Cá nhân');
  await drawStroke(page, [0.2, 0.3], [0.6, 0.3]);
  await drawStroke(page, [0.2, 0.5], [0.6, 0.5]);
  const n = await inkCount(page);
  await page.getByRole('button', { name: /^Tẩy/ }).click();
  await drawStroke(page, [0.4, 0.25], [0.4, 0.35]);
  await expect.poll(() => inkCount(page)).toBe(n - 1);
  await page.getByRole('button', { name: /^Chọn \(lasso\)/ }).click();
  const box = (await page.locator('.page').first().boundingBox())!;
  const pts: [number, number][] = [[0.1, 0.45], [0.7, 0.45], [0.7, 0.55], [0.1, 0.55], [0.1, 0.45]];
  await page.mouse.move(box.x + box.width * pts[0][0], box.y + box.height * pts[0][1]);
  await page.mouse.down();
  for (const [x, y] of pts.slice(1)) await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.sel-bar')).toBeVisible();
  await page.keyboard.press('Delete');
  await expect.poll(() => inkCount(page)).toBe(n - 2);
});

test('Vietnamese text box saves and is found by search without diacritics', async ({ page }) => {
  await openApp(page);
  await openNotebook(page, 'Cá nhân');
  await page.getByRole('button', { name: /^Chữ/ }).click();
  const box = (await page.locator('.page').first().boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.3);
  const ed = page.locator('.tx-edit');
  await expect(ed).toBeVisible();
  await page.keyboard.type('Họp với đội thiết kế lúc chín giờ');
  await page.keyboard.press('Escape');
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.45);
  await waitSaved(page);
  await page.reload();
  await expect(page.locator('.page').first().locator('.tx', { hasText: 'Họp với đội thiết kế' })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.locator('.search-panel input').fill('doi thiet ke');
  const hit = page.locator('.search-results .result', { hasText: 'Cá nhân' }).first();
  await expect(hit).toBeVisible();
  await expect(hit).toContainText('đội thiết kế');
  await hit.click();
  await expect(page.locator('.dtab.active')).toContainText('Cá nhân');
});

test('pages: add, rename, duplicate, delete and restore from page trash', async ({ page }) => {
  await openApp(page);
  await openNotebook(page, 'Cá nhân');
  await expect(page.locator('.thumb')).toHaveCount(1);
  await page.getByRole('button', { name: 'Thêm trang' }).click();
  await expect(page.locator('.thumb')).toHaveCount(2);
  await page.locator('.thumb').nth(1).getByRole('button', { name: /^Thêm:/ }).click();
  await page.getByRole('menuitem', { name: 'Đặt tên trang' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Kế hoạch tuần');
  await page.getByRole('dialog').locator('button[type=submit]').click();
  await expect(page.locator('.thumb').nth(1)).toContainText('Kế hoạch tuần');
  await page.locator('.thumb').nth(1).getByRole('button', { name: /^Thêm:/ }).click();
  await page.getByRole('menuitem', { name: 'Nhân bản trang' }).click();
  await expect(page.locator('.thumb')).toHaveCount(3);
  await page.locator('.thumb').nth(2).getByRole('button', { name: /^Thêm:/ }).click();
  await page.getByRole('menuitem', { name: 'Xóa trang' }).click();
  await expect(page.locator('.thumb')).toHaveCount(2);
  await page.getByRole('button', { name: 'Thêm', exact: true }).click();
  await page.getByRole('menuitemradio', { name: /Trang đã xóa/ }).click();
  await page.locator('.side-panel').getByRole('button', { name: /Khôi phục/ }).click();
  await expect(page.locator('.thumb')).toHaveCount(3);
  await waitSaved(page);
  await page.reload();
  await expect(page.locator('.thumb')).toHaveCount(3);
});

test('tabs restore the open notebooks after reload', async ({ page }) => {
  await openApp(page);
  await openNotebook(page, 'Dự án');
  await page.getByRole('button', { name: 'Thư viện' }).first().click();
  await openNotebook(page, 'Ý tưởng');
  await expect(page.locator('.dtab')).toHaveCount(2);
  await page.reload();
  await expect(page.locator('.dtab')).toHaveCount(2);
  await expect(page.locator('.dtab.active')).toContainText('Ý tưởng');
  await page.locator('.dtab', { hasText: 'Dự án' }).locator('.tab-btn').click();
  await expect(page.locator('.page').first().locator('.tx', { hasText: 'Kế hoạch ra mắt' })).toBeVisible();
});

test('handwritten quick note (shortcut, then "Viết tay") creates a page in "Ghi chú nhanh"', async ({ page }) => {
  await openApp(page);
  await page.keyboard.press('Alt+n');
  await page.getByTestId('compose').getByRole('button', { name: 'Viết tay' }).click();
  await expect(page.locator('.dtab.active')).toContainText('Ghi chú nhanh');
  await drawStroke(page, [0.2, 0.2], [0.5, 0.25]);
  await waitSaved(page);
  await page.getByRole('button', { name: 'Thư viện' }).first().click();
  await expect(page.locator('[data-testid=nb-card]', { hasText: 'Ghi chú nhanh' })).toBeVisible();
});

test('text and shape tools, colour + width, selection toolbar copy/duplicate', async ({ page }) => {
  await openApp(page);
  await openNotebook(page, 'Cá nhân');
  await page.getByRole('radio', { name: '#E5484D' }).click();
  await page.getByRole('radio', { name: 'Đậm' }).click();
  await drawStroke(page, [0.2, 0.2], [0.5, 0.2]);
  const stroke = page.locator('.page').first().locator('svg.ink path').last();
  await expect(stroke).toHaveAttribute('fill', /#E5484D/i);
  await page.getByRole('button', { name: /^Hình học/ }).click();
  const box = (await page.locator('.page').first().boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5, { steps: 8 });
  await page.mouse.up();
  const n = await inkCount(page);
  await page.keyboard.press('Control+a');
  await expect(page.locator('.sel-count')).toHaveText(String(n));
  await page.keyboard.press('Control+d');
  await expect.poll(() => inkCount(page)).toBe(n * 2);
});
