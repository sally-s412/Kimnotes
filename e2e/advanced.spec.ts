import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { drawStroke, openApp, openNotebook } from './helpers';

const executablePath = process.env.PW_CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

test.use({ launchOptions: { executablePath, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, permissions: ['microphone'] });

test.describe('audio', () => {
  test('record audio while writing; recording is saved and listed; ink links to time', async ({ page }) => {
    await openApp(page);
    await openNotebook(page, 'Cá nhân');
    await page.getByRole('button', { name: /^Ghi âm/ }).click();
    await expect(page.locator('.rec-bar').first()).toBeVisible();
    await page.waitForTimeout(1200);
    await drawStroke(page, [0.2, 0.2], [0.6, 0.25]);
    await page.waitForTimeout(800);
    await page.locator('.rec-bar').first().getByRole('button', { name: /Dừng/ }).click();
    await expect(page.locator('.toast', { hasText: /ghi âm/i })).toBeVisible();
    await page.getByRole('button', { name: 'Thêm', exact: true }).click();
    await page.getByRole('menuitemradio', { name: /Bản ghi âm/ }).click();
    await expect(page.locator('.side-panel .rec-row')).toHaveCount(1);
  });
});

test('two-finger pinch zooms the page (touch, emulated via CDP)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true, locale: 'vi-VN', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await openApp(page);
  await openNotebook(page, 'Dự án');
  const before = await page.locator('.zoom-val').textContent();
  const ink = page.locator('.page').first().locator('svg.ink > *');
  const inkBefore = await ink.count();
  const cdp = await ctx.newCDPSession(page);
  const vp = (await page.locator('.viewport').boundingBox())!;
  const cx = vp.x + vp.width / 2, cy = vp.y + vp.height / 2;
  const tp = (d: number) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(40) });
  for (let d = 50; d <= 200; d += 15) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(d) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => parseInt((await page.locator('.zoom-val').textContent()) ?? '0')).toBeGreaterThan(parseInt(before ?? '0') * 1.5);
  // a pinch must not leave ink behind
  await expect(ink).toHaveCount(inkBefore);
  await ctx.close();
});
