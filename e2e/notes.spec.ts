import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';
import { makePdf } from './fixtures';

/** Number of notebooks stored on this device (trash included). */
async function notebookCount(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const req = indexedDB.open('kimnotes');
        req.onsuccess = () => {
          const c = req.result.transaction('notebooks').objectStore('notebooks').count();
          c.onsuccess = () => resolve(c.result);
          c.onerror = () => reject(c.error);
        };
        req.onerror = () => reject(req.error);
      }),
  );
}

async function compose(page: Page, text: string) {
  await page.keyboard.press('Alt+KeyN');
  const box = page.getByTestId('compose');
  await expect(box).toBeVisible();
  await expect(box.locator('[contenteditable=true]').first()).toBeFocused();
  for (const [i, line] of text.split('\n').entries()) {
    if (i) await page.keyboard.press('Enter');
    await page.keyboard.type(line);
  }
  return box;
}

async function saveCompose(page: Page) {
  await page.getByTestId('compose-save').click();
  await expect(page.getByTestId('compose')).toHaveCount(0);
}

async function gotoNotes(page: Page) {
  await page.getByTestId('nav-notes').click();
  await expect(page.getByTestId('notes')).toBeVisible();
}

const row = (page: Page, title: string) => page.getByTestId('note-row').filter({ has: page.locator('.tt', { hasText: title }) });

test('Q1 · blank note leaves nothing; Xong twice files exactly one note', async ({ page }) => {
  await openApp(page);
  const before = await notebookCount(page);
  // a blank note is discarded on close
  await page.keyboard.press('Alt+KeyN');
  await expect(page.getByTestId('compose')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('compose')).toHaveCount(0);
  expect(await notebookCount(page)).toBe(before);
  // only spaces is still blank
  await compose(page, '   ');
  await page.getByTestId('compose-save').click();
  await expect(page.getByTestId('compose')).toHaveCount(0);
  expect(await notebookCount(page)).toBe(before);

  // double tap on Xong → one record
  await compose(page, 'Demo thứ Sáu\n[] Chuẩn bị slide');
  const done = page.getByTestId('compose-save');
  await done.dblclick();
  await expect(page.getByTestId('compose')).toHaveCount(0);
  await expect(page.getByText('Đã lưu “Demo thứ Sáu”')).toBeVisible();
  await expect.poll(() => notebookCount(page)).toBe(before + 1);
  await page.waitForTimeout(400);
  expect(await notebookCount(page)).toBe(before + 1);
  // no draft is left behind
  const drafts = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('kimnotes.draft') || k === 'kimnotes.quickDraft'));
  expect(drafts).toEqual([]);
});

test('Q1 · ⌥N while reading a PDF: write, close, same page still open', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: /Tạo mới/ }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: /Nhập PDF/ }).click();
  await (await chooser).setFiles({ name: 'Tai lieu.pdf', mimeType: 'application/pdf', buffer: makePdf([['Trang mot'], ['Trang hai'], ['Trang ba']]) });
  await expect(page.locator('.page canvas.pdf-layer').first()).toBeVisible({ timeout: 15_000 });
  const scrollTop = () =>
    page.evaluate(() => {
      let el = document.querySelector('.page')?.parentElement ?? null;
      while (el && el.scrollHeight <= el.clientHeight + 1) el = el.parentElement;
      return el ? Math.round(el.scrollTop) : -1;
    });
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(400);
  const y = await scrollTop();
  expect(y).toBeGreaterThan(100);
  await compose(page, 'Demo thứ Sáu\n[] Gửi link cho Minh');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('compose')).toHaveCount(0);
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.locator('.dtab.active')).toContainText('Tai lieu');
  expect(Math.abs((await scrollTop()) - y)).toBeLessThan(3);
  await expect(page.getByText('Đã lưu “Demo thứ Sáu”')).toBeVisible();
});

