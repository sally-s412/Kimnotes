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
  await page.keyboard.type('Mua sữa\n[] trứng');
  await page.getByTestId('compose-save').click();
  await expect(page.getByRole('button', { name: 'Mở: Mua sữa' })).toBeVisible();
});
