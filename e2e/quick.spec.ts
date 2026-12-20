import { expect, test } from '@playwright/test';
import { openApp, openNotebook, waitSaved } from './helpers';

test('quick note: type with the keyboard, first line is the title, lists and to-dos kept', async ({ page }) => {
  await openApp(page);
  await page.keyboard.press('Alt+KeyN');
  const box = page.getByTestId('compose');
  await expect(box).toBeVisible();
  await expect(box.locator('textarea')).toBeFocused();
  await page.keyboard.type('Họp với đội thiết kế\nNội dung chính\n- Màu chủ đạo\n[] Gửi bản vẽ cho Lan');
  // closing keeps the draft
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await page.getByTestId('compose-fab').click();
  await expect(page.getByTestId('compose').locator('textarea')).toHaveValue(/Gửi bản vẽ cho Lan/);
  await page.keyboard.press('Control+Enter');
  await expect(page.getByTestId('compose')).toHaveCount(0);
  await expect(page.getByText('Đã lưu “Họp với đội thiết kế”')).toBeVisible();
  // it is a document in the library; the draft is cleared
  await page.getByRole('button', { name: 'Mở: Họp với đội thiết kế' }).click();
  const paper = page.getByTestId('doc-paper');
  await expect(paper).toContainText('Nội dung chính');
  await expect(paper).toContainText('Màu chủ đạo');
  await expect(paper.locator('input[type=checkbox], [role=checkbox]').first()).toBeVisible();
  await expect(paper).not.toContainText('[]');
  expect(await page.evaluate(() => localStorage.getItem('kimnotes.quickDraft'))).toBeNull();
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