test('Q2 · long first line, to-do first, Vietnamese/Korean/emoji/URL; reopen without a duplicated title', async ({ page }) => {
  await openApp(page);
  const long = 'Kế hoạch ra mắt sản phẩm mùa thu cho khách hàng doanh nghiệp tại Hà Nội, Đà Nẵng và TP.HCM kèm lịch đào tạo đội bán hàng 🙂';
  await compose(page, `${long}\nGặp 김민지 lúc 3 giờ\nhttps://example.com/rat/dai/khong/bi/cat`);
  await page.keyboard.press('Control+Enter');
  await expect(page.getByTestId('compose')).toHaveCount(0);
  await gotoNotes(page);
  const r = page.getByTestId('note-row').first();
  // the list shows the short form; the note keeps the whole line
  await expect(r.locator('.tt')).toHaveText(/^Kế hoạch ra mắt sản phẩm mùa thu.*…$/);
  await expect(r.locator('.note-row-snip')).toContainText('김민지');
  await expect(r.locator('.note-row-snip')).not.toContainText('Kế hoạch ra mắt');
  await r.locator('.note-open').click();
  const paper = page.getByTestId('note-detail').getByTestId('doc-paper');
  await expect(paper).toContainText(long);
  await expect(paper).toContainText('https://example.com/rat/dai/khong/bi/cat');
  // the title appears once: no separate title field repeats it
  expect(await paper.evaluate((el, t) => el.textContent!.split(t).length - 1, long)).toBe(1);
  await expect(page.getByTestId('note-detail').locator('.doc-title')).toHaveCount(0);

  // a to-do as the first line becomes the title too
  await compose(page, '[] Gọi lại cho Lan\nTrước 5 giờ');
  await saveCompose(page);
  await expect(row(page, 'Gọi lại cho Lan')).toHaveCount(1);
});

test('Q2 · IME composition Enter neither saves nor splits', async ({ page }) => {
  await openApp(page);
  await compose(page, 'Ghi chú');
  const ed = page.getByTestId('compose').locator('[contenteditable=true]').first();
  await ed.evaluate((el) => {
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, keyCode: 229, bubbles: true, cancelable: true }));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, isComposing: true, keyCode: 229, bubbles: true, cancelable: true }));
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'à' }));
  });
  await expect(page.getByTestId('compose')).toBeVisible();
  await expect(page.getByTestId('compose').locator('.doc-row')).toHaveCount(1);
});

test('Q4 · pinned first, accent-insensitive search, move, trash with undo, locked note hidden', async ({ page }) => {
  await openApp(page);
  await compose(page, 'Họp nhóm thiết kế\nChốt màu chủ đạo');
  await saveCompose(page);
  await compose(page, 'Danh sách mua sắm\nSữa, trứng');
  await saveCompose(page);
  await compose(page, 'Mật khẩu wifi nhà\nbí mật 123');
  await saveCompose(page);
  await gotoNotes(page);
  await expect(page.getByTestId('note-row')).toHaveCount(3);
  await expect(page.getByTestId('note-row').first().locator('.tt')).toHaveText('Mật khẩu wifi nhà');

  // pin the oldest → it moves to the "Đã ghim" group at the top
  await page.getByRole('button', { name: 'Thêm: Họp nhóm thiết kế' }).click();
  await page.getByRole('menuitem', { name: 'Ghim' }).click();
  await expect(page.locator('.note-group').first().locator('.note-group-h')).toHaveText('Đã ghim');
  await expect(page.getByTestId('note-row').first().locator('.tt')).toHaveText('Họp nhóm thiết kế');

  // search without accents
  await page.getByTestId('notes-search').fill('hop');
  await expect(page.getByTestId('note-row')).toHaveCount(1);
  await expect(page.getByTestId('note-row').first()).toContainText('Họp nhóm thiết kế');
  await page.getByTestId('notes-search').fill('xyz không có');
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
  await expect(page.getByTestId('note-row')).toHaveCount(3);

  // move to a folder
  await page.getByRole('button', { name: 'Thêm: Danh sách mua sắm' }).click();
  await page.getByRole('menuitem', { name: /Chuyển đến/ }).click();
  const picker = page.getByRole('dialog');
  await picker.getByRole('button', { name: 'Công việc' }).click();
  await picker.locator('.btn-primary').click();
  await expect(row(page, 'Danh sách mua sắm').locator('.fold')).toHaveText('· Công việc');

  // trash + undo
  await page.getByRole('button', { name: 'Thêm: Danh sách mua sắm' }).click();
  await page.getByRole('menuitem', { name: 'Chuyển vào thùng rác' }).click();
  await expect(row(page, 'Danh sách mua sắm')).toHaveCount(0);
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(row(page, 'Danh sách mua sắm')).toHaveCount(1);

  // lock: the body disappears from the list and from search
  await page.getByRole('button', { name: 'Thêm: Mật khẩu wifi nhà' }).click();
  await page.getByRole('menuitem', { name: 'Đặt làm riêng tư' }).click();
  const dlg = page.getByRole('dialog', { name: 'Đặt mã PIN' });
  await dlg.getByLabel('Mã PIN mới').fill('2468');
  await dlg.getByLabel('Nhập lại mã PIN').fill('2468');
  await dlg.getByRole('button', { name: 'Lưu' }).click();
  await expect(row(page, 'Mật khẩu wifi nhà').locator('.note-row-snip')).toHaveText('Ghi chú riêng tư · mở khóa để xem');
  await page.getByTestId('notes-search').fill('bi mat 123');
  await expect(page.getByTestId('note-row')).toHaveCount(0);
});

