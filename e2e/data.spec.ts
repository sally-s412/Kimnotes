import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { drawStroke, inkCount, openApp, openNotebook, waitSaved } from './helpers';
import { makePdf } from './fixtures';

test('import PDF: per-page size + rotation, text searchable, annotate, export PDF', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: /Tạo mới/ }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: /Nhập PDF/ }).click();
  await (await chooser).setFiles({ name: 'Bao cao quy 3.pdf', mimeType: 'application/pdf', buffer: makePdf([['Quarterly report', 'Revenue grew'], ['Appendix landscape']]) });
  await expect(page.getByTestId('editor')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.dtab.active')).toContainText('Bao cao quy 3');
  await expect(page.locator('.page')).toHaveCount(2);
  const [p1, p2] = [await page.locator('.page').nth(0).boundingBox(), await page.locator('.page').nth(1).boundingBox()];
  expect(p1!.height).toBeGreaterThan(p1!.width); // portrait
  expect(p2!.width).toBeGreaterThan(p2!.height); // /Rotate 90 → landscape
  await expect(page.locator('.page').first().locator('canvas.pdf-layer')).toBeVisible();

  // annotate on top of the PDF and save
  await drawStroke(page, [0.2, 0.2], [0.6, 0.22]);
  await waitSaved(page);

  // text is searchable
  await page.keyboard.press('Control+k');
  await page.locator('.search-panel input').fill('revenue');
  await expect(page.locator('.search-results .result').first()).toContainText('Bao cao quy 3');
  await page.keyboard.press('Escape');

  // export to PDF
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: /Chia sẻ/ }).click();
  await page.getByRole('menuitem', { name: /Xuất PDF/ }).click();
  const file = await (await dl).path();
  const bytes = readFileSync(file);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(bytes.toString('latin1')).toMatch(/\/Count 2/);
});

test('backup export → restore into an empty device (copy duplicates)', async ({ page, browser }) => {
  await openApp(page);
  await openNotebook(page, 'Cá nhân');
  await drawStroke(page, [0.2, 0.2], [0.6, 0.25]);
  await waitSaved(page);
  await page.goto('/#/settings');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: /Xuất toàn bộ thư viện/ }).click();
  const zipPath = await (await dl).path();

  // fresh profile = new device
  const ctx2 = await browser.newContext({ locale: 'vi-VN', viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const p2 = await ctx2.newPage();
  await openApp(p2);
  await p2.goto('/#/settings');
  const chooser = p2.waitForEvent('filechooser');
  await p2.getByRole('button', { name: /Khôi phục từ bản sao lưu/ }).click();
  await (await chooser).setFiles(zipPath);
  // summary dialog: samples on the new device have different ids, so there are no duplicates
  const dlg = p2.getByRole('dialog');
  await expect(dlg).toContainText('4 sổ');
  await dlg.locator('.btn-primary').click();
  await expect(p2.locator('.toast', { hasText: /Đã khôi phục/ })).toBeVisible({ timeout: 15_000 });
  await p2.goto('/#/library');
  await expect(p2.locator('[data-testid=nb-card]')).toHaveCount(8);
  await p2.reload();
  await expect(p2.locator('[data-testid=nb-card]')).toHaveCount(8);
  // the restored "Cá nhân" keeps the stroke
  const cards = p2.locator('[data-testid=nb-card]').filter({ hasText: 'Cá nhân' });
  await expect(cards).toHaveCount(2);
  const counts: number[] = [];
  for (let i = 0; i < 2; i++) {
    await cards.nth(i).locator('.cover-btn').click();
    await expect(p2.locator('.page').first()).toBeVisible();
    await p2.waitForTimeout(400);
    counts.push(await inkCount(p2));
    await p2.goto('/#/library');
  }
  expect(counts.sort()).toEqual([0, 1]);
  await ctx2.close();
});

test('invalid backup file is rejected without touching data', async ({ page }) => {
  await openApp(page);
  await page.goto('/#/settings');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Khôi phục từ bản sao lưu/ }).click();
  await (await chooser).setFiles({ name: 'fake.zip', mimeType: 'application/zip', buffer: Buffer.from('not a zip at all') });
  await expect(page.locator('.toast').filter({ hasText: /không hợp lệ/i })).toBeVisible();
  await page.goto('/#/library');
  await expect(page.locator('[data-testid=nb-card]')).toHaveCount(4);
});

test('two tabs: edits in one appear in the other', async ({ page, context }) => {
  await openApp(page);
  await openNotebook(page, 'Cá nhân');
  const other = await context.newPage();
  await other.goto('/#/notebook');
  await expect(other.getByTestId('editor')).toBeVisible();
  const before = await inkCount(other);
  await drawStroke(page, [0.2, 0.2], [0.6, 0.25]);
  await waitSaved(page);
  await expect.poll(() => inkCount(other), { timeout: 8000 }).toBe(before + 1);
});

test('theme and language preferences apply and persist', async ({ page }) => {
  await openApp(page);
  await page.goto('/#/settings');
  await page.getByRole('radio', { name: 'Tối' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.getByRole('radio', { name: '한국어' }).click();
  await expect(page.getByRole('heading', { name: '설정' })).toBeVisible();
});

test('works offline after first load (service worker)', async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'vi-VN', serviceWorkers: 'allow', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openApp(page);
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, { timeout: 15_000 });
  await page.waitForTimeout(1500); // precache
  await ctx.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Thư viện' })).toBeVisible();
  await expect(page.locator('.offline-bar')).toBeVisible();
  await openNotebook(page, 'Dự án');
  await ctx.close();
});
