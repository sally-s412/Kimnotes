// Calendar + meeting bot UI. Signs in against the local full-stack server; /api/calendar is a
// stand-in (the real one needs Google OAuth and the Adolf worker; server tests cover it).
import { expect, test, type Page } from '@playwright/test';

const BASE = 'http://localhost:4174';

async function signIn(page: Page) {
  await page.goto('/');
  const form = page.getByTestId('auth-form');
  await form.getByRole('button', { name: 'Chưa có tài khoản? Tạo mới' }).click();
  await form.getByLabel('Email').fill(`lich-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@kim.test`);
  await form.getByLabel('Mật khẩu').fill('mat-khau-dai-123');
  await form.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page.getByRole('heading', { name: 'Thư viện' })).toBeVisible({ timeout: 20_000 });
}

function mockCalendar(page: Page, opts: { calendar: boolean; bot: boolean; connected: boolean }) {
  const state = { ...opts, joined: [] as Record<string, unknown>[], polls: 0, claimed: false };
  const at = (h: number) => {
    const d = new Date();
    d.setHours(h, 0, 0, 0);
    return d.getTime();
  };
  void page.route('**/api/calendar?**', async (route) => {
    const req = route.request();
    const op = new URL(req.url()).searchParams.get('op');
    const meeting = { jobId: 'abcdef0123', eventId: 'e1', title: 'Họp sprint', meetUrl: 'https://meet.google.com/abc-defg-hij', startsAt: at(23), createdAt: Date.now(), imported: false };
    switch (op) {
      case 'status':
        return route.fulfill({ json: { calendar: state.calendar, bot: state.bot, connected: state.connected, googleEmail: state.connected ? 'toi@gmail.test' : null } });
      case 'events':
        return route.fulfill({
          json: {
            events: [
              { id: 'e1', title: 'Họp sprint', start: at(23), end: at(23) + 1800_000, allDay: false, meetUrl: 'https://meet.google.com/abc-defg-hij', link: null, location: null, attendees: 3, declined: false },
              { id: 'e2', title: 'Ăn trưa', start: at(12), end: at(13), allDay: false, meetUrl: null, link: null, location: null, attendees: 0, declined: false },
            ],
          },
        });
      case 'bot-join':
        state.joined.push(req.postDataJSON());
        return route.fulfill({ json: { jobId: 'abcdef0123' } });
      case 'bot-health':
        return route.fulfill({ json: { ok: true } });
      case 'bot-list': {
        if (!state.joined.length) return route.fulfill({ json: { meetings: [] } });
        state.polls++;
        const done = state.polls >= 2;
        return route.fulfill({
          json: { meetings: [{ ...meeting, status: done ? 'done' : 'recording', message: done ? 'Hoàn tất' : 'Bot đang ghi âm cuộc họp…', elapsedSec: 75, participants: ['An', 'Bình'], ready: done && !state.claimed, imported: state.claimed }] },
        });
      }
      case 'bot-claim':
        if (state.claimed) return route.fulfill({ status: 409, json: { code: 'already_claimed' } });
        state.claimed = true;
        return route.fulfill({
          json: {
            meeting: { ...meeting, status: 'done', ready: false, imported: true, message: '' },
            result: {
              duration_sec: 1500,
              participants: ['An', 'Bình'],
              summary: 'Đội chốt phạm vi sprint 12.\n- Ưu tiên màn đăng nhập',
              key_points: ['Phát hành thứ Sáu'],
              transcript: [{ start: 65.2, end: 67, t: 65, speaker: 'An', text: 'Bắt đầu nhé' }],
            },
          },
        });
      case 'connect':
        return route.fulfill({ status: 302, headers: { location: `${BASE}/#/calendar?google=connected` } });
      default:
        return route.fulfill({ status: 404, json: { code: 'unknown_op' } });
    }
  });
  return state;
}

