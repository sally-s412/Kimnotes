import { describe, expect, it } from 'vitest';
import { docBodyMarkdown, markdownToBlocks, mdInlineToHtml, newBlock } from '../lib/doc';

describe('note Markdown view', () => {
  it('renders inline Markdown to the document subset, safely', () => {
    expect(mdInlineToHtml('**Cấu trúc DB & Khẩn cấp:** Ngọc Anh')).toBe('<b>Cấu trúc DB &amp; Khẩn cấp:</b> Ngọc Anh');
    expect(mdInlineToHtml('a *b* _c_ ~~d~~ ==e== `f*g*`')).toBe('a <i>b</i> <i>c</i> <s>d</s> <mark>e</mark> <code>f*g*</code>');
    expect(mdInlineToHtml('snake_case_name and 2*3*4')).toBe('snake_case_name and 2*3*4');
    expect(mdInlineToHtml('[x](https://a.b/?q=1&r=2) [y](javascript:alert(1)) <img onerror=x>')).toBe(
      '<a href="https://a.b/?q=1&amp;r=2" target="_blank" rel="noopener noreferrer">x</a> [y](javascript:alert(1)) &lt;img onerror=x&gt;',
    );
    expect(mdInlineToHtml('\\*\\*not bold\\*\\*')).toBe('**not bold**');
  });

  it('parses the blocks a note can hold', () => {
    const b = markdownToBlocks(
      '# A\n\nline 1\nline 2\n\n- one\n  - two\n- [x] done\n1. first\n\n> 💡 tip\n\n> quote\n> more\n\n---\n\n```\ncode *x*\n```\n\n| H1 | H2 |\n| --- | --- |\n| a \\| b | **c** |\n\n![cap](kimnotes-asset:img1)\n\n[TOC]\n',
    );
    expect(b.map((x) => x.type)).toEqual(['h1', 'p', 'li', 'li', 'check', 'ol', 'callout', 'quote', 'divider', 'code', 'table', 'image', 'toc']);
    expect(b[1].html).toBe('line 1<br>line 2');
    expect(b[3].indent).toBe(1);
    expect(b[4].checked).toBe(true);
    expect(b[7].html).toBe('quote<br>more');
    expect(b[9].html).toBe('code *x*');
    expect(b[10].rows).toEqual([['H1', 'H2'], ['a | b', '<b>c</b>']]);
    expect(b[11]).toMatchObject({ assetId: 'img1', caption: 'cap' });
  });

  it('round-trips a document and keeps block ids', () => {
    const doc = [
      newBlock('h2', { html: 'Tóm tắt' }),
      newBlock('p', { html: 'Một <b>đậm</b> và <a href="https://x.y" target="_blank" rel="noopener noreferrer">link</a><br>dòng hai' }),
      newBlock('li', { html: '<b>Ý:</b> chi tiết' }),
      newBlock('check', { html: 'việc', checked: false, indent: 1 }),
      newBlock('ol', { html: 'một' }),
      newBlock('ol', { html: 'hai' }),
      newBlock('p', { html: '0:02 · An: chào' }),
      newBlock('image', { assetId: 'a1', width: 60 }),
      newBlock('toc'),
    ];
    const md = docBodyMarkdown(doc);
    expect(md).toContain('## Tóm tắt');
    expect(md).toContain('1. một\n2. hai');
    const back = markdownToBlocks(md, doc);
    expect(back.map(({ id, type, html, checked, indent, assetId, width }) => ({ id, type, html, checked, indent, assetId, width }))).toEqual(
      doc.map(({ id, type, html, checked, indent, assetId, width }) => ({ id, type, html, checked, indent: type === 'li' || type === 'ol' ? 0 : indent, assetId, width })),
    );
    expect(docBodyMarkdown(back)).toBe(md);
  });

  it('literal Markdown typed into a document becomes formatting', () => {
    const doc = [newBlock('li', { html: '**Logic nhóm khóa học:** Thảo luận' })];
    expect(markdownToBlocks(docBodyMarkdown(doc), doc)[0].html).toBe('<b>Logic nhóm khóa học:</b> Thảo luận');
  });
});
