import { expect, type Page } from '@playwright/test';

export async function openApp(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Thư viện' })).toBeVisible();
}

export async function openNotebook(page: Page, name: string) {
  await page.getByRole('button', { name: `Mở: ${name}` }).click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.locator('.page').first()).toBeVisible();
}

export async function waitSaved(page: Page) {
  await expect(page.locator('.status-pill')).toContainText('Đã lưu', { timeout: 10_000 });
  // debounce (450 ms) + write
  await page.waitForTimeout(900);
  await expect(page.locator('.status-pill')).toContainText('Đã lưu');
}

/** Draw a stroke on the first visible page, in page-relative fractions. */
export async function drawStroke(page: Page, from: [number, number], to: [number, number], pageIndex = 0) {
  const box = (await page.locator('.page').nth(pageIndex).boundingBox())!;
  const x0 = box.x + box.width * from[0], y0 = box.y + box.height * from[1];
  const x1 = box.x + box.width * to[0], y1 = box.y + box.height * to[1];
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x0 + ((x1 - x0) * i) / 12, y0 + ((y1 - y0) * i) / 12 + Math.sin(i) * 3);
  await page.mouse.up();
}

export async function inkCount(page: Page, pageIndex = 0) {
  return page.locator('.page').nth(pageIndex).locator('svg.ink > *:not(.sel-outline)').count();
}
