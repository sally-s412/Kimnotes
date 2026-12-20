import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

const ink = (page: Page) => page.locator('.page').first().locator('svg.ink > *:not(.sel-outline)');

async function drag(page: Page, a: [number, number], b: [number, number]) {
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  await page.mouse.move(b[0], b[1], { steps: 10 });
  await page.mouse.up();
}

test('whiteboard: arrows attach to shapes and follow them; the board grows to the left without losing undo', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Tạo mới' }).first().click();
  await page.getByRole('menuitem', { name: /Bảng trắng/ }).click();
  await expect(page.locator('.page')).toHaveCount(1);
  const vp = (await page.getByTestId('viewport').boundingBox())!;
  const cx = vp.x + vp.width / 2, cy = vp.y + vp.height / 2;

  // two boxes
  await page.getByRole('button', { name: /^Hình học/ }).click();
  await drag(page, [cx - 300, cy - 60], [cx - 180, cy + 20]);
  await drag(page, [cx + 120, cy - 60], [cx + 240, cy + 20]);
  await expect(ink(page)).toHaveCount(2);

  // an arrow drawn from inside A to inside B snaps to their edges
  await page.getByRole('button', { name: /^Hình học/ }).click();
  await page.getByRole('button', { name: 'Mũi tên' }).click();
  await page.keyboard.press('Escape');
  await drag(page, [cx - 240, cy - 20], [cx + 180, cy - 20]);
  await expect(ink(page)).toHaveCount(3);
  const arrow = ink(page).nth(2);
  let ab = (await arrow.boundingBox())!;
  expect(ab.x).toBeGreaterThan(cx - 185); // starts at A's right edge, not where the drag began
  expect(ab.x + ab.width).toBeLessThan(cx + 125); // ends at B's left edge

  // move B down: the arrow follows
  await page.keyboard.press('l');
  await page.mouse.click(cx + 180, cy - 58);
  await expect(page.locator('.sel-count')).toHaveText('1');
  await drag(page, [cx + 180, cy - 20], [cx + 180, cy + 180]);
  await expect.poll(async () => (await arrow.boundingBox())!.height).toBeGreaterThan(100);

  // pan against the left edge: the board grows left, the view stays put
  const pageBefore = (await page.locator('.page').boundingBox())!;
  const aBefore = (await ink(page).first().boundingBox())!;
  await page.getByTestId('viewport').evaluate((el) => (el.scrollLeft = 0));
  const aAtEdge = (await ink(page).first().boundingBox())!;
  await page.getByRole('button', { name: /^Cuộn \/ di chuyển/ }).click();
  await drag(page, [cx, cy + 250], [cx + 40, cy + 250]);
  await expect.poll(async () => (await page.locator('.page').boundingBox())!.width).toBeGreaterThan(pageBefore.width + 100);
  const aAfter = (await ink(page).first().boundingBox())!;
  expect(Math.abs(aAfter.x - (aAtEdge.x + 40))).toBeLessThan(12); // only the 40px pan moved it
  expect(aBefore.width).toBeCloseTo(aAfter.width, 0);

  // undo still undoes the move of B (in the shifted frame): the arrow is level again
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await arrow.boundingBox())!.height).toBeLessThan(40);
  ab = (await arrow.boundingBox())!;
  const a = (await ink(page).first().boundingBox())!;
  expect(ab.x - (a.x + a.width)).toBeLessThan(12);
});
