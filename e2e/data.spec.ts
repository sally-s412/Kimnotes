import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { drawStroke, inkCount, openApp, openNotebook, waitSaved } from './helpers';
import { makePdf } from './fixtures';

async function pdfItems(bytes: Uint8Array, pageNo = 1) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const pg = await doc.getPage(pageNo);
  const tc = await pg.getTextContent();
  return tc.items.flatMap((i) => ('str' in i ? [{ str: i.str, x: i.transform[4], y: i.transform[5] }] : []));
}
async function pdfText(bytes: Uint8Array) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) out.push((await (await doc.getPage(i)).getTextContent()).items.map((x) => ('str' in x ? x.str : '')).join(' '));
  return out;
}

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
  // the original PDF text stays selectable/searchable in the export
  const text = await pdfText(bytes);
  expect(text[0]).toContain('Quarterly report');
  expect(text[0]).toContain('Revenue grew');
});

test('exported notebook PDF has a selectable Vietnamese text layer at the right place', async ({ page }) => {
  await openApp(page);
  await openNotebook(page, 'Dự án');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: /Chia sẻ/ }).click();
  await page.getByRole('menuitem', { name: /Xuất PDF/ }).click();
  const bytes = readFileSync(await (await dl).path());
  const items = await pdfItems(bytes);
  const title = items.find((i) => i.str.includes('Kế hoạch ra mắt'));
  expect(title, JSON.stringify(items.slice(0, 5))).toBeTruthy();
  expect(items.map((i) => i.str).join(' ')).toContain('Duyệt thiết kế');
  // sample title sits at page units x≈84, top≈104 on an A4 page (794 units = 595.5 pt wide)
  expect(title!.x).toBeGreaterThan(60);
  expect(title!.x).toBeLessThan(80);
  expect(title!.y).toBeGreaterThan(841.9 - 180);
  expect(title!.y).toBeLessThan(841.9 - 90);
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

test('select text in an imported PDF and highlight it (one undo step)', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: /Tạo mới/ }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: /Nhập PDF/ }).click();
  await (await chooser).setFiles({ name: 'Ghi chu.pdf', mimeType: 'application/pdf', buffer: makePdf([['Quarterly report', 'Revenue grew']]) });
  await expect(page.locator('.page canvas.pdf-layer').first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Thêm', exact: true }).click();
  await page.getByRole('menuitemradio', { name: /Chọn văn bản/ }).click();
  const span = page.locator('.textLayer span', { hasText: 'Revenue grew' });
  await expect(span).toBeVisible();
  const before = await inkCount(page);
  await span.evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    const s = window.getSelection()!;
    s.removeAllRanges();
    s.addRange(r);
  });
  await page.locator('.pdf-sel-bar').getByRole('button', { name: 'Tô sáng' }).click();
  await expect.poll(() => inkCount(page)).toBe(before + 1);
  // the highlight covers the selected words
  const hl = (await page.locator('.page').first().locator('svg.ink path').last().boundingBox())!;
  const sb = (await span.boundingBox())!;
  expect(Math.abs(hl.x - sb.x)).toBeLessThan(sb.height);
  expect(Math.abs(hl.x + hl.width - (sb.x + sb.width))).toBeLessThan(sb.height);
  await page.keyboard.press('Control+z');
  await expect.poll(() => inkCount(page)).toBe(before);
});
