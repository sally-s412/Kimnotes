import { describe, expect, it } from 'vitest';
import { coverPresets, coverStats } from '../lib/covers';
import { paperStats, paperSvg, PAPER_LAYOUTS } from '../lib/papers';

describe('collections are real and distinct', () => {
  it('covers: every preset renders a different SVG', () => {
    const all = coverPresets();
    const svgs = new Set(all.map((p) => p.svg));
    expect(svgs.size).toBe(all.length);
    const st = coverStats();
    expect(st.colorways).toBeGreaterThanOrEqual(100);
    console.info(`covers: ${st.designs} designs, ${st.colorways} presets`);
  });
  it('papers: every layout renders a different SVG', () => {
    const svgs = new Set(PAPER_LAYOUTS.map((l) => paperSvg(l.id, 794, 1123, 'vi')));
    expect(svgs.size).toBe(PAPER_LAYOUTS.length);
    const st = paperStats();
    console.info(`papers: ${st.layouts} layouts × ${st.colors} colours`);
  });
});
