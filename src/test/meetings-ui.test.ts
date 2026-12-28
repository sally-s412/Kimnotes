import { describe, expect, it } from 'vitest';
import { botMessage, clock, minutesBlocks } from '../lib/meetings';

describe('meeting bot messages', () => {
  it('turns worker failure codes into words', () => {
    expect(botMessage({ status: 'error', message: 'summarizing_failed: RuntimeError', imported: false }).text).toBe('Máy chủ bot lỗi ở bước tóm tắt (Groq)');
    expect(botMessage({ status: 'error', message: 'RuntimeError', imported: false }).text).toBe('Máy chủ bot gặp lỗi khi xử lý');
    expect(botMessage({ status: 'error', message: 'summarizing_failed', imported: true })).toEqual({ text: 'Đã lưu phần bản ghi có được (chưa có tóm tắt)', partial: true });
    expect(botMessage({ status: 'recording', message: 'Đang ghi âm', imported: false }).text).toBe('Đang ghi âm');
  });

  it('formats transcript times from seconds', () => {
    expect(clock(2.4)).toBe('0:02');
    expect(clock(75)).toBe('1:15');
    expect(clock(3725)).toBe('1:02:05');
    const b = minutesBlocks({ title: 'H', meetUrl: 'https://meet.google.com/a', startsAt: 0, createdAt: 0 }, { transcript: [{ start: 65.2, t: 65, speaker: 'An', text: 'Chào' }] }, 'Máy chủ bot lỗi ở bước tóm tắt (Groq)');
    expect(b.some((x) => x.type === 'callout' && x.html?.includes('tóm tắt'))).toBe(true);
    expect(b.some((x) => x.html?.includes('1:05 · An'))).toBe(true);
  });
});
