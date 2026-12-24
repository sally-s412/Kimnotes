import { beforeEach, describe, expect, it } from 'vitest';
import {
  MD_MAX_BYTES, baseName, decodeMarkdown, encodeMarkdown, imageKind, isMarkdownName, markdownSnippetText, safeLink, safeMdFileName, uniqueTitle,
} from '../lib/markdown';
import { firstLine, hasContent, noteSnippet, noteTitleFromBlocks, shortTitle, typedTextToBlocks, NOTE_TITLE_MAX } from '../lib/notes';
import { splitNote } from '../components/QuickCompose';
import { LEGACY_DRAFT_KEY, clearDraft, draftKey, loadDraft, writeDraft } from '../lib/drafts';
import { useSync } from '../lib/sync';
import { headingsOf, splitFrontMatter } from '../components/MarkdownPreview';
import * as DB from '../lib/db';
import type { Notebook, Page } from '../lib/types';

const enc = (s: string) => new TextEncoder().encode(s);
const BOM = [0xef, 0xbb, 0xbf];

describe('markdown files: bytes in = bytes out', () => {
  it('accepts .md / .markdown in any case', () => {
    expect(isMarkdownName('SRS.MD')).toBe(true);
    expect(isMarkdownName('notes.Markdown')).toBe(true);
    expect(isMarkdownName('a.txt')).toBe(false);
    expect(isMarkdownName('md')).toBe(false);
    expect(baseName('Báo cáo.final.MD')).toBe('Báo cáo.final');
  });

  it('round-trips CRLF, trailing spaces, final newline, front matter and BOM byte for byte', () => {
    const text = '---\r\ntitle: x\r\n---\r\n# Tiêu đề  \r\n\r\n- [ ] việc  \r\n';
    for (const bytes of [enc(text), new Uint8Array([...BOM, ...enc(text)]), enc('no final newline')]) {
      const r = decodeMarkdown(bytes, 'a.md');
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      expect(r.md.text.startsWith('\uFEFF')).toBe(false);
      expect([...encodeMarkdown(r.md)]).toEqual([...bytes]);
    }
    const r = decodeMarkdown(new Uint8Array([...BOM, ...enc('x')]), 'a.md');
    expect(r.ok && r.md.bom).toBe(true);
  });

  it('refuses binary, bad encoding, too large and other names with a reason', () => {
    expect(decodeMarkdown(new Uint8Array([0x23, 0x00, 0x41]), 'a.md')).toMatchObject({ ok: false, error: 'binary' });
    expect(decodeMarkdown(new Uint8Array([0x23, 0xff, 0xfe, 0x41]), 'a.md')).toMatchObject({ ok: false, error: 'encoding' });
    expect(decodeMarkdown(new Uint8Array(MD_MAX_BYTES + 1).fill(0x41), 'a.md')).toMatchObject({ ok: false, error: 'tooLarge' });
    expect(decodeMarkdown(enc('# x'), 'a.txt')).toMatchObject({ ok: false, error: 'notMarkdown' });
    expect(decodeMarkdown(new Uint8Array(0), 'empty.md')).toMatchObject({ ok: true, md: { text: '' } });
  });

  it('makes safe file names with exactly one .md', () => {
    expect(safeMdFileName('Họp: kế hoạch/Q3?')).toBe('Họp kế hoạch Q3.md');
    expect(safeMdFileName('SRS.md')).toBe('SRS.md');
    expect(safeMdFileName('SRS.MD.md')).toBe('SRS.md');
    expect(safeMdFileName('   ')).toBe('note.md');
    expect(safeMdFileName('CON')).toMatch(/^_?CON.*\.md$|^CON_\.md$/);
    expect(new TextEncoder().encode(safeMdFileName('ả'.repeat(400))).length).toBeLessThanOrEqual(183);
  });

  it('never overwrites a name: suggests a suffix', () => {
    expect(uniqueTitle('SRS', [])).toBe('SRS');
    expect(uniqueTitle('SRS', ['SRS'])).toBe('SRS (2)');
    expect(uniqueTitle('SRS', ['srs', 'SRS (2)'])).toBe('SRS (3)');
  });

  it('allows only safe links and classifies images', () => {
    expect(safeLink('javascript:alert(1)')).toBeNull();
    expect(safeLink('JaVaScRiPt:alert(1)')).toBeNull();
    expect(safeLink('data:text/html,x')).toBeNull();
    expect(safeLink('https://a.b/c')).toBe('https://a.b/c');
    expect(safeLink('mailto:a@b.c')).toBe('mailto:a@b.c');
    expect(safeLink('#muc-1')).toBe('#muc-1');
    expect(imageKind('https://a/b.png')).toBe('https');
    expect(imageKind('http://a/b.png')).toBe('insecure');
    expect(imageKind('images/a.png')).toBe('relative');
    expect(imageKind('data:image/png;base64,AA')).toBe('data');
    expect(imageKind('')).toBe('none');
  });

  it('snippet text drops Markdown syntax', () => {
    const s = markdownSnippetText('---\na: 1\n---\n# Tiêu đề\n\n**Đậm** và [liên kết](https://x)\n- [ ] việc');
    expect(s).toContain('Tiêu đề');
    expect(s).toContain('Đậm và liên kết');
    expect(s).not.toMatch(/\*\*|\]\(|a: 1/);
  });

  it('front matter keeps line numbers; headings get stable anchors', () => {
    const src = '---\na: 1\n---\n# Một\n\n## Hai hai\n## Hai hai';
    const { fm, body } = splitFrontMatter(src);
    expect(fm).toBe('a: 1');
    expect(body.split('\n')).toHaveLength(src.split('\n').length);
    const hs = headingsOf(src);
    expect(hs.map((h) => [h.level, h.text, h.line])).toEqual([[1, 'Một', 4], [2, 'Hai hai', 6], [2, 'Hai hai', 7]]);
    expect(new Set(hs.map((h) => h.id)).size).toBe(3);
  });
});

