import { expect, test } from '@playwright/test';
import { openApp, openNotebook, waitSaved } from './helpers';

test('quick note: type with the keyboard, first line is the title, lists and to-dos kept', async ({ page }) => {
  await openApp(page);
  await page.keyboard.press('Alt+KeyN');
  const box = page.getByTestId('compose');
  await expect(box).toBeVisible();
  await expect(box.locator('[contenteditable=true]').first()).toBeFocused();
  for (const [i, line] of ['Họp với đội thiết kế', 'Nội dung chính', '- Màu chủ đạo', '[] Gửi bản vẽ cho Lan'].entries()) {
    if (i) await page.keyboard.press('Enter');
    await page.keyboard.type(line);
  }
  // the draft is kept on the device while typing (per account, never under the old shared key)
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('kimnotes.draft.v2.')).length)).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem('kimnotes.quickDraft'))).toBeNull();
  await page.keyboard.press('Control+Enter');
  await expect(page.getByTestId('compose')).toHaveCount(0);
  await expect(page.getByText('Đã lưu “Họp với đội thiết kế”')).toBeVisible();
  // it is a document in the library; the draft is cleared
  await page.getByRole('button', { name: 'Mở: Họp với đội thiết kế' }).click();
  const paper = page.getByTestId('doc-paper');
  await expect(paper).toContainText('Họp với đội thiết kế');
  await expect(paper).toContainText('Nội dung chính');
  await expect(paper).toContainText('Màu chủ đạo');
  await expect(paper.locator('input[type=checkbox], [role=checkbox]').first()).toBeVisible();
  await expect(paper).not.toContainText('[]');
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('kimnotes.draft')))).toEqual([]);
});

test('quick note: an interrupted note comes back after a reload', async ({ page }) => {
  await openApp(page);
  await page.keyboard.press('Alt+KeyN');
  await expect(page.getByTestId('compose').locator('[contenteditable=true]').first()).toBeFocused();
  await page.keyboard.type('Ý tưởng dang dở');
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Thư viện' })).toBeVisible();
  await page.keyboard.press('Alt+KeyN');
  await expect(page.getByTestId('compose')).toContainText('Ý tưởng dang dở');
});

test('notebook: Enter starts typing below the last thing on the page', async ({ page }) => {
  await openApp(page);
  await openNotebook(page, 'Cá nhân');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Gõ ngay không cần chọn chỗ');
  await page.keyboard.press('Escape');
  await waitSaved(page);
  await expect(page.locator('.page').first()).toContainText('Gõ ngay không cần chọn chỗ');
  // again: the second box goes below the first one
  await page.keyboard.press('Enter');
  await page.keyboard.type('Dòng thứ hai');
  await page.keyboard.press('Escape');
  const a = await page.getByText('Gõ ngay không cần chọn chỗ').boundingBox();
  const b = await page.getByText('Dòng thứ hai').boundingBox();
  expect(b!.y).toBeGreaterThan(a!.y + a!.height - 2);
});
