import { expect, test, type Page } from '@playwright/test';
import { drawStroke, inkCount, openApp, openNotebook } from './helpers';

/** Stand-in for the Vercel function: the real one needs ANTHROPIC_API_KEY. */
async function mockKim(page: Page, sent: Record<string, unknown>[]) {
  await page.route('**/api/kim', async (route) => {
    const req = route.request();
    if (req.method() === 'GET') return route.fulfill({ json: { configured: true, needsCode: false, provider: 'gemini' } });
    const body = req.postDataJSON() as Record<string, unknown>;
    sent.push(body);
    if (body.task === 'summary') return route.fulfill({ json: { kind: 'text', text: 'Tóm tắt: họp đội thiết kế lúc chín giờ.' } });
    if (body.task === 'qa') return route.fulfill({ json: { kind: 'answer', answer: 'Lúc chín giờ.', pages: [1] } });
    if (body.task === 'ocr') return route.fulfill({ json: { kind: 'ocr', text: 'Gọi cho Minh' } });
    return route.fulfill({ status: 400, json: { code: 'bad_request', message: 'x' } });
  });
}

test('Kim AI is hidden when the server is not set up', async ({ page }) => {
  await openApp(page);
  await openNotebook(page, 'Cá nhân');
  await page.getByRole('button', { name: 'Thêm', exact: true }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page.getByRole('menu').getByText('Kim AI')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/#/settings');
  await expect(page.getByText('ANTHROPIC_API_KEY')).toHaveCount(0);
});

test('Kim AI: asks before sending, summarizes the page, answers with page links, inserts the result', async ({ page }) => {
  const sent: Record<string, unknown>[] = [];
  await mockKim(page, sent);
  await openApp(page);
  await openNotebook(page, 'Cá nhân');
  // some typed text on page 1
  await page.getByRole('button', { name: /^Chữ/ }).click();
  const box = (await page.locator('.page').first().boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.3);
  await page.keyboard.type('Họp với đội thiết kế lúc chín giờ');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Thêm', exact: true }).click();
  await page.getByRole('menu').getByText('Kim AI').click();
  const panel = page.getByTestId('kim-panel');
  await expect(panel).toBeVisible();

  // cancel the consent: nothing is sent
  await panel.getByRole('button', { name: 'Tóm tắt' }).click();
  await page.getByRole('dialog', { name: 'Gửi tới Kim AI?' }).getByRole('button', { name: 'Hủy' }).click();
  expect(sent).toHaveLength(0);

  await panel.getByRole('button', { name: 'Tóm tắt' }).click();
  await expect(page.getByRole('dialog', { name: 'Gửi tới Kim AI?' })).toContainText('Google Gemini');
  await expect(page.getByRole('dialog', { name: 'Gửi tới Kim AI?' })).toContainText('gói miễn phí');
  await page.getByRole('dialog', { name: 'Gửi tới Kim AI?' }).getByRole('button', { name: 'Gửi' }).click();
  await expect(page.getByTestId('kim-result')).toContainText('Tóm tắt: họp đội thiết kế');
  expect(sent[0]).toMatchObject({ task: 'summary', lang: 'vi', pages: [{ n: 1 }] });
  expect(JSON.stringify(sent[0])).toContain('Họp với đội thiết kế');

  // consent remembered for this scope; Q&A gives a page link
  await panel.getByLabel('Hỏi').fill('Mấy giờ họp?');
  await panel.getByRole('button', { name: 'Hỏi', exact: true }).click();
  await expect(page.getByTestId('kim-result')).toContainText('Lúc chín giờ.');
  await expect(page.getByTestId('kim-result').getByRole('button', { name: 'Trang 1' })).toBeVisible();
  expect(sent[1]).toMatchObject({ task: 'qa', question: 'Mấy giờ họp?' });

  await page.getByTestId('kim-result').getByRole('button', { name: 'Chèn vào trang' }).click();
  await expect(page.locator('.page').first().locator('.tx', { hasText: 'Lúc chín giờ.' })).toBeVisible();
});

test('handwriting recognition sends only an image and can replace the strokes with text (one undo)', async ({ page }) => {
  const sent: Record<string, unknown>[] = [];
  await mockKim(page, sent);
  await openApp(page);
  await openNotebook(page, 'Cá nhân');
  const n0 = await inkCount(page);
  await drawStroke(page, [0.2, 0.5], [0.6, 0.5]);
  await expect.poll(() => inkCount(page)).toBe(n0 + 1);

  await page.getByRole('button', { name: /^Chọn \(lasso\)/ }).click();
  const box = (await page.locator('.page').first().boundingBox())!;
  const pts: [number, number][] = [[0.1, 0.45], [0.7, 0.45], [0.7, 0.55], [0.1, 0.55], [0.1, 0.45]];
  await page.mouse.move(box.x + box.width * pts[0][0], box.y + box.height * pts[0][1]);
  await page.mouse.down();
  for (const [x, y] of pts.slice(1)) await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 6 });
  await page.mouse.up();
  await page.locator('.sel-bar').getByRole('button', { name: 'Nhận dạng chữ' }).click();
  await page.getByRole('dialog', { name: 'Gửi tới Kim AI?' }).getByRole('button', { name: 'Gửi' }).click();

  const dlg = page.getByRole('dialog', { name: 'Chữ nhận dạng được' });
  await expect(dlg.getByRole('textbox')).toHaveValue('Gọi cho Minh');
  const ocr = sent[0] as { task: string; image: { mediaType: string; data: string }; pages?: unknown };
  expect(ocr.task).toBe('ocr');
  expect(ocr.image.mediaType).toBe('image/png');
  expect(ocr.image.data.length).toBeGreaterThan(100);
  expect(ocr.pages).toBeUndefined();

  await dlg.getByRole('textbox').fill('Gọi cho Minh lúc 3h');
  await dlg.getByLabel('Thay nét viết tay bằng chữ').check();
  await dlg.getByRole('button', { name: 'Chèn vào trang' }).click();
  await expect(page.locator('.page').first().locator('.tx', { hasText: 'Gọi cho Minh lúc 3h' })).toBeVisible();
  await expect.poll(() => inkCount(page)).toBe(n0 + 1); // stroke replaced by one text box

  await page.keyboard.press('Control+z');
  await expect(page.locator('.page').first().locator('.tx', { hasText: 'Gọi cho Minh' })).toHaveCount(0);
  await expect.poll(() => inkCount(page)).toBe(n0 + 1); // the stroke is back
});
