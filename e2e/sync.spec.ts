// Multi-device sync, sharing, view links and version history against the local
// full-stack server (server/local.ts: the built app + /api/sync on an embedded Postgres).
import { expect, test, type Browser, type Page } from '@playwright/test';
import { drawStroke, inkCount, openNotebook, waitSaved } from './helpers';

const BASE = 'http://localhost:4174';
const PW = 'mat-khau-dai-123';
let n = 0;
const uniq = (who: string) => `${who}-${Date.now()}-${n++}@kim.test`;

async function device(browser: Browser) {
  const ctx = await browser.newContext({ baseURL: BASE, locale: 'vi-VN', serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto('/');
  // a deployment with accounts opens on the login screen, with nothing of a library behind it
  await expect(page.getByTestId('login')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Thư viện' })).toHaveCount(0);
  return page;
}

async function account(page: Page, email: string, mode: 'signup' | 'login') {
  const form = page.getByTestId('auth-form');
  if (mode === 'signup') await form.getByRole('button', { name: 'Chưa có tài khoản? Tạo mới' }).click();
  await form.getByLabel('Email').fill(email);
  await form.getByLabel('Mật khẩu').fill(PW);
  await form.getByRole('button', { name: mode === 'signup' ? 'Tạo tài khoản' : 'Đăng nhập' }).click();
  await expect(page.getByRole('heading', { name: 'Thư viện' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('sync-line')).toContainText('Đã đồng bộ', { timeout: 20_000 });
}

/** Run one full sync cycle now (the app also syncs on its own every 20 s and after edits). */
const sync = (page: Page) => page.evaluate(() => (window as unknown as { __kimSync: () => Promise<void> }).__kimSync());

async function renameNotebook(page: Page, from: string, to: string) {
  await page.goto('/#/library');
  await page.getByRole('button', { name: `Thêm: ${from}` }).first().click();
  await page.getByRole('menu').getByText('Đổi tên', { exact: true }).click();
  const dlg = page.getByRole('dialog', { name: 'Đổi tên' });
  await dlg.getByRole('textbox').fill(to);
  await dlg.getByRole('button', { name: 'Đồng ý' }).click();
  await expect(page.getByRole('button', { name: `Mở: ${to}` })).toBeVisible();
}

test.describe('sync', () => {
  test.skip(({ browserName }) => browserName !== 'chromium');

  test('two devices on one account: changes flow both ways, a double edit keeps both versions', async ({ browser }) => {
    const email = uniq('may');
    const a = await device(browser);
    await account(a, email, 'signup');
    await renameNotebook(a, 'Cá nhân', 'Sổ đồng bộ');
    await openNotebook(a, 'Sổ đồng bộ');
    await drawStroke(a, [0.2, 0.3], [0.5, 0.35]);
    await waitSaved(a);
    await sync(a);

    const b = await device(browser);
    await account(b, email, 'login');
    await b.goto('/#/library');
    await openNotebook(b, 'Sổ đồng bộ');
    await expect.poll(() => inkCount(b)).toBe(1);

    // B edits, A picks it up in the open editor
    await drawStroke(b, [0.2, 0.4], [0.6, 0.42]);
    await waitSaved(b);
    await sync(b);
    await sync(a);
    await expect.poll(() => inkCount(a)).toBe(2);

    // both edit the same page before syncing: nothing is lost
    await drawStroke(a, [0.25, 0.25], [0.6, 0.27]);
    await drawStroke(b, [0.3, 0.45], [0.6, 0.47]);
    await waitSaved(a);
    await waitSaved(b);
    await sync(a);
    await sync(b);
    await sync(a);
    await expect(b.locator('.page')).toHaveCount(2);
    await expect(a.locator('.page')).toHaveCount(2);
    await expect.poll(async () => (await inkCount(a, 0)) + (await inkCount(a, 1))).toBe(6);
    await expect(b.getByTestId('sync-line')).toContainText('Đã đồng bộ');

    // signing out leaves nothing on the device; signing back in brings it all back
    await b.goto('/#/settings');
    await b.getByTestId('account').getByRole('button', { name: 'Đăng xuất' }).click();
    await b.getByRole('dialog', { name: 'Đăng xuất' }).getByRole('button', { name: 'Đăng xuất' }).click();
    await expect(b.getByTestId('login')).toBeVisible();
    expect(await b.evaluate(async () => {
      const req = indexedDB.open('kimnotes');
      const d: IDBDatabase = await new Promise((r) => (req.onsuccess = () => r(req.result)));
      return new Promise<number>((r) => {
        const q = d.transaction('pages').objectStore('pages').count();
        q.onsuccess = () => r(q.result);
      });
    })).toBe(0);
    await b.reload();
    await expect(b.getByTestId('login')).toBeVisible();
    await account(b, email, 'login');
    await expect(b.getByRole('button', { name: 'Mở: Sổ đồng bộ' })).toBeVisible();
  });

  test('sharing: invite an editor, view-only role, a view link, and version history', async ({ browser }) => {
    const ownerEmail = uniq('chu');
    const friendEmail = uniq('ban');
    const owner = await device(browser);
    await account(owner, ownerEmail, 'signup');
    const friend = await device(browser);
    await account(friend, friendEmail, 'signup');

    await renameNotebook(owner, 'Cá nhân', 'Sổ chia sẻ');
    await openNotebook(owner, 'Sổ chia sẻ');
    await drawStroke(owner, [0.2, 0.3], [0.5, 0.35]);
    await waitSaved(owner);
    await owner.getByRole('button', { name: 'Thêm', exact: true }).click();
    await owner.getByRole('menu').getByText('Chia sẻ', { exact: true }).click();
    const dlg = owner.getByRole('dialog', { name: /Chia sẻ “Sổ chia sẻ”/ });
    await dlg.getByLabel('Mời theo email').fill(friendEmail);
    await dlg.getByRole('button', { name: 'Mời', exact: true }).click();
    await expect(dlg.getByTestId('share-members')).toContainText(friendEmail);

    // the friend gets it and edits
    await sync(friend);
    await friend.goto('/#/library');
    await openNotebook(friend, 'Sổ chia sẻ');
    await expect.poll(() => inkCount(friend)).toBe(1);
    await drawStroke(friend, [0.2, 0.42], [0.6, 0.44]);
    await waitSaved(friend);
    await sync(friend);
    await sync(owner);
    await expect.poll(() => inkCount(owner)).toBe(2);

    // view link for anyone, then revoked
    await dlg.getByRole('button', { name: 'Tạo link' }).click();
    const link = await dlg.getByTestId('share-link').inputValue();
    expect(link).toContain('#/view/');
    const anon = await (await browser.newContext({ locale: 'vi-VN', serviceWorkers: 'block' })).newPage();
    await anon.goto(link);
    await expect(anon.getByRole('heading', { name: 'Sổ chia sẻ' })).toBeVisible();
    await expect(anon.getByTestId('viewer-page')).toHaveCount(1);
    await expect(anon.locator('.viewer-canvas')).toHaveCount(1);
    await dlg.getByRole('button', { name: 'Thu hồi link' }).click();
    await expect(dlg.getByRole('button', { name: 'Thu hồi link' })).toHaveCount(0);
    await anon.reload();
    await expect(anon.getByText('Link không tồn tại hoặc đã bị thu hồi.')).toBeVisible();

    // switch the friend to view only: their editor becomes read-only
    await dlg.getByLabel(friendEmail).selectOption('viewer');
    await expect(dlg.getByLabel(friendEmail)).toHaveValue('viewer');
    await dlg.getByRole('button', { name: 'Đóng' }).click();
    await sync(friend);
    await expect(friend.getByTestId('editor')).toHaveClass(/\bread\b/);

    // version history: the owner's earlier state is there and can be restored (undoable)
    await owner.getByRole('button', { name: 'Thêm', exact: true }).click();
    await owner.getByRole('menu').getByText('Lịch sử phiên bản').click();
    const versions = owner.getByTestId('versions');
    await expect(versions.locator('li')).not.toHaveCount(0);
    await versions.locator('.version-item').last().click();
    await expect(versions.locator('.version-canvas')).toBeVisible();
    await versions.getByRole('button', { name: 'Khôi phục bản này' }).click();
    // the oldest snapshot predates the friend's stroke
    await expect.poll(() => inkCount(owner)).toBeLessThan(2);
    await owner.keyboard.press('Control+z');
    await expect.poll(() => inkCount(owner)).toBe(2);
  });
});
