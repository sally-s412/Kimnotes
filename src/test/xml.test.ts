import { expect, it } from 'vitest';
import { paperSvg, PAPER_LAYOUTS } from '../lib/papers';
import { coverPresets } from '../lib/covers';

it('every paper and cover SVG is well-formed XML', () => {
  const bad: string[] = [];
  const check = (id: string, svg: string) => {
    // happy-dom's parser is lenient, so check the usual culprits directly
    if (/&(?!amp;|lt;|gt;|quot;|apos;|#)/.test(svg) || !svg.startsWith('<svg') || !svg.trimEnd().endsWith('</svg>')) bad.push(id);
  };
  for (const l of PAPER_LAYOUTS) for (const lang of ['vi', 'en', 'ko'] as const) check(`${l.id}/${lang}`, paperSvg(l.id, 794, 1123, lang));
  for (const c of coverPresets()) check(c.id, c.svg);
  expect(bad).toEqual([]);
});