test.describe('calendar', () => {
  test.use({ baseURL: BASE });

  test('hidden when the server has neither Google nor the bot', async ({ page }) => {
    mockCalendar(page, { calendar: false, bot: false, connected: false });
    await signIn(page);
    await expect(page.getByTestId('nav-calendar')).toHaveCount(0);
  });

  test('connect card, agenda, send the bot with consent, minutes become a document', async ({ page }) => {
    const state = mockCalendar(page, { calendar: true, bot: true, connected: false });
    await signIn(page);
    await page.getByTestId('nav-calendar').click();
    await expect(page.getByRole('heading', { name: 'Kết nối Google Calendar' })).toBeVisible();

    state.connected = true;
    await page.getByTestId('cal-connect').click();
    await expect(page.getByText('Đã kết nối Google Calendar')).toBeVisible();
    await expect(page).toHaveURL(/#\/calendar$/);

    // week view: a time grid with today's column, events as blocks
    await expect(page.getByTestId('cal-grid')).toBeVisible();
    const events = page.getByTestId('cal-event');
    await expect(events).toHaveCount(2);
    const sprint = events.filter({ hasText: 'Họp sprint' });
    await sprint.click();
    const pop = page.getByTestId('cal-pop');
    await expect(pop).toContainText('Họp sprint');
    await expect(pop.getByRole('link', { name: 'Tham gia bằng Google Meet' })).toHaveAttribute('href', 'https://meet.google.com/abc-defg-hij');
    await page.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);
    await events.filter({ hasText: 'Ăn trưa' }).click();
    await expect(pop.getByRole('button', { name: 'Gửi bot ghi âm' })).toHaveCount(0);
    await pop.getByRole('button', { name: 'Đóng' }).click();

    // nothing is sent without saying yes
    await sprint.click();
    await pop.getByRole('button', { name: 'Gửi bot ghi âm' }).click();
    const dlg = page.getByRole('dialog', { name: 'Gửi bot ghi âm vào cuộc họp?' });
    await expect(dlg).toContainText('Groq');
    await dlg.getByRole('button', { name: 'Hủy' }).click();
    expect(state.joined).toHaveLength(0);

    await pop.getByRole('button', { name: 'Gửi bot ghi âm' }).click();
    await expect(dlg).toContainText('không thời hạn');
    await dlg.getByRole('button', { name: 'Mọi người đã đồng ý · Gửi bot' }).click();
    await expect(page.getByText('Đã gửi bot. Hãy cho bot vào phòng họp.')).toBeVisible();
    await expect(pop).toHaveCount(0);
    expect(state.joined[0]).toMatchObject({ meetUrl: 'https://meet.google.com/abc-defg-hij', title: 'Họp sprint', eventId: 'e1', consent: true });
    await expect(page.getByTestId('bot-job')).toContainText('Họp sprint');
    await expect(page.getByTestId('bot-job')).toContainText('1:15');
    await expect(page.getByTestId('bot-job')).toContainText('Trong phòng: An, Bình');

    // the poller picks up the finished meeting and files it in the library
    await expect(page.getByTestId('bot-job')).toContainText('Đã lưu biên bản vào Thư viện', { timeout: 45_000 });
    await page.goto('/#/library');
    await page.getByRole('button', { name: 'Mở: Biên bản: Họp sprint' }).first().click();
    const doc = page.locator('.doc-body').first();
    await expect(doc).toContainText('Đội chốt phạm vi sprint 12.');
    await expect(doc).toContainText('Ưu tiên màn đăng nhập');
    await expect(doc).toContainText('Phát hành thứ Sáu');
    await expect(doc).toContainText('1:05 · An: Bắt đầu nhé');
    await expect(doc).toContainText('https://meet.google.com/abc-defg-hij');
  });

  test('views: day, month, schedule, keyboard and navigation', async ({ page }) => {
    mockCalendar(page, { calendar: true, bot: true, connected: true });
    await signIn(page);
    await page.goto('/#/calendar');
    await expect(page.getByTestId('cal-grid')).toBeVisible();
    await page.getByRole('button', { name: 'Tháng', exact: true }).click();
    await expect(page.getByTestId('cal-month')).toBeVisible();
    await expect(page.getByTestId('cal-event')).toHaveCount(2);
    const label = await page.getByTestId('cal-range').textContent();
    await page.getByRole('button', { name: 'Sau', exact: true }).click();
    await expect(page.getByTestId('cal-range')).not.toHaveText(label!);
    await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
    await expect(page.getByTestId('cal-range')).toHaveText(label!);
    await page.keyboard.press('a');
    await expect(page.getByTestId('cal-schedule')).toContainText('Ăn trưa');
    await page.keyboard.press('d');
    await expect(page.locator('.cal-grid.one')).toBeVisible();
    // the choice is remembered
    await page.reload();
    await expect(page.locator('.cal-grid.one')).toBeVisible();
  });

  test('paste a Meet link without a calendar; meeting notes for an event', async ({ page }) => {
    const state = mockCalendar(page, { calendar: true, bot: true, connected: true });
    await signIn(page);
    await page.goto('/#/calendar');
    await page.getByPlaceholder('Dán link Google Meet…').fill('https://meet.google.com/xyz-abcd-efg');
    await page.getByRole('button', { name: 'Gửi bot', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Gửi bot' }).click();
    await expect.poll(() => state.joined.length).toBe(1);
    expect(state.joined[0]).toMatchObject({ meetUrl: 'https://meet.google.com/xyz-abcd-efg' });

    await page.getByTestId('cal-event').filter({ hasText: 'Ăn trưa' }).click();
    await page.getByTestId('cal-pop').getByRole('button', { name: 'Tạo ghi chú họp' }).click();
    await expect(page.locator('.doc-body').first()).toContainText('Việc cần làm');
  });

  test('failed meeting: "Làm mới kết quả" re-reads the same job, shows a new error, then files the minutes', async ({ page }) => {
    const id = 'fcf9003f18b6437ba347163ecad3ef5c';
    const st = { refreshes: [] as unknown[], joins: 0, worker: 'error' as 'error' | 'done', claimed: false };
    const base = { jobId: id, eventId: null, title: 'Họp nhóm', meetUrl: 'https://meet.google.com/xrv-gpxq-avf', startsAt: null, createdAt: Date.now(), elapsedSec: 60, participants: [] };
    const row = () =>
      st.worker === 'done'
        ? { ...base, status: 'done', message: 'Hoàn tất', ready: !st.claimed, imported: st.claimed }
        : { ...base, status: 'error', message: st.refreshes.length ? 'summarizing_failed: rate limit' : 'summarizing_failed: RuntimeError', ready: false, imported: false };
    await page.route('**/api/calendar?op=*', (route) => {
      const op = new URL(route.request().url()).searchParams.get('op');
      if (op === 'status') return route.fulfill({ json: { calendar: false, bot: true, connected: false, googleEmail: null } });
      if (op === 'bot-health') return route.fulfill({ json: { ok: true } });
      if (op === 'bot-list') return route.fulfill({ json: { meetings: [row()] } });
      if (op === 'bot-join') return (st.joins++, route.fulfill({ json: { jobId: 'x' } }));
      if (op === 'bot-refresh') {
        st.refreshes.push(route.request().postDataJSON());
        if (st.refreshes.length === 2) st.worker = 'done';
        return route.fulfill({ json: { meeting: row() } });
      }
      if (op === 'bot-claim') {
        st.claimed = true;
        return route.fulfill({
          json: {
            meeting: { ...base, status: 'done', ready: false, imported: true, message: '' },
            result: { title: 'Họp nhóm', duration_sec: 60, participants: ['An', 'Bình'], transcript: [{ start: 2.4, end: 5.1, t: 2, speaker: 'An', text: 'Thứ Sáu mình họp lại nhé.' }], summary: 'An đề xuất họp lại vào thứ Sáu.', key_points: ['Lịch họp thứ Sáu'] },
          },
        });
      }
      return route.fulfill({ status: 404, json: { code: 'unknown_op' } });
    });
    await signIn(page);
    await page.goto('/#/calendar');
    const job = page.getByTestId('bot-job');
    await expect(job).toHaveCount(1);
    await expect(job).toContainText('Máy chủ bot lỗi ở bước tóm tắt (Groq)');
    await expect(job.locator('.cal-job-err')).toHaveAttribute('title', 'summarizing_failed: RuntimeError');

    // first refresh: still failing → new message, button still there
    await job.getByTestId('bot-refresh').click();
    await expect(job.locator('.cal-job-err')).toHaveAttribute('title', 'summarizing_failed: rate limit');
    await expect(job.getByTestId('bot-refresh')).toBeEnabled();
    expect(st.refreshes).toEqual([{ jobId: id }]);

    // second refresh: done → minutes filed from transcript, summary, key points
    await job.getByTestId('bot-refresh').click();
    await expect(job).toContainText('Đã lưu biên bản vào Thư viện');
    await expect(job.getByTestId('bot-refresh')).toHaveCount(0);
    expect(st.refreshes).toEqual([{ jobId: id }, { jobId: id }]);
    expect(st.joins).toBe(0);
    await page.goto('/#/library');
    await page.getByRole('button', { name: 'Mở: Biên bản: Họp nhóm' }).first().click();
    const doc = page.locator('.doc-body').first();
    await expect(doc).toContainText('An đề xuất họp lại vào thứ Sáu.');
    await expect(doc).toContainText('Lịch họp thứ Sáu');
    await expect(doc).toContainText('0:02 · An: Thứ Sáu mình họp lại nhé.');
  });

  test('a meeting missing from the list can be brought back by its job id', async ({ page }) => {
    const id = 'fcf9003f18b6437ba347163ecad3ef5c';
    const asked: unknown[] = [];
    let listed = false;
    const row = { jobId: id, eventId: null, title: '', meetUrl: '', startsAt: null, createdAt: Date.now(), status: 'error', message: 'summarizing_failed: RuntimeError', ready: false, imported: false, elapsedSec: null, participants: [] };
    await page.route('**/api/calendar?op=*', (route) => {
      const op = new URL(route.request().url()).searchParams.get('op');
      if (op === 'status') return route.fulfill({ json: { calendar: true, bot: true, connected: true, googleEmail: null } });
      if (op === 'events') return route.fulfill({ json: { events: [] } });
      if (op === 'bot-health') return route.fulfill({ json: { ok: true } });
      if (op === 'bot-list') return route.fulfill({ json: { meetings: listed ? [row] : [] } });
      if (op === 'bot-recover') {
        asked.push(route.request().postDataJSON());
        listed = true;
        return route.fulfill({ json: { meeting: row } });
      }
      return route.fulfill({ status: 404, json: { code: 'unknown_op' } });
    });
    await signIn(page);
    await page.goto('/#/calendar');
    await expect(page.getByText('Chưa gửi bot vào cuộc họp nào.')).toBeVisible();
    await page.getByText('Lấy lại kết quả theo mã cuộc họp').click();
    await page.getByTestId('bot-recover-input').fill(id);
    await page.getByTestId('bot-recover').click();
    const job = page.getByTestId('bot-job');
    await expect(job).toContainText('Cuộc họp fcf9003f…');
    await expect(job).toContainText('Máy chủ bot lỗi ở bước tóm tắt (Groq)');
    await expect(job.getByTestId('bot-refresh')).toBeVisible();
    expect(asked).toEqual([{ jobId: id }]);
  });
});
