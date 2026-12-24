import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openApp } from './helpers';

const SRS = readFileSync(fileURLToPath(new URL('./fixtures/SRS.md', import.meta.url)));
/** CRLF, BOM, trailing spaces, no final newline: export must give these bytes back. */
const TRICKY = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('---\r\ntags: [a]\r\n---\r\n# Ghi chú  \r\n\r\n- [ ] việc một  \r\n- [x] việc hai', 'utf8')]);

async function countStore(page: Page, store: string) {
  return page.evaluate(
    (s) =>
      new Promise<number>((resolve, reject) => {
        const req = indexedDB.open('kimnotes');
        req.onsuccess = () => {
          const c = req.result.transaction(s).objectStore(s).count();
          c.onsuccess = () => resolve(c.result);
          c.onerror = () => reject(c.error);
        };
        req.onerror = () => reject(req.error);
      }),
    store,
  );
}
const snapshot = async (page: Page) => ({
  notebooks: await countStore(page, 'notebooks'),
  pages: await countStore(page, 'pages'),
  ls: await page.evaluate(() => Object.keys(localStorage).filter((k) => !/mdMode|mdSplit|mdScrollSync|toast|lastRoute|route/.test(k)).sort()),
});

async function openMd(page: Page, name: string, buffer: Buffer, mimeType = '') {
  await page.getByTestId('nav-notes').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('md-open').click();
  await (await chooser).setFiles({ name, mimeType, buffer });
  await expect(page.getByTestId('md-file')).toBeVisible();
}

test('M1 · an outside file opens straight to preview and leaves nothing behind', async ({ page }) => {
  const requests: string[] = [];
  await openApp(page);
  page.on('request', (r) => (r.method() !== 'GET' || /example\.com/.test(r.url())) && requests.push(r.url()));
  await page.getByTestId('nav-notes').click();
  const before = await snapshot(page);
  // empty MIME type and upper-case extension are fine
  await openMd(page, 'SRS.MD', SRS, '');
  const file = page.getByTestId('md-file');
  await expect(file).toContainText('SRS.MD');
  await expect(file).toContainText('File trên thiết bị · chưa lưu vào KimNotes');
  await expect(page.getByTestId('md-editor')).toHaveAttribute('data-mode', 'preview');
  await expect(page.getByTestId('md-preview').locator('table')).toBeVisible();
  await expect(page.getByTestId('md-save')).toHaveText(/Lưu vào KimNotes/);
  // nothing goes out: no AI call, no sync, no external image
  expect(requests.filter((u) => /\/api\/(kim|sync)|example\.com/.test(u))).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(file).toHaveCount(0);
  expect(await snapshot(page)).toEqual(before);

  // edited in memory → closing asks; "Bỏ thay đổi" leaves nothing either
  await openMd(page, 'SRS.md', SRS);
  await page.getByTestId('md-mode-source').click();
  await page.getByTestId('md-source').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('\nDòng thêm');
  await expect(file).toContainText('Đã sửa · chỉ trong ứng dụng');
  await file.getByRole('button', { name: 'Đóng' }).first().click();
  const ask = page.getByRole('dialog', { name: 'Đóng file đã sửa?' });
  await expect(ask).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Lưu bản sao vào KimNotes' })).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Xuất .md' })).toBeVisible();
  await ask.getByRole('button', { name: 'Tiếp tục sửa' }).click();
  await expect(file).toBeVisible();
  await file.getByRole('button', { name: 'Đóng' }).first().click();
  await page.getByRole('dialog', { name: 'Đóng file đã sửa?' }).getByRole('button', { name: 'Bỏ thay đổi' }).click();
  await expect(file).toHaveCount(0);
  expect(await snapshot(page)).toEqual(before);
});