describe('notes: first line is the title, nothing is lost', () => {
  it('keeps a 200-character first line whole in the content', () => {
    const long = 'Dòng đầu rất dài '.repeat(12).trim();
    expect([...long].length).toBeGreaterThan(NOTE_TITLE_MAX);
    const blocks = typedTextToBlocks(`${long}\nThân bài`);
    expect(firstLine(blocks)).toBe(long);
    const title = noteTitleFromBlocks(blocks);
    expect([...title].length).toBeLessThanOrEqual(NOTE_TITLE_MAX);
    expect(title.endsWith('…')).toBe(true);
    const { title: t2, body } = splitNote(`${long}\nThân bài`);
    expect(t2).toBe(long);
    expect(body).toContain('Thân bài');
  });

  it('a to-do on the first line is still the title; emoji and Korean are not cut in half', () => {
    const blocks = typedTextToBlocks('[] Gửi bản vẽ 🙂\nGhi chú 한국어');
    expect(blocks[0].type).toBe('check');
    expect(firstLine(blocks)).toBe('Gửi bản vẽ 🙂');
    expect(shortTitle('🙂'.repeat(200)).startsWith('🙂')).toBe(true);
    expect([...shortTitle('한'.repeat(200))].length).toBe(NOTE_TITLE_MAX);
  });

  it('blank notes have no content; the snippet does not repeat the title', () => {
    expect(hasContent(typedTextToBlocks(''))).toBe(false);
    expect(hasContent(typedTextToBlocks('   \n  '))).toBe(false);
    expect(hasContent(typedTextToBlocks('a'))).toBe(true);
    const n = { kind: 'doc', autoTitle: true, title: 'Họp' } as Notebook;
    expect(noteSnippet(n, 'Họp\nviệc 1\nviệc 2')).toBe('việc 1 · việc 2');
  });
});

describe('drafts belong to one account', () => {
  beforeEach(() => {
    localStorage.clear();
    useSync.setState({ user: null });
  });

  it('keeps drafts per owner and id', () => {
    writeDraft({ v: 1, blocks: typedTextToBlocks('a'), folderId: null, updatedAt: 1 });
    expect(loadDraft()?.blocks).toHaveLength(1);
    useSync.setState({ user: { email: 'B@x.vn' } } as never);
    expect(loadDraft()).toBeNull();
    expect(draftKey()).not.toContain('b@x.vn');
    expect(draftKey()).not.toContain('B@x.vn');
    useSync.setState({ user: null });
    clearDraft();
    expect(loadDraft()).toBeNull();
  });

  it('never hands the legacy draft to an account', () => {
    localStorage.setItem(LEGACY_DRAFT_KEY, 'Bí mật của người trước');
    useSync.setState({ user: { email: 'next@x.vn' } } as never);
    expect(loadDraft()).toBeNull();
    useSync.setState({ user: null });
    // accounts may exist on this deployment (unknown): still not adopted
    expect(loadDraft()).toBeNull();
  });

  it('adopts the legacy draft only on a device without accounts', () => {
    localStorage.setItem(LEGACY_DRAFT_KEY, 'Việc cũ\n[] một');
    localStorage.setItem('kimnotes.syncConfigured', '0');
    const d = loadDraft();
    expect(d?.blocks.length).toBe(2);
    expect(localStorage.getItem(LEGACY_DRAFT_KEY)).toBeNull();
  });
});

describe('concurrent edits to a document page keep both', () => {
  beforeEach(async () => {
    const d = await DB.db();
    for (const s of DB.ALL_STORES) await d.clear(s);
  });

  it('detects doc and md differences', () => {
    const base = { objects: [] } as unknown as Page;
    expect(DB.pageContentDiffers(base, { ...base })).toBe(false);
    expect(DB.pageContentDiffers({ ...base, md: { text: 'a' } }, { ...base, md: { text: 'b' } })).toBe(true);
    expect(DB.pageContentDiffers({ ...base, doc: { blocks: [] } } as unknown as Page, { ...base, doc: { blocks: typedTextToBlocks('x') } } as unknown as Page)).toBe(true);
  });

  it('a stale markdown save becomes a conflict copy instead of overwriting', async () => {
    const nb = { id: 'n1', title: 'N', kind: 'md', pageOrder: ['p1'], createdAt: 1, updatedAt: 1, openedAt: 1, folderId: null } as unknown as Notebook;
    const page = { id: 'p1', notebookId: 'n1', objects: [], rev: 1, md: { text: 'A' }, createdAt: 1, updatedAt: 1 } as unknown as Page;
    await DB.putNotebook(nb);
    await (await DB.db()).put('pages', page);
    // tab 1 saves on top of rev 1
    const r1 = await DB.savePageSafe({ ...page, md: { text: 'A tab1' } }, 1, 'A tab1', 'copy');
    expect(r1.conflict).toBeUndefined();
    // tab 2 still thinks rev 1
    const r2 = await DB.savePageSafe({ ...page, md: { text: 'A tab2' } }, 1, 'A tab2', 'copy');
    expect(r2.conflict?.md?.text).toBe('A tab2');
    expect((await DB.getPage('p1'))?.md?.text).toBe('A tab1');
    expect((await (await DB.db()).get('notebooks', 'n1'))?.pageOrder).toHaveLength(2);
  });
});