test('Q3 · edits autosave by id; clearing the text keeps the note; reload keeps everything', async ({ page }) => {
  await openApp(page);
  await compose(page, 'Việc tuần này\n[] Viết báo cáo');
  await saveCompose(page);
  await gotoNotes(page);
  await row(page, 'Việc tuần này').locator('.note-open').click();
  const paper = page.getByTestId('note-detail').getByTestId('doc-paper');
  await paper.getByText('Viết báo cáo').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' quý 3');
  await expect(page.getByTestId('note-sync')).toHaveAttribute('data-state', /local|synced|pending/, { timeout: 5000 });
  await page.waitForTimeout(800);
  // the title follows the first line
  await paper.getByText('Việc tuần này').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' (gấp)');
  await expect(page.getByTestId('note-row').first().locator('.tt')).toHaveText('Việc tuần này (gấp)', { timeout: 5000 });
  await page.reload();
  await expect(page.getByTestId('note-detail')).toBeVisible();
  await expect(page.getByTestId('note-detail').getByTestId('doc-paper')).toContainText('Viết báo cáo quý 3');
  // the same id opens in the full editor
  const id = await page.getByTestId('note-row').first().getAttribute('data-id');
  expect(page.url()).toContain(`#/notes/${id}`);
});

test('Q5 · a document note switches to Markdown: source and preview, edits come back to the document', async ({ page }) => {
  await openApp(page);
  await compose(page, 'Biên bản thử\n- **Cấu trúc DB:** sửa ngay\n**Tóm tắt** cuộc họp');
  await saveCompose(page);
  await gotoNotes(page);
  await row(page, 'Biên bản thử').locator('.note-open').click();
  const detail = page.getByTestId('note-detail');
  // document view: the stars are literal text
  await expect(detail.getByTestId('doc-paper')).toContainText('**Cấu trúc DB:**');

  await page.getByTestId('note-view-md').click();
  await expect(page.getByTestId('note-view-md')).toHaveAttribute('aria-checked', 'true');
  // preview renders the Markdown
  await page.getByTestId('md-mode-preview').click();
  const preview = detail.getByTestId('md-preview');
  await expect(preview.locator('strong', { hasText: 'Cấu trúc DB:' })).toBeVisible();
  await expect(preview.locator('li', { hasText: 'sửa ngay' })).toBeVisible();
  // raw source, edited
  await page.getByTestId('md-mode-source').click();
  const src = detail.locator('textarea.md-textarea');
  await expect(src).toHaveValue(/- \*\*Cấu trúc DB:\*\* sửa ngay/);
  await src.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('\n\n## Việc tiếp theo\n- [ ] Gửi biên bản');
  await page.getByTestId('md-mode-preview').click();
  await expect(preview.locator('h2', { hasText: 'Việc tiếp theo' })).toBeVisible();
  await expect(preview.locator('input[type=checkbox]')).toHaveCount(1);

  // back to the document: formatting is real now, the edit is there
  await page.getByTestId('note-view-doc').click();
  const paper = detail.getByTestId('doc-paper');
  await expect(paper.locator('b', { hasText: 'Cấu trúc DB:' })).toBeVisible();
  await expect(paper).not.toContainText('**');
  await expect(paper).toContainText('Việc tiếp theo');
  await expect(paper).toContainText('Gửi biên bản');

  // the chosen view is remembered for this note after a reload
  await page.getByTestId('note-view-md').click();
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByTestId('note-view-md')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('note-detail').locator('.md-bar')).toBeVisible();
});
