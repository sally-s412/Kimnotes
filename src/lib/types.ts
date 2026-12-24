// Core data model for KimNotes. All page geometry is stored in page units
// (CSS px at 96 dpi, zoom 1) so objects keep their position regardless of zoom.

export type ID = string;

export type ThemePref = 'light' | 'dark' | 'system';
export type Lang = 'vi' | 'en' | 'ko';

export interface Folder {
  id: ID;
  name: string;
  parentId: ID | null;
  createdAt: number;
  updatedAt: number;
  trashedAt?: number | null;
}

export type TitleFont = 'serif' | 'sans' | 'script';
export type TitlePos = 'top' | 'center' | 'bottom';

export interface CoverTitle {
  show: boolean;
  /** Custom text; when empty the notebook title is used. */
  text?: string;
  /** small uppercase line under the title (editorial style) */
  subtitle?: string;
  font: TitleFont;
  color: string;
  position: TitlePos;
}

export interface ImageCrop {
  /** Focal point 0..1 */
  x: number;
  y: number;
  /** >=1 zoom */
  scale: number;
}

export type CoverSpec =
  | { kind: 'preset'; presetId: string; title: CoverTitle }
  | { kind: 'image'; assetId: ID; crop: ImageCrop; title: CoverTitle };

export type PaperSize = 'A4' | 'A5' | 'Letter' | 'Screen';
export type Orientation = 'portrait' | 'landscape';

export interface PaperSpec {
  templateId: string;
  size: PaperSize;
  orientation: Orientation;
}

export type NotebookKind = 'notebook' | 'quick' | 'pdf' | 'whiteboard' | 'doc' | 'md';

export interface Notebook {
  id: ID;
  kind: NotebookKind;
  title: string;
  folderId: ID | null;
  cover: CoverSpec;
  paper: PaperSpec;
  pageOrder: ID[];
  tags: string[];
  pinned: boolean;
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
  openedAt: number;
  trashedAt?: number | null;
  /** private: hidden until unlocked with the PIN / device authenticator */
  locked?: boolean;
  /** set on notebooks someone else owns and shared with this account */
  shared?: { role: 'editor' | 'viewer'; ownerEmail: string | null };
  /**
   * Note-style document: the title shown in lists is derived from the first line of the
   * content, so the editor shows no separate title and the content is never shortened.
   */
  autoTitle?: boolean;
}

/**
 * Raw Markdown kept byte-faithful: `text` is the decoded UTF-8 source exactly as in the
 * file (CRLF/LF, trailing spaces, front matter), without a leading BOM, which is recorded
 * in `bom`. The preview is rendered from this string and never written back.
 */
export interface MdSource {
  text: string;
  bom?: boolean;
  /** original file name, for reference and export */
  fileName?: string;
}

export interface PageBackgroundPdf {
  type: 'pdf';
  assetId: ID;
  index: number; // 0-based page index inside the PDF
  /** text extracted from the PDF page at import, kept for search */
  text?: string;
}

export interface Page {
  id: ID;
  notebookId: ID;
  title: string;
  templateId: string;
  w: number;
  h: number;
  background?: PageBackgroundPdf | null;
  objects: PageObject[];
  /** Block content of a long-form document (notebook kind 'doc'). */
  doc?: DocBlock[];
  /** Markdown source (notebook kind 'md'). */
  md?: MdSource;
  bookmarked: boolean;
  trashedAt?: number | null;
  createdAt: number;
  updatedAt: number;
  /** Monotonic revision used to detect concurrent writes from other tabs. */
  rev: number;
}

export interface RecRef {
  recId: ID;
  /** ms offset into the recording */
  t: number;
}

interface BaseObj {
  id: ID;
  locked?: boolean;
  rec?: RecRef;
}

export type PenTool = 'fountain' | 'ballpoint' | 'brush' | 'highlighter';

/** [x, y, pressure, tMs] */
export type StrokePoint = [number, number, number, number];

export interface StrokeObj extends BaseObj {
  type: 'stroke';
  tool: PenTool;
  color: string;
  width: number;
  points: StrokePoint[];
}

export type ShapeKind = 'line' | 'arrow' | 'rect' | 'ellipse' | 'triangle' | 'diamond';

export interface ShapeObj extends BaseObj {
  type: 'shape';
  kind: ShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  color: string;
  width: number;
  fill?: string | null;
  /** For lines/arrows: start/end are (x,y) and (x+w,y+h) */
  /** Connector ends attached to other objects (lines/arrows only); they follow those objects. */
  from?: ID;
  to?: ID;
}

export interface TextRun {
  text: string;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  color?: string;
}

export type BlockType = 'p' | 'h1' | 'h2' | 'li' | 'check';

export interface TextBlock {
  type: BlockType;
  checked?: boolean;
  runs: TextRun[];
}

export type TextFont = 'sans' | 'serif' | 'hand' | 'mono';

export interface TextObj extends BaseObj {
  type: 'text';
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  font: TextFont;
  size: number;
  color: string;
  blocks: TextBlock[];
}

export interface ImageObj extends BaseObj {
  type: 'image';
  assetId: ID;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

export interface StickyObj extends BaseObj {
  type: 'sticky';
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  color: string;
  text: string;
}

export type DocBlockType = 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'ol' | 'check' | 'quote' | 'code' | 'callout' | 'divider' | 'toc' | 'table' | 'image';

/**
 * One block of a long-form document. Text lives in `html`, a sanitized inline
 * subset (b, i, u, s, code, mark, a, br) — see lib/doc.ts.
 */
export interface DocBlock {
  id: ID;
  type: DocBlockType;
  html?: string;
  checked?: boolean;
  /** list nesting level 0..3 */
  indent?: number;
  /** table: rows of cell html; first row is the header when `header` */
  rows?: string[][];
  header?: boolean;
  /** image */
  assetId?: ID;
  /** image width in % of the text column */
  width?: number;
  caption?: string;
}

export type PageObject = StrokeObj | ShapeObj | TextObj | ImageObj | StickyObj;

export interface Asset {
  id: ID;
  mime: string;
  blob: Blob;
  name?: string;
  createdAt: number;
}

export interface Recording {
  id: ID;
  notebookId: ID;
  assetId: ID;
  title: string;
  createdAt: number;
  duration: number; // ms
}

export interface PageText {
  pageId: ID;
  notebookId: ID;
  text: string;
}

export interface TabState {
  notebookId: ID;
  pageId?: ID;
  zoom?: number;
  scrollTop?: number;
}

export interface PenPreset {
  id: ID;
  tool: PenTool;
  color: string;
  width: number;
}

export interface Settings {
  theme: ThemePref;
  lang: Lang;
  penOnly: boolean;
  view: 'grid' | 'list';
  sort: 'updated' | 'name';
  tabs: TabState[];
  activeTab: number;
  defaultPaper: PaperSpec;
  favoriteCovers: string[];
  favoritePapers: string[];
  penPresets: PenPreset[];
  pageMode: 'scroll' | 'flip';
  userName: string;
  colors: string[];
  /** private-notebook PIN (salted PBKDF2 hash) and optional platform authenticator */
  lock?: LockRecord;
}

export interface LockRecord {
  salt: string;
  hash: string;
  iter: number;
  bio?: { credId: string };
}