test('M1 · save to KimNotes, edit, reload, export: bytes kept, names never overwritten', async ({ page }) => {
  await openApp(page);
  await openMd(page, 'Ghi chu.md', TRICKY);
  // unedited export = the same bytes
  let dl = page.waitForEvent('download');
  await page.getByTestId('md-file').getByRole('button', { name: 'Thêm', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Xuất .md' }).click();
  let d = await dl;
  expect(d.suggestedFilename()).toBe('Ghi chu.md');
  expect(Buffer.compare(readFileSync((await d.path())!), TRICKY)).toBe(0);

  // save: default name = file name without extension
  await page.getByTestId('md-save').click();
  const dlg = page.getByRole('dialog', { name: 'Tên ghi chú Markdown' });
  await expect(dlg.getByRole('textbox')).toHaveValue('Ghi chu');
  await dlg.getByRole('button', { name: 'Đồng ý' }).click();
  await expect(page.getByTestId('md-file')).toHaveCount(0);
  await expect(page.getByTestId('note-detail')).toBeVisible();
  const row = page.getByTestId('note-row').filter({ hasText: 'Ghi chu' });
  await expect(row.locator('.md-badge')).toBeVisible();
  // the note name is not written into the content as a heading
  await page.getByTestId('md-mode-source').click();
  await expect(page.getByTestId('md-source')).toHaveValue(/^---\ntags/);

  // saved note, unedited: still byte-identical
  dl = page.waitForEvent('download');
  await page.getByTestId('note-menu').click();
  await page.getByRole('menuitem', { name: 'Xuất .md' }).click();
  d = await dl;
  expect(Buffer.compare(readFileSync((await d.path())!), TRICKY)).toBe(0);

  // edit → autosave by id → reload
  await page.getByTestId('md-source').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('\n- [ ] việc ba');
  await expect(page.getByTestId('note-sync')).toHaveAttribute('data-state', /local|synced|pending/, { timeout: 5000 });
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.getByTestId('md-editor')).toBeVisible();
  await page.getByTestId('md-mode-source').click();
  await expect(page.getByTestId('md-source')).toHaveValue(/việc ba$/);
  // the edit kept the file's CRLF line endings and BOM
  dl = page.waitForEvent('download');
  await page.getByTestId('note-menu').click();
  await page.getByRole('menuitem', { name: 'Xuất .md' }).click();
  d = await dl;
  expect(Buffer.compare(readFileSync((await d.path())!), Buffer.concat([TRICKY, Buffer.from('\r\n- [ ] việc ba')]))).toBe(0);

  // the same file again: the name is taken → a suffix is suggested, and typing the taken name asks again
  await openMd(page, 'Ghi chu.md', TRICKY);
  await page.getByTestId('md-save').click();
  const first = page.getByRole('dialog', { name: 'Tên ghi chú Markdown' });
  await expect(first.getByRole('textbox')).toHaveValue('Ghi chu (2)');
  await first.getByRole('textbox').fill('Ghi chu');
  await first.getByRole('button', { name: 'Đồng ý' }).click();
  const again = page.getByRole('dialog', { name: /Đã có ghi chú “Ghi chu”/ });
  await expect(again.getByRole('textbox')).toHaveValue('Ghi chu (2)');
  await again.getByRole('button', { name: 'Đồng ý' }).click();
  await expect(page.getByTestId('note-row').filter({ hasText: 'Ghi chu (2)' })).toHaveCount(1);
  await expect(page.getByTestId('note-row').filter({ has: page.locator('.tt', { hasText: /^Ghi chu$/ }) })).toHaveCount(1);
});

test('M2 · SRS renders safely: front matter, wide table, long code, missing image, HTML as text, no overflow', async ({ page }) => {
  const images: string[] = [];
  page.on('request', (r) => r.resourceType() === 'image' && !r.url().startsWith('http://localhost') && !r.url().startsWith('data:') && images.push(r.url()));
  let alerted = false;
  page.on('dialog', (d) => ((alerted = true), d.dismiss()));
  await openApp(page);
  await openMd(page, 'SRS.md', SRS);
  const prev = page.getByTestId('md-preview');
  await expect(prev.locator('.md-fm')).toContainText('version: 1.3');
  await expect(prev.locator('h1')).toHaveText('Đặc tả yêu cầu phần mềm (SRS)');
  await expect(prev.locator('input[type=checkbox]')).toHaveCount(3);
  await expect(prev.locator('input[type=checkbox]:checked')).toHaveCount(1);
  // wide table and long code scroll inside their own block; the page does not
  const overflow = await page.evaluate(() => {
    const el = document.querySelector('[data-testid=md-preview]')!.closest('.md-prev') as HTMLElement;
    return { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, pane: el.scrollWidth - el.clientWidth };
  });
  expect(overflow.page).toBeLessThanOrEqual(0);
  expect(overflow.pane).toBeLessThanOrEqual(1);
  await expect(prev.locator('.md-code').first()).toContainText('createMeeting');
  await expect(prev.getByRole('button', { name: /Sao chép/ }).first()).toBeVisible();
  await expect(prev.locator('.md-code').filter({ hasText: 'graph TD' })).toContainText('Mermaid');
  // images: relative → placeholder, https → only on request
  await expect(prev.locator('.md-img-ph').filter({ hasText: 'Sơ đồ kiến trúc' })).toContainText('Ảnh không có trong file');
  await expect(prev.locator('.md-img-ph').filter({ hasText: 'Ảnh minh họa' })).toContainText('Ảnh trên mạng, chưa tải');
  expect(images).toEqual([]);
  // embedded HTML is shown as text, nothing runs
  await expect(prev.locator('script, [onclick], iframe')).toHaveCount(0);
  await expect(prev).toContainText('<div onclick="alert(1)">');
  // unsafe link is not clickable; anchor link stays inside
  await expect(prev.locator('a[href^="javascript"]')).toHaveCount(0);
  await prev.getByRole('link', { name: 'mục Yêu cầu chức năng' }).click();
  await page.waitForTimeout(300);
  expect(alerted).toBe(false);
  expect(page.url()).not.toContain('javascript');
});

test('M3 · modes: source / split / preview keep the reading position; split resizes with a 360px minimum', async ({ page }) => {
  await openApp(page);
  await openMd(page, 'SRS.md', SRS);
  const ed = page.getByTestId('md-editor');
  await page.getByTestId('md-mode-split').click();
  await expect(ed).toHaveAttribute('data-mode', 'split');
  const panes = ed.locator('.md-pane:not([hidden])');
  await expect(panes).toHaveCount(2);
  const [a, b] = [(await panes.nth(0).boundingBox())!, (await panes.nth(1).boundingBox())!];
  expect(Math.abs(a.width - b.width)).toBeLessThan(24); // starts 50/50
  // drag the divider far left: the pane stops at 360px
  const div = (await ed.locator('.md-divider').boundingBox())!;
  await page.mouse.move(div.x + div.width / 2, div.y + 200);
  await page.mouse.down();
  await page.mouse.move(40, div.y + 200, { steps: 6 });
  await page.mouse.up();
  expect((await panes.nth(0).boundingBox())!.width).toBeGreaterThanOrEqual(358);
  // live preview: typing in the source shows up in the preview
  await page.getByTestId('md-source').click();
  await page.keyboard.press('Control+Home');
  await page.keyboard.type('Thêm dòng đầu\n\n');
  await expect(page.getByTestId('md-preview')).toContainText('Thêm dòng đầu');
  // keyboard shortcuts switch modes
  await page.keyboard.press('Control+Alt+Digit3');
  await expect(ed).toHaveAttribute('data-mode', 'preview');
  await page.keyboard.press('Control+Alt+Digit1');
  await expect(ed).toHaveAttribute('data-mode', 'source');
  await expect(page.getByTestId('md-source')).toBeFocused();
  // reading position carries across: scroll the preview, switch, and back
  await page.keyboard.press('Control+Alt+Digit3');
  await page.locator('.md-prev').evaluate((el) => (el.scrollTop = el.scrollHeight / 2));
  await page.waitForTimeout(200);
  const mid = await page.locator('.md-prev').evaluate((el) => el.scrollTop);
  await page.keyboard.press('Control+Alt+Digit1');
  await page.keyboard.press('Control+Alt+Digit3');
  await page.waitForTimeout(200);
  expect(Math.abs((await page.locator('.md-prev').evaluate((el) => el.scrollTop)) - mid)).toBeLessThan(260);
});

test('R1 · bad files give a reason and nothing is lost; empty file says so', async ({ page }) => {
  await openApp(page);
  await openMd(page, 'Trong.md', Buffer.alloc(0));
  await expect(page.getByTestId('md-file')).toContainText('Tệp trống');
  await page.keyboard.press('Escape');
  await page.getByTestId('nav-notes').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('md-open').click();
  await (await chooser).setFiles({ name: 'anh.md', mimeType: '', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]) });
  await expect(page.getByText(/không phải file văn bản/)).toBeVisible();
  await expect(page.getByTestId('md-file')).toHaveCount(0);
  const c2 = page.waitForEvent('filechooser');
  await page.getByTestId('md-open').click();
  await (await c2).setFiles({ name: 'latin1.md', mimeType: 'text/markdown', buffer: Buffer.from([0x23, 0x20, 0xe9, 0x74, 0xe9]) });
  await expect(page.getByText(/không phải UTF-8/)).toBeVisible();
});
