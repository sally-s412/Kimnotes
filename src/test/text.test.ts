import { describe, expect, it } from 'vitest';
import { findFolded, fold, pageSearchText, snippet } from '../lib/text';

describe('Vietnamese-insensitive search', () => {
  it('folds diacritics and đ', () => {
    expect(fold('Đội Thiết Kế')).toBe('doi thiet ke');
    expect(fold('Nghiên cứu')).toBe('nghien cuu');
  });
  it('maps matches back to the original string', () => {
    const s = 'Họp với đội thiết kế lúc 9h';
    const r = findFolded(s, 'doi thiet')!;
    expect(s.slice(r[0], r[1])).toBe('đội thiết');
    expect(findFolded(s, 'ĐỘI')).not.toBeNull();
    expect(findFolded(s, 'xyz')).toBeNull();
  });
  it('builds snippets around a match', () => {
    const s = 'a'.repeat(100) + 'kế hoạch' + 'b'.repeat(100);
    const r = findFolded(s, 'ke hoach')!;
    const sn = snippet(s, r);
    expect(sn.match).toBe('kế hoạch');
    expect(sn.before.startsWith('…')).toBe(true);
  });
  it('page text includes PDF text and objects', () => {
    const t = pageSearchText({
      background: { text: 'Quarterly report' },
      objects: [{ id: '1', type: 'text', x: 0, y: 0, w: 10, h: 10, rotation: 0, font: 'sans', size: 12, color: '#000', blocks: [{ type: 'p', runs: [{ text: 'ghi chú' }] }] }],
    });
    expect(t).toContain('Quarterly');
    expect(t).toContain('ghi chú');
  });
});
