import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openApp, waitSaved } from './helpers';

async function newDoc(page: Page) {
  await openApp(page);
  await page.getByRole('button', { name: 'Tạo mới' }).first().click();
  await page.getByRole('menuitem', { name: /Văn bản/ }).click();
  await expect(page.getByTestId('doc-paper')).toBeVisible();
}
const blocks = (page: Page) => page.locator('.doc-paper .doc-row');

test('document: write with Markdown shortcuts, lists, table, contents; persists and is searchable', async ({ page }) => {
  await newDoc(page);
  const title = page.getByLabel('Tiêu đề văn bản');
  await title.fill('Kế hoạch quý');
  await title.press('Enter');

  // first block is focused after Enter on the title
  await page.keyboard.type('# Mục tiêu chính');
  await expect(blocks(page).first()).toHaveClass(/h1/);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Tăng trưởng ');
  await page.keyboard.press('Control+b');
  await page.keyboard.type('bền vững');
  await page.keyboard.press('Control+b');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- Việc một');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Việc hai');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter'); // empty item leaves the list
  await page.keyboard.type('[] Gọi khách hàng');
  await page.keyboard.press('Enter');
  await page.keyboard.type('## Ngân sách');

  await expect(page.locator('.doc-row.li')).toHaveCount(2);
  await expect(page.locator('.doc-row.check')).toHaveCount(1);
  await expect(page.locator('.doc-row.h2 .doc-text')).toHaveText('Ngân sách');
  await expect(page.locator('.doc-text b')).toHaveText('bền vững');

  // table from the toolbar; Tab moves between cells
  await page.getByRole('toolbar').getByRole('button', { name: 'Bảng' }).click();
  const cells = page.locator('.doc-table .doc-cell');
  await expect(cells).toHaveCount(9);
  await cells.first().click();
  await page.keyboard.type('Hạng mục');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Chi phí');
  await expect(cells.nth(1)).toHaveText('Chi phí');

  // contents block lists the headings and the side outline too
  await page.getByRole('toolbar').getByRole('button', { name: 'Mục lục' }).click();
  await expect(page.locator('.doc-paper .doc-toc button')).toHaveText(['Mục tiêu chính', 'Ngân sách']);
  await expect(page.locator('.doc-outline button')).toHaveText(['Mục tiêu chính', 'Ngân sách']);

  await waitSaved(page);
  await page.reload();
  await expect(page.getByTestId('doc-paper')).toBeVisible();
  await expect(page.getByLabel('Tiêu đề văn bản')).toHaveValue('Kế hoạch quý');
  await expect(page.locator('.doc-row.h1 .doc-text')).toHaveText('Mục tiêu chính');
  await expect(page.locator('.doc-table .doc-cell').nth(1)).toHaveText('Chi phí');
  await expect(page.locator('.doc-text b')).toHaveText('bền vững');

  // accent-insensitive search finds text inside the document
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('ngan sach');
  await expect(page.locator('.search-results')).toContainText('Kế hoạch quý');
});

test('document: Enter splits, Backspace merges, undo restores; paste Markdown becomes blocks', async ({ page }) => {
  await newDoc(page);
  await page.getByLabel('Tiêu đề văn bản').press('Enter');
  await page.keyboard.type('Xin chào thế giới');
  for (let i = 0; i < 'thế giới'.length; i++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(page.locator('.doc-row.p .doc-text')).toHaveText(['Xin chào ', 'thế giới']);
  await page.keyboard.press('Backspace');
  await expect(page.locator('.doc-row.p .doc-text')).toHaveText(['Xin chào thế giới']);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.doc-row.p .doc-text')).toHaveText(['Xin chào ', 'thế giới']);

  // paste multi-line Markdown
  await page.locator('.doc-row.p .doc-text').last().click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', '## Ghi chú\n- một\n- hai\n1. ba');
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.doc-row.h2 .doc-text')).toHaveText('Ghi chú');
  await expect(page.locator('.doc-row.li')).toHaveCount(2);
  await expect(page.locator('.doc-row.ol .doc-num')).toHaveText('1.');
});

test('document: export Markdown', async ({ page }) => {
  await newDoc(page);
  const title = page.getByLabel('Tiêu đề văn bản');
  await title.fill('Biên bản');
  await title.press('Enter');
  await page.keyboard.type('## Tóm tắt');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- [x] Đã chốt lịch');
  await waitSaved(page);
  await page.getByRole('button', { name: 'Chia sẻ / xuất' }).click();
  // headless Chromium reports non-ASCII download names as "download", so read the anchor's own name
  await page.evaluate(() => {
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      (window as unknown as { lastDownload: string }).lastDownload = this.download;
      return orig.call(this);
    };
  });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /Markdown/ }).click()]);
  expect(await page.evaluate(() => (window as unknown as { lastDownload: string }).lastDownload)).toBe('Biên bản.md');
  const md = readFileSync((await dl.path())!, 'utf8');
  expect(md).toContain('# Biên bản');
  expect(md).toContain('### Tóm tắt');
  expect(md).toContain('- [x] Đã chốt lịch');
});

test('document: pasted image becomes an image block; print export renders the document only', async ({ page }) => {
  await newDoc(page);
  const title = page.getByLabel('Tiêu đề văn bản');
  await title.fill('Ảnh và in');
  await title.press('Enter');
  await page.keyboard.type('Đoạn trước ảnh');
  await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 120;
    c.height = 80;
    const g = c.getContext('2d')!;
    g.fillStyle = '#1f6feb';
    g.fillRect(0, 0, 120, 80);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], 'a.png', { type: 'image/png' }));
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.doc-figure img')).toBeVisible();
  await page.getByRole('button', { name: '50%' }).click();
  await expect(page.locator('.doc-figure img')).toHaveAttribute('style', /width: 50%/);
  await waitSaved(page);

  await page.evaluate(() => {
    (window as unknown as { printed: number }).printed = 0;
    window.print = () => void ((window as unknown as { printed: number }).printed += 1);
  });
  await page.getByRole('button', { name: 'Chia sẻ / xuất' }).click();
  await page.getByRole('menuitem', { name: /Xuất PDF/ }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  await expect(page.locator('#print-root h1')).toHaveText('Ảnh và in');
  await expect(page.locator('#print-root figure img')).toHaveCount(1);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#print-root')).toBeVisible();
  await expect(page.getByTestId('editor')).toBeHidden();
});
