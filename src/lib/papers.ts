// KimNotes paper templates. All layouts are original vector drawings generated
// at the exact page size so they stay crisp at every zoom level.
import type { Lang, Orientation, PaperSize } from './types';

export type PaperCategory = 'basic' | 'writing' | 'planning' | 'study' | 'creative';

type L3 = { vi: string; en: string; ko: string };

export interface PaperLayout {
  id: string;
  cat: PaperCategory;
  name: L3;
  /** fixed paper color for the layout (e.g. legal pad) */
  bg?: string;
  render: (w: number, h: number, ink: Ink, lang: Lang) => string;
}

interface Ink {
  line: string;
  soft: string;
  accent: string;
  text: string;
}

export const MM = 96 / 25.4;

export const PAPER_SIZES: Record<PaperSize, [number, number]> = {
  A4: [Math.round(210 * MM), Math.round(297 * MM)],
  A5: [Math.round(148 * MM), Math.round(210 * MM)],
  Letter: [816, 1056],
  Screen: [768, 1152], // 2:3 tablet-like ratio
};

export function pageSize(size: PaperSize, o: Orientation): [number, number] {
  const [w, h] = PAPER_SIZES[size];
  return o === 'landscape' ? [h, w] : [w, h];
}

export interface PaperColor {
  id: string;
  bg: string;
  name: L3;
  dark?: boolean;
}

export const PAPER_COLORS: PaperColor[] = [
  { id: 'white', bg: '#FFFFFF', name: { vi: 'Trắng', en: 'White', ko: '흰색' } },
  { id: 'porcelain', bg: '#F6F7FA', name: { vi: 'Trắng sứ', en: 'Porcelain', ko: '백자' } },
  { id: 'ivory', bg: '#FBF6EA', name: { vi: 'Ngà', en: 'Ivory', ko: '아이보리' } },
  { id: 'mist', bg: '#EEF4FB', name: { vi: 'Xanh sương', en: 'Mist blue', ko: '미스트 블루' } },
  { id: 'sage', bg: '#F0F4EC', name: { vi: 'Xanh xô thơm', en: 'Sage', ko: '세이지' } },
  { id: 'night', bg: '#1C2333', name: { vi: 'Đêm', en: 'Night', ko: '나이트' }, dark: true },
];

const f = (n: number) => Math.round(n * 100) / 100;
const lbl = (t: L3, lang: Lang) => t[lang];

function lines(w: number, h: number, gap: number, top: number, color: string, left = 0, right = 0, sw = 1) {
  let s = '';
  for (let y = top; y < h - gap * 0.6; y += gap) s += `<line x1="${f(left)}" x2="${f(w - right)}" y1="${f(y)}" y2="${f(y)}" stroke="${color}" stroke-width="${sw}"/>`;
  return s;
}
function dots(w: number, h: number, gap: number, color: string, r = 1.1) {
  return `<defs><pattern id="d" width="${f(gap)}" height="${f(gap)}" patternUnits="userSpaceOnUse"><circle cx="${f(gap / 2)}" cy="${f(gap / 2)}" r="${r}" fill="${color}"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#d)"/>`;
}
function grid(w: number, h: number, gap: number, color: string, sw = 0.8, id = 'g') {
  return `<defs><pattern id="${id}" width="${f(gap)}" height="${f(gap)}" patternUnits="userSpaceOnUse"><path d="M${f(gap)} 0V${f(gap)}H0" fill="none" stroke="${color}" stroke-width="${sw}"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#${id})"/>`;
}
const text = (x: number, y: number, s: string, ink: Ink, size = 11, weight = 600, anchor = 'start') =>
  `<text x="${f(x)}" y="${f(y)}" font-family="'Be Vietnam Pro','Noto Sans KR',system-ui,sans-serif" font-size="${size}" font-weight="${weight}" fill="${ink.text}" text-anchor="${anchor}" letter-spacing=".04em">${s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</text>`;
const box = (x: number, y: number, w: number, h: number, ink: Ink, r = 6, sw = 1) =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${r}" fill="none" stroke="${ink.line}" stroke-width="${sw}"/>`;

const M = 48; // default margin

const L: PaperLayout[] = [
  { id: 'blank', cat: 'basic', name: { vi: 'Giấy trắng', en: 'Blank', ko: '무지' }, render: () => '' },
  { id: 'dots-5', cat: 'basic', name: { vi: 'Chấm 5 mm', en: 'Dots 5 mm', ko: '도트 5mm' }, render: (w, h, k) => dots(w, h, 5 * MM, k.line, 0.9) },
  { id: 'dots-7', cat: 'basic', name: { vi: 'Chấm 7 mm', en: 'Dots 7 mm', ko: '도트 7mm' }, render: (w, h, k) => dots(w, h, 7 * MM, k.line, 1.2) },
  { id: 'grid-4', cat: 'basic', name: { vi: 'Ô vuông 4 mm', en: 'Grid 4 mm', ko: '모눈 4mm' }, render: (w, h, k) => grid(w, h, 4 * MM, k.soft, 0.6) },
  { id: 'grid-5', cat: 'basic', name: { vi: 'Ô vuông 5 mm', en: 'Grid 5 mm', ko: '모눈 5mm' }, render: (w, h, k) => grid(w, h, 5 * MM, k.soft, 0.7) },
  {
    id: 'graph', cat: 'basic', name: { vi: 'Giấy kỹ thuật', en: 'Engineering graph', ko: '공학용 모눈' },
    render: (w, h, k) => grid(w, h, 1 * MM * 2, k.soft, 0.35, 'g1') + grid(w, h, 10 * MM, k.line, 0.9, 'g2'),
  },
  { id: 'lined-narrow', cat: 'basic', name: { vi: 'Dòng kẻ hẹp', en: 'Narrow ruled', ko: '좁은 줄' }, render: (w, h, k) => lines(w, h, 6 * MM, 22 * MM, k.line, M * 0.6, M * 0.6) },
  { id: 'lined-college', cat: 'basic', name: { vi: 'Dòng kẻ vừa', en: 'College ruled', ko: '보통 줄' }, render: (w, h, k) => lines(w, h, 7.1 * MM, 24 * MM, k.line, M * 0.6, M * 0.6) },
  { id: 'lined-wide', cat: 'basic', name: { vi: 'Dòng kẻ rộng', en: 'Wide ruled', ko: '넓은 줄' }, render: (w, h, k) => lines(w, h, 8.7 * MM, 26 * MM, k.line, M * 0.6, M * 0.6) },
  {
    id: 'lined-margin', cat: 'basic', name: { vi: 'Dòng kẻ có lề', en: 'Ruled with margin', ko: '여백 줄' },
    render: (w, h, k) => lines(w, h, 7.1 * MM, 24 * MM, k.line) + `<line x1="${f(30 * MM)}" x2="${f(30 * MM)}" y1="0" y2="${h}" stroke="${k.accent}" stroke-width="1.2" opacity=".7"/>`,
  },
  {
    id: 'legal', cat: 'basic', bg: '#FFF7C9', name: { vi: 'Sổ vàng legal', en: 'Legal pad', ko: '리걸 패드' },
    render: (w, h) => lines(w, h, 7.1 * MM, 28 * MM, '#9BB7D8') + `<line x1="${f(32 * MM)}" x2="${f(32 * MM)}" y1="0" y2="${h}" stroke="#E57373" stroke-width="1"/><line x1="${f(33 * MM)}" x2="${f(33 * MM)}" y1="0" y2="${h}" stroke="#E57373" stroke-width="1"/>`,
  },
  {
    id: 'isometric', cat: 'basic', name: { vi: 'Chấm đẳng cự', en: 'Isometric dots', ko: '등각 도트' },
    render: (w, h, k) => {
      const g = 6 * MM, hh = g * Math.sqrt(3) / 2;
      return `<defs><pattern id="iso" width="${f(g)}" height="${f(hh * 2)}" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r="1.1" fill="${k.line}"/><circle cx="${f(g)}" cy="0" r="1.1" fill="${k.line}"/><circle cx="${f(g / 2)}" cy="${f(hh)}" r="1.1" fill="${k.line}"/><circle cx="0" cy="${f(hh * 2)}" r="1.1" fill="${k.line}"/><circle cx="${f(g)}" cy="${f(hh * 2)}" r="1.1" fill="${k.line}"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#iso)"/>`;
    },
  },
  {
    id: 'hex', cat: 'basic', name: { vi: 'Lưới lục giác', en: 'Hex grid', ko: '육각 모눈' },
    render: (w, h, k) => {
      const r = 5 * MM, ww = Math.sqrt(3) * r;
      const hexPath = (cx: number, cy: number) => Array.from({ length: 6 }, (_, i) => `${i ? 'L' : 'M'}${f(cx + Math.cos((i * Math.PI) / 3 + Math.PI / 6) * r)} ${f(cy + Math.sin((i * Math.PI) / 3 + Math.PI / 6) * r)}`).join('') + 'Z';
      return `<defs><pattern id="hx" width="${f(ww)}" height="${f(r * 3)}" patternUnits="userSpaceOnUse"><path d="${hexPath(ww / 2, r)}${hexPath(0, r * 2.5)}${hexPath(ww, r * 2.5)}" fill="none" stroke="${k.soft}" stroke-width=".7"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#hx)"/>`;
    },
  },
  {
    id: 'music', cat: 'creative', name: { vi: 'Khuông nhạc', en: 'Music staff', ko: '오선지' },
    render: (w, h, k) => {
      let s = '';
      for (let y = 30 * MM; y < h - 20 * MM; y += 22 * MM) for (let i = 0; i < 5; i++) s += `<line x1="${M * 0.6}" x2="${f(w - M * 0.6)}" y1="${f(y + i * 2 * MM)}" y2="${f(y + i * 2 * MM)}" stroke="${k.line}" stroke-width=".9"/>`;
      return s;
    },
  },
  {
    id: 'cornell', cat: 'writing', name: { vi: 'Cornell', en: 'Cornell notes', ko: '코넬 노트' },
    render: (w, h, k, lang) => {
      const cue = w * 0.3, sum = h - 50 * MM, top = 26 * MM;
      return lines(w, sum, 7.1 * MM, top + 7 * MM, k.soft, cue + 8) + `<line x1="0" x2="${w}" y1="${f(top)}" y2="${f(top)}" stroke="${k.line}" stroke-width="1.4"/>` +
        `<line x1="${f(cue)}" x2="${f(cue)}" y1="${f(top)}" y2="${f(sum)}" stroke="${k.accent}" stroke-width="1.4"/><line x1="0" x2="${w}" y1="${f(sum)}" y2="${f(sum)}" stroke="${k.accent}" stroke-width="1.4"/>` +
        text(16, top - 10, lbl({ vi: 'CHỦ ĐỀ', en: 'TOPIC', ko: '주제' }, lang), k) + text(16, top + 18, lbl({ vi: 'TỪ KHÓA', en: 'CUES', ko: '키워드' }, lang), k) +
        text(cue + 16, top + 18, lbl({ vi: 'GHI CHÉP', en: 'NOTES', ko: '노트' }, lang), k) + text(16, sum + 22, lbl({ vi: 'TÓM TẮT', en: 'SUMMARY', ko: '요약' }, lang), k);
    },
  },
  {
    id: 'journal', cat: 'writing', name: { vi: 'Nhật ký', en: 'Journal', ko: '저널' },
    render: (w, h, k, lang) => text(M, 52, lbl({ vi: 'NGÀY', en: 'DATE', ko: '날짜' }, lang), k) + `<line x1="${M + 46}" x2="${M + 200}" y1="54" y2="54" stroke="${k.line}"/>` +
      text(w - M - 150, 52, lbl({ vi: 'TÂM TRẠNG', en: 'MOOD', ko: '기분' }, lang), k) + Array.from({ length: 5 }, (_, i) => `<circle cx="${f(w - M - 60 + i * 14)}" cy="48" r="5" fill="none" stroke="${k.line}"/>`).join('') +
      lines(w, h, 8 * MM, 30 * MM, k.soft, M, M),
  },
  {
    id: 'gratitude', cat: 'writing', name: { vi: 'Nhật ký biết ơn', en: 'Gratitude journal', ko: '감사 일기' },
    render: (w, h, k, lang) => {
      const sec = [
        { vi: 'HÔM NAY TÔI BIẾT ƠN', en: 'TODAY I AM GRATEFUL FOR', ko: '오늘 감사한 것' },
        { vi: 'ĐIỀU TUYỆT VỜI ĐÃ XẢY RA', en: 'SOMETHING GREAT THAT HAPPENED', ko: '좋았던 일' },
        { vi: 'NGÀY MAI TÔI SẼ', en: 'TOMORROW I WILL', ko: '내일 할 일' },
      ];
      const bh = (h - 120) / 3;
      return sec.map((t, i) => text(M, 70 + i * bh, lbl(t, lang), k) + lines(w, 70 + i * bh + bh - 20, 8 * MM, 70 + i * bh + 30, k.soft, M, M).replace(/^/, '')).join('');
    },
  },
  {
    id: 'two-column', cat: 'writing', name: { vi: 'Hai cột', en: 'Two columns', ko: '2단' },
    render: (w, h, k) => lines(w, h, 7.1 * MM, 24 * MM, k.soft, M * 0.6, M * 0.6) + `<line x1="${f(w / 2)}" x2="${f(w / 2)}" y1="${f(18 * MM)}" y2="${f(h - 12 * MM)}" stroke="${k.accent}" stroke-width="1.2"/>`,
  },
  {
    id: 'meeting', cat: 'planning', name: { vi: 'Biên bản họp', en: 'Meeting minutes', ko: '회의록' },
    render: (w, h, k, lang) => {
      const row = (y: number, t: L3) => text(M, y, lbl(t, lang), k) + `<line x1="${M + 110}" x2="${w - M}" y1="${y + 2}" y2="${y + 2}" stroke="${k.line}"/>`;
      const actTop = h * 0.7;
      return row(60, { vi: 'CUỘC HỌP', en: 'MEETING', ko: '회의' }) + row(92, { vi: 'NGÀY / GIỜ', en: 'DATE / TIME', ko: '일시' }) + row(124, { vi: 'THAM DỰ', en: 'ATTENDEES', ko: '참석자' }) +
        text(M, 170, lbl({ vi: 'NỘI DUNG CHÍNH', en: 'AGENDA & NOTES', ko: '안건 및 메모' }, lang), k) + lines(w, actTop - 10, 7.1 * MM, 196, k.soft, M, M) +
        box(M - 10, actTop, w - 2 * M + 20, h - actTop - 40, k, 8) + text(M, actTop + 26, lbl({ vi: 'VIỆC CẦN LÀM', en: 'ACTION ITEMS', ko: '실행 항목' }, lang), k) +
        Array.from({ length: Math.floor((h - actTop - 90) / 30) }, (_, i) => `<rect x="${M}" y="${f(actTop + 46 + i * 30)}" width="12" height="12" rx="2" fill="none" stroke="${k.line}"/><line x1="${M + 22}" x2="${f(w * 0.62)}" y1="${f(actTop + 58 + i * 30)}" y2="${f(actTop + 58 + i * 30)}" stroke="${k.soft}"/><line x1="${f(w * 0.66)}" x2="${w - M}" y1="${f(actTop + 58 + i * 30)}" y2="${f(actTop + 58 + i * 30)}" stroke="${k.soft}"/>`).join('');
    },
  },
  {
    id: 'project', cat: 'planning', name: { vi: 'Kế hoạch dự án', en: 'Project plan', ko: '프로젝트 계획' },
    render: (w, h, k, lang) => {
      const top = 110, left = w * 0.32, cols = 12, rows = Math.floor((h - top - 50) / 30);
      const cw = (w - M - left) / cols;
      let s = text(M, 56, lbl({ vi: 'DỰ ÁN', en: 'PROJECT', ko: '프로젝트' }, lang), k, 12) + `<line x1="${M + 70}" x2="${w - M}" y1="58" y2="58" stroke="${k.line}"/>` +
        text(M, top - 12, lbl({ vi: 'HẠNG MỤC', en: 'TASK', ko: '작업' }, lang), k);
      for (let c = 0; c < cols; c++) s += text(left + c * cw + cw / 2, top - 12, `T${c + 1}`, k, 9, 600, 'middle');
      for (let r = 0; r <= rows; r++) s += `<line x1="${M}" x2="${w - M}" y1="${top + r * 30}" y2="${top + r * 30}" stroke="${r === 0 ? k.line : k.soft}"/>`;
      for (let c = 0; c <= cols; c++) s += `<line x1="${f(left + c * cw)}" x2="${f(left + c * cw)}" y1="${top}" y2="${top + rows * 30}" stroke="${k.soft}"/>`;
      return s;
    },
  },
  {
    id: 'todo', cat: 'planning', name: { vi: 'Danh sách việc', en: 'To-do list', ko: '할 일 목록' },
    render: (w, h, k, lang) => {
      let s = text(M, 60, lbl({ vi: 'VIỆC CẦN LÀM', en: 'TO DO', ko: '할 일' }, lang), k, 14, 700);
      for (let y = 100; y < h - 40; y += 34) s += `<rect x="${M}" y="${y - 13}" width="14" height="14" rx="3" fill="none" stroke="${k.line}" stroke-width="1.2"/><line x1="${M + 26}" x2="${w - M}" y1="${y + 2}" y2="${y + 2}" stroke="${k.soft}"/>`;
      return s;
    },
  },
  {
    id: 'daily', cat: 'planning', name: { vi: 'Kế hoạch ngày', en: 'Daily planner', ko: '일간 플래너' },
    render: (w, h, k, lang) => {
      const top = 100, colX = w * 0.55;
      let s = text(M, 56, lbl({ vi: 'NGÀY', en: 'DATE', ko: '날짜' }, lang), k, 12) + `<line x1="${M + 50}" x2="${M + 220}" y1="58" y2="58" stroke="${k.line}"/>`;
      const hours = 15, rh = (h - top - 40) / hours;
      for (let i = 0; i <= hours; i++) {
        s += `<line x1="${M}" x2="${colX - 20}" y1="${f(top + i * rh)}" y2="${f(top + i * rh)}" stroke="${k.soft}"/>`;
        if (i < hours) s += text(M, top + i * rh + 16, `${String(7 + i).padStart(2, '0')}:00`, k, 10, 500);
      }
      s += text(colX, top - 10, lbl({ vi: 'ƯU TIÊN', en: 'PRIORITIES', ko: '우선순위' }, lang), k) + box(colX, top, w - M - colX, 150, k, 8);
      s += text(colX, top + 186, lbl({ vi: 'VIỆC CẦN LÀM', en: 'TO DO', ko: '할 일' }, lang), k);
      for (let y = top + 216; y < h * 0.78; y += 30) s += `<rect x="${colX}" y="${y - 12}" width="12" height="12" rx="2" fill="none" stroke="${k.line}"/><line x1="${colX + 20}" x2="${w - M}" y1="${y}" y2="${y}" stroke="${k.soft}"/>`;
      s += text(colX, h * 0.8, lbl({ vi: 'GHI CHÚ', en: 'NOTES', ko: '메모' }, lang), k) + box(colX, h * 0.8 + 10, w - M - colX, h * 0.2 - 50, k, 8);
      return s;
    },
  },
  {
    id: 'weekly', cat: 'planning', name: { vi: 'Kế hoạch tuần', en: 'Weekly planner', ko: '주간 플래너' },
    render: (w, h, k, lang) => {
      const days: L3[] = [
        { vi: 'THỨ HAI', en: 'MON', ko: '월' }, { vi: 'THỨ BA', en: 'TUE', ko: '화' }, { vi: 'THỨ TƯ', en: 'WED', ko: '수' }, { vi: 'THỨ NĂM', en: 'THU', ko: '목' },
        { vi: 'THỨ SÁU', en: 'FRI', ko: '금' }, { vi: 'THỨ BẢY', en: 'SAT', ko: '토' }, { vi: 'CHỦ NHẬT', en: 'SUN', ko: '일' }, { vi: 'GHI CHÚ', en: 'NOTES', ko: '메모' },
      ];
      const top = 80, cw = (w - 2 * M - 16) / 2, rh = (h - top - 40 - 3 * 16) / 4;
      let s = text(M, 52, lbl({ vi: 'TUẦN', en: 'WEEK OF', ko: '주간' }, lang), k, 12) + `<line x1="${M + 60}" x2="${M + 240}" y1="54" y2="54" stroke="${k.line}"/>`;
      days.forEach((d, i) => {
        const x = M + (i % 2) * (cw + 16), y = top + Math.floor(i / 2) * (rh + 16);
        s += box(x, y, cw, rh, k, 8) + text(x + 12, y + 22, lbl(d, lang), k, 10) + lines(x + cw, y + rh, 7 * MM, y + 40, k.soft, x + 12, 12);
      });
      return s;
    },
  },
  {
    id: 'monthly', cat: 'planning', name: { vi: 'Lịch tháng', en: 'Monthly calendar', ko: '월간 달력' },
    render: (w, h, k, lang) => {
      const wd: Record<Lang, string[]> = { vi: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'], en: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'], ko: ['월', '화', '수', '목', '금', '토', '일'] };
      const top = 110, cw = (w - 2 * M) / 7, rh = (h - top - 40) / 6;
      let s = text(M, 60, lbl({ vi: 'THÁNG', en: 'MONTH', ko: '월' }, lang), k, 14, 700) + `<line x1="${M + 70}" x2="${M + 260}" y1="62" y2="62" stroke="${k.line}"/>`;
      wd[lang].forEach((d, i) => (s += text(M + i * cw + 8, top - 12, d, k, 10)));
      for (let r = 0; r <= 6; r++) s += `<line x1="${M}" x2="${w - M}" y1="${f(top + r * rh)}" y2="${f(top + r * rh)}" stroke="${k.line}"/>`;
      for (let c = 0; c <= 7; c++) s += `<line x1="${f(M + c * cw)}" x2="${f(M + c * cw)}" y1="${top}" y2="${f(top + 6 * rh)}" stroke="${k.line}"/>`;
      return s;
    },
  },
  {
    id: 'habit', cat: 'planning', name: { vi: 'Theo dõi thói quen', en: 'Habit tracker', ko: '습관 트래커' },
    render: (w, h, k, lang) => {
      const top = 100, left = M + 150, cols = 31, cw = (w - M - left) / cols, rows = Math.floor((h - top - 40) / 28);
      let s = text(M, 60, lbl({ vi: 'THÓI QUEN', en: 'HABITS', ko: '습관' }, lang), k, 14, 700);
      for (let c = 0; c < cols; c++) s += text(left + c * cw + cw / 2, top - 8, String(c + 1), k, 7, 500, 'middle');
      for (let r = 0; r <= rows; r++) s += `<line x1="${M}" x2="${w - M}" y1="${top + r * 28}" y2="${top + r * 28}" stroke="${k.soft}"/>`;
      for (let c = 0; c <= cols; c++) s += `<line x1="${f(left + c * cw)}" x2="${f(left + c * cw)}" y1="${top}" y2="${top + rows * 28}" stroke="${k.soft}"/>`;
      return s;
    },
  },
  {
    id: 'kanban', cat: 'planning', name: { vi: 'Bảng Kanban', en: 'Kanban board', ko: '칸반 보드' },
    render: (w, h, k, lang) => {
      const cols: L3[] = [{ vi: 'CẦN LÀM', en: 'TO DO', ko: '할 일' }, { vi: 'ĐANG LÀM', en: 'DOING', ko: '진행 중' }, { vi: 'XONG', en: 'DONE', ko: '완료' }];
      const cw = (w - 2 * M - 32) / 3;
      return cols.map((c, i) => box(M + i * (cw + 16), 70, cw, h - 110, k, 10) + text(M + i * (cw + 16) + 14, 96, lbl(c, lang), k)).join('');
    },
  },
  {
    id: 'review', cat: 'study', name: { vi: 'Ôn tập hỏi – đáp', en: 'Q&A review', ko: '문답 복습' },
    render: (w, h, k, lang) => {
      const n = 5, bh = (h - 80) / n;
      let s = '';
      for (let i = 0; i < n; i++) {
        const y = 40 + i * bh;
        s += box(M - 10, y, w - 2 * M + 20, bh - 14, k, 10) + text(M, y + 24, 'Q', k, 14, 800) + `<line x1="${M + 22}" x2="${w - M}" y1="${f(y + 26)}" y2="${f(y + 26)}" stroke="${k.soft}"/>` +
          `<line x1="${M - 10}" x2="${w - M + 10}" y1="${f(y + bh * 0.42)}" y2="${f(y + bh * 0.42)}" stroke="${k.line}" stroke-dasharray="4 4"/>` + text(M, y + bh * 0.42 + 24, 'A', k, 14, 800);
      }
      return s + text(w - M, 28, lbl({ vi: 'ÔN TẬP', en: 'REVIEW', ko: '복습' }, lang), k, 10, 600, 'end');
    },
  },
  {
    id: 'flashcards', cat: 'study', name: { vi: 'Thẻ ghi nhớ', en: 'Flashcards', ko: '플래시카드' },
    render: (w, h, k) => {
      const cols = 2, rows = 4, gw = (w - 2 * M - 20) / cols, gh = (h - 2 * M - 3 * 20) / rows;
      let s = '';
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) s += box(M + c * (gw + 20), M + r * (gh + 20), gw, gh, k, 12) + `<line x1="${f(M + c * (gw + 20) + 14)}" x2="${f(M + c * (gw + 20) + gw - 14)}" y1="${f(M + r * (gh + 20) + gh / 2)}" y2="${f(M + r * (gh + 20) + gh / 2)}" stroke="${k.soft}" stroke-dasharray="3 4"/>`;
      return s;
    },
  },
  {
    id: 'vocab', cat: 'study', name: { vi: 'Từ vựng', en: 'Vocabulary', ko: '단어장' },
    render: (w, h, k, lang) => {
      const top = 90, c1 = M + (w - 2 * M) * 0.3, c2 = M + (w - 2 * M) * 0.65;
      return text(M, top - 14, lbl({ vi: 'TỪ', en: 'WORD', ko: '단어' }, lang), k) + text(c1 + 10, top - 14, lbl({ vi: 'NGHĨA', en: 'MEANING', ko: '뜻' }, lang), k) +
        text(c2 + 10, top - 14, lbl({ vi: 'VÍ DỤ', en: 'EXAMPLE', ko: '예문' }, lang), k) + lines(w, h, 9 * MM, top, k.soft, M, M) +
        `<line x1="${f(c1)}" x2="${f(c1)}" y1="${top - 30}" y2="${h - 40}" stroke="${k.line}"/><line x1="${f(c2)}" x2="${f(c2)}" y1="${top - 30}" y2="${h - 40}" stroke="${k.line}"/>`;
    },
  },
  {
    id: 'reading', cat: 'study', name: { vi: 'Ghi chép đọc sách', en: 'Reading notes', ko: '독서 노트' },
    render: (w, h, k, lang) => {
      const r = (y: number, t: L3) => text(M, y, lbl(t, lang), k) + `<line x1="${M + 90}" x2="${w - M}" y1="${y + 2}" y2="${y + 2}" stroke="${k.line}"/>`;
      return r(60, { vi: 'TÊN SÁCH', en: 'TITLE', ko: '제목' }) + r(92, { vi: 'TÁC GIẢ', en: 'AUTHOR', ko: '저자' }) +
        text(M, 140, lbl({ vi: 'Ý CHÍNH', en: 'KEY IDEAS', ko: '핵심 내용' }, lang), k) + lines(w, h * 0.66, 7.1 * MM, 166, k.soft, M, M) +
        box(M - 10, h * 0.68, w - 2 * M + 20, h * 0.32 - 40, k, 10) + text(M, h * 0.68 + 26, lbl({ vi: 'TRÍCH DẪN YÊU THÍCH', en: 'FAVORITE QUOTES', ko: '좋아하는 구절' }, lang), k);
    },
  },
  {
    id: 'math', cat: 'study', name: { vi: 'Giải toán', en: 'Math working', ko: '수학 풀이' },
    render: (w, h, k) => grid(w, h, 5 * MM, k.soft, 0.6) + `<line x1="${f(w * 0.68)}" x2="${f(w * 0.68)}" y1="0" y2="${h}" stroke="${k.accent}" stroke-width="1.4"/>`,
  },
  {
    id: 'storyboard-3', cat: 'creative', name: { vi: 'Storyboard 3 khung', en: 'Storyboard ×3', ko: '스토리보드 3컷' },
    render: (w, h, k) => {
      const fh = (h - 2 * M - 40) / 3, fw = (w - 2 * M) * 0.55;
      let s = '';
      for (let i = 0; i < 3; i++) {
        const y = M + i * (fh + 20);
        s += box(M, y, fw, fh, k, 4, 1.3) + lines(w, y + fh, 7 * MM, y + 20, k.soft, M + fw + 20, M);
      }
      return s;
    },
  },
  {
    id: 'storyboard-6', cat: 'creative', name: { vi: 'Storyboard 6 khung', en: 'Storyboard ×6', ko: '스토리보드 6컷' },
    render: (w, h, k) => {
      const cw = (w - 2 * M - 20) / 2, fh = (h - 2 * M - 2 * 30) / 3;
      let s = '';
      for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
        const x = M + c * (cw + 20), y = M + r * (fh + 30);
        s += box(x, y, cw, fh * 0.68, k, 4, 1.3) + lines(x + cw, y + fh, 6 * MM, y + fh * 0.68 + 18, k.soft, x, 0);
      }
      return s;
    },
  },
  {
    id: 'comic', cat: 'creative', name: { vi: 'Khung truyện tranh', en: 'Comic panels', ko: '만화 칸' },
    render: (w, h, k) => {
      const g = 12, x0 = M, y0 = M, W = w - 2 * M, H = h - 2 * M;
      const rows = [[1], [0.4, 0.6], [1], [0.6, 0.4]];
      const rh = (H - g * 3) / 4;
      let s = '';
      rows.forEach((row, r) => {
        let x = x0;
        row.forEach((p) => {
          const pw = (W - g * (row.length - 1)) * p;
          s += box(x, y0 + r * (rh + g), pw, rh, k, 2, 2);
          x += pw + g;
        });
      });
      return s;
    },
  },
  {
    id: 'wireframe', cat: 'creative', name: { vi: 'Phác thảo giao diện', en: 'UI wireframe', ko: 'UI 와이어프레임' },
    render: (w, h, k) => {
      const pw = Math.min(150, (w - 2 * M - 40) / 3), ph = pw * 2.05;
      let s = dots(w, h, 5 * MM, k.soft, 0.7);
      for (let i = 0; i < 3; i++) s += `<rect x="${f(M + i * (pw + 20))}" y="${M}" width="${f(pw)}" height="${f(ph)}" rx="18" fill="#fff" fill-opacity=".6" stroke="${k.line}" stroke-width="1.4"/>`;
      return s;
    },
  },
  {
    id: 'mindmap', cat: 'creative', name: { vi: 'Sơ đồ tư duy', en: 'Mind map', ko: '마인드맵' },
    render: (w, h, k) => dots(w, h, 6 * MM, k.soft, 0.8) + `<ellipse cx="${w / 2}" cy="${h / 2}" rx="90" ry="52" fill="none" stroke="${k.accent}" stroke-width="1.6"/>`,
  },
  {
    id: 'sketch', cat: 'creative', name: { vi: 'Khung vẽ phác', en: 'Sketch frame', ko: '스케치 프레임' },
    render: (w, h, k, lang) => box(M, M, w - 2 * M, h - 2 * M - 40, k, 2, 1.4) + `<line x1="${M}" x2="${w / 2}" y1="${h - M}" y2="${h - M}" stroke="${k.line}"/>` + text(M, h - M + 16, lbl({ vi: 'TIÊU ĐỀ / NGÀY', en: 'TITLE / DATE', ko: '제목 / 날짜' }, lang), k, 9, 500),
  },
  {
    id: 'letter', cat: 'writing', name: { vi: 'Thư tay', en: 'Letter', ko: '편지지' },
    render: (w, h, k) => `<rect x="24" y="24" width="${w - 48}" height="${h - 48}" fill="none" stroke="${k.accent}" stroke-width=".8" opacity=".6"/>` + lines(w, h - 40, 9 * MM, 60 * MM, k.soft, M + 10, M + 10),
  },
  {
    id: 'lesson', cat: 'study', name: { vi: 'Giáo án / bài học', en: 'Lesson notes', ko: '수업 노트' },
    render: (w, h, k, lang) => {
      const sb = w * 0.28;
      return `<rect x="0" y="0" width="${f(sb)}" height="${h}" fill="${k.soft}" opacity=".25"/>` + text(16, 40, lbl({ vi: 'MỤC TIÊU', en: 'GOALS', ko: '목표' }, lang), k) +
        text(16, h * 0.4, lbl({ vi: 'TỪ KHÓA', en: 'KEY TERMS', ko: '핵심어' }, lang), k) + text(16, h * 0.7, lbl({ vi: 'CÂU HỎI', en: 'QUESTIONS', ko: '질문' }, lang), k) +
        lines(w, h, 7.1 * MM, 24 * MM, k.soft, sb + 14, M * 0.6);
    },
  },
  {
    id: 'eisenhower', cat: 'planning', name: { vi: 'Ma trận ưu tiên', en: 'Eisenhower matrix', ko: '아이젠하워 매트릭스' },
    render: (w, h, k, lang) => {
      const x0 = M + 24, y0 = 110, W = w - x0 - M, H = h - y0 - M, cw = W / 2, ch = H / 2;
      const q: L3[] = [
        { vi: 'GẤP & QUAN TRỌNG', en: 'URGENT & IMPORTANT', ko: '긴급·중요' },
        { vi: 'QUAN TRỌNG, KHÔNG GẤP', en: 'IMPORTANT, NOT URGENT', ko: '중요·비긴급' },
        { vi: 'GẤP, KHÔNG QUAN TRỌNG', en: 'URGENT, NOT IMPORTANT', ko: '긴급·비중요' },
        { vi: 'ĐỂ SAU', en: 'LATER', ko: '나중에' },
      ];
      let s = text(M, 60, lbl({ vi: 'ƯU TIÊN TUẦN', en: 'WEEKLY PRIORITIES', ko: '주간 우선순위' }, lang), k, 13);
      q.forEach((t, i) => {
        const x = x0 + (i % 2) * cw, y = y0 + Math.floor(i / 2) * ch;
        s += box(x + 4, y + 4, cw - 8, ch - 8, k, 10, 1.2) + text(x + 18, y + 28, lbl(t, lang), k, 10);
      });
      return s;
    },
  },
  {
    id: 'swot', cat: 'planning', name: { vi: 'Phân tích SWOT', en: 'SWOT analysis', ko: 'SWOT 분석' },
    render: (w, h, k) => {
      const x0 = M, y0 = 80, W = w - 2 * M, H = h - y0 - M;
      let s = `<line x1="${f(x0 + W / 2)}" x2="${f(x0 + W / 2)}" y1="${y0}" y2="${f(y0 + H)}" stroke="${k.accent}" stroke-width="1.4"/><line x1="${x0}" x2="${f(x0 + W)}" y1="${f(y0 + H / 2)}" y2="${f(y0 + H / 2)}" stroke="${k.accent}" stroke-width="1.4"/>`;
      ['S', 'W', 'O', 'T'].forEach((l, i) => (s += `<text x="${f(x0 + (i % 2) * W / 2 + 16)}" y="${f(y0 + Math.floor(i / 2) * H / 2 + 44)}" font-family="Georgia,serif" font-size="34" fill="${k.accent}" opacity=".55">${l}</text>`));
      return s;
    },
  },
  {
    id: 'timeline', cat: 'planning', name: { vi: 'Dòng thời gian', en: 'Timeline', ko: '타임라인' },
    render: (w, h, k) => {
      const cx = w * 0.22;
      let s = `<line x1="${f(cx)}" x2="${f(cx)}" y1="70" y2="${h - 50}" stroke="${k.accent}" stroke-width="1.6"/>`;
      for (let y = 100; y < h - 70; y += 92) s += `<circle cx="${f(cx)}" cy="${y}" r="6" fill="#fff" stroke="${k.accent}" stroke-width="1.6"/><line x1="${M}" x2="${f(cx - 16)}" y1="${y + 4}" y2="${y + 4}" stroke="${k.soft}"/>` + lines(w - M, y + 80, 7 * MM, y + 4, k.soft, cx + 22, 0);
      return s;
    },
  },
  {
    id: 'budget', cat: 'planning', name: { vi: 'Ngân sách tháng', en: 'Monthly budget', ko: '월 예산' },
    render: (w, h, k, lang) => {
      const top = 120, rh = 30, c1 = w * 0.18, c2 = w * 0.62, c3 = w * 0.8;
      let s = text(M, 60, lbl({ vi: 'THU NHẬP', en: 'INCOME', ko: '수입' }, lang), k) + `<line x1="${M + 80}" x2="${w - M}" y1="62" y2="62" stroke="${k.line}"/>` +
        text(M, top - 10, lbl({ vi: 'NGÀY', en: 'DATE', ko: '날짜' }, lang), k, 9) + text(c1, top - 10, lbl({ vi: 'KHOẢN CHI', en: 'ITEM', ko: '항목' }, lang), k, 9) +
        text(c2, top - 10, lbl({ vi: 'DỰ KIẾN', en: 'PLANNED', ko: '계획' }, lang), k, 9) + text(c3, top - 10, lbl({ vi: 'THỰC TẾ', en: 'ACTUAL', ko: '실제' }, lang), k, 9);
      for (let y = top; y < h - M - 40; y += rh) s += `<line x1="${M}" x2="${w - M}" y1="${y}" y2="${y}" stroke="${k.soft}"/>`;
      for (const x of [c1 - 8, c2 - 8, c3 - 8]) s += `<line x1="${f(x)}" x2="${f(x)}" y1="${top - 26}" y2="${h - M - 40}" stroke="${k.soft}"/>`;
      return s + text(c2, h - M - 14, lbl({ vi: 'TỔNG', en: 'TOTAL', ko: '합계' }, lang), k);
    },
  },
  {
    id: 'meal', cat: 'planning', name: { vi: 'Thực đơn tuần', en: 'Meal planner', ko: '주간 식단' },
    render: (w, h, k, lang) => {
      const days = lang === 'vi' ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] : lang === 'ko' ? ['월', '화', '수', '목', '금', '토', '일'] : ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
      const meals: L3[] = [{ vi: 'SÁNG', en: 'BREAKFAST', ko: '아침' }, { vi: 'TRƯA', en: 'LUNCH', ko: '점심' }, { vi: 'TỐI', en: 'DINNER', ko: '저녁' }];
      const x0 = M + 40, top = 90, cw = (w - x0 - M) / 3, rh = (h - top - M - 90) / 7;
      let s = '';
      meals.forEach((m, i) => (s += text(x0 + i * cw + 8, top - 12, lbl(m, lang), k, 9)));
      days.forEach((d, r) => (s += text(M, top + r * rh + 22, d, k, 10) + `<line x1="${M}" x2="${w - M}" y1="${f(top + r * rh)}" y2="${f(top + r * rh)}" stroke="${k.soft}"/>`));
      for (let i = 1; i < 3; i++) s += `<line x1="${f(x0 + i * cw)}" x2="${f(x0 + i * cw)}" y1="${top}" y2="${f(top + 7 * rh)}" stroke="${k.soft}"/>`;
      s += box(M, h - M - 74, w - 2 * M, 74, k, 8) + text(M + 12, h - M - 52, lbl({ vi: 'ĐI CHỢ', en: 'GROCERIES', ko: '장보기' }, lang), k, 9);
      return s;
    },
  },
  {
    id: 'recipe', cat: 'creative', name: { vi: 'Công thức nấu ăn', en: 'Recipe card', ko: '레시피' },
    render: (w, h, k, lang) => {
      const col = w * 0.36;
      return text(M, 60, lbl({ vi: 'MÓN', en: 'DISH', ko: '요리' }, lang), k, 13) + `<line x1="${M + 60}" x2="${w - M}" y1="62" y2="62" stroke="${k.line}"/>` +
        box(M, 90, w - 2 * M, 160, k, 10) + text(M + 12, 112, lbl({ vi: 'ẢNH', en: 'PHOTO', ko: '사진' }, lang), k, 9, 500) +
        text(M, 290, lbl({ vi: 'NGUYÊN LIỆU', en: 'INGREDIENTS', ko: '재료' }, lang), k) + text(col + 16, 290, lbl({ vi: 'CÁCH LÀM', en: 'STEPS', ko: '만드는 법' }, lang), k) +
        `<line x1="${f(col)}" x2="${f(col)}" y1="276" y2="${h - M}" stroke="${k.soft}"/>` + lines(col - 10, h - M, 7 * MM, 316, k.soft, M, 0) + lines(w, h - M, 7 * MM, 316, k.soft, col + 16, M);
    },
  },
  {
    id: 'year', cat: 'planning', name: { vi: 'Tổng quan năm', en: 'Year at a glance', ko: '연간 개요' },
    render: (w, h, k) => {
      const cols = 3, rows = 4, gx = 14, gy = 18, cw = (w - 2 * M - gx * (cols - 1)) / cols, ch = (h - 2 * M - 30 - gy * (rows - 1)) / rows;
      let s = '';
      for (let i = 0; i < 12; i++) {
        const x = M + (i % cols) * (cw + gx), y = M + 30 + Math.floor(i / cols) * (ch + gy);
        s += text(x, y - 6, String(i + 1).padStart(2, '0'), k, 10) + box(x, y, cw, ch, k, 6, 0.9);
        for (let r = 1; r < 6; r++) s += `<line x1="${f(x)}" x2="${f(x + cw)}" y1="${f(y + (ch * r) / 6)}" y2="${f(y + (ch * r) / 6)}" stroke="${k.soft}" stroke-width=".6"/>`;
        for (let c = 1; c < 7; c++) s += `<line x1="${f(x + (cw * c) / 7)}" x2="${f(x + (cw * c) / 7)}" y1="${f(y)}" y2="${f(y + ch)}" stroke="${k.soft}" stroke-width=".6"/>`;
      }
      return s;
    },
  },
  {
    id: 'retro', cat: 'planning', name: { vi: 'Nhìn lại sprint', en: 'Retrospective', ko: '회고' },
    render: (w, h, k, lang) => {
      const t: L3[] = [{ vi: 'TỐT', en: 'WENT WELL', ko: '좋았던 점' }, { vi: 'CẦN CẢI THIỆN', en: 'TO IMPROVE', ko: '개선할 점' }, { vi: 'HÀNH ĐỘNG', en: 'ACTIONS', ko: '실행' }];
      const cw = (w - 2 * M - 24) / 3, top = 70;
      let s = '';
      t.forEach((x, i) => (s += box(M + i * (cw + 12), top, cw, h - top - M, k, 10, 1.1) + text(M + i * (cw + 12) + 12, top + 26, lbl(x, lang), k, 10)));
      return s;
    },
  },
  {
    id: 'okr', cat: 'planning', name: { vi: 'Mục tiêu OKR', en: 'OKR sheet', ko: 'OKR' },
    render: (w, h, k, lang) => {
      let s = '';
      const bh = (h - 2 * M - 20) / 3;
      for (let i = 0; i < 3; i++) {
        const y = M + i * (bh + 10);
        s += box(M, y, w - 2 * M, bh, k, 10) + text(M + 14, y + 26, `${lbl({ vi: 'MỤC TIÊU', en: 'OBJECTIVE', ko: '목표' }, lang)} ${i + 1}`, k) + `<line x1="${M + 120}" x2="${w - M - 14}" y1="${y + 28}" y2="${y + 28}" stroke="${k.line}"/>`;
        for (let r = 0; r < 3; r++) {
          const yy = y + 62 + r * ((bh - 74) / 3);
          s += text(M + 14, yy, `KR${r + 1}`, k, 9, 500) + `<line x1="${M + 50}" x2="${w - M - 90}" y1="${f(yy + 2)}" y2="${f(yy + 2)}" stroke="${k.soft}"/>` + `<rect x="${w - M - 76}" y="${f(yy - 9)}" width="60" height="12" rx="6" fill="none" stroke="${k.line}"/>`;
        }
      }
      return s;
    },
  },
  {
    id: 'genkouyoushi', cat: 'writing', name: { vi: 'Ô luyện chữ Hàn', en: 'Hangul practice grid', ko: '원고지' },
    render: (w, h, k) => {
      const c = 12 * MM, x0 = (w - Math.floor((w - 2 * M) / c) * c) / 2;
      let s = '';
      for (let y = M; y + c <= h - M; y += c + 4) {
        for (let x = x0; x + c <= w - x0 + 0.5; x += c) s += `<rect x="${f(x)}" y="${f(y)}" width="${f(c)}" height="${f(c)}" fill="none" stroke="${k.line}" stroke-width=".8"/><line x1="${f(x + c / 2)}" x2="${f(x + c / 2)}" y1="${f(y)}" y2="${f(y + c)}" stroke="${k.soft}" stroke-dasharray="2 3" stroke-width=".6"/><line x1="${f(x)}" x2="${f(x + c)}" y1="${f(y + c / 2)}" y2="${f(y + c / 2)}" stroke="${k.soft}" stroke-dasharray="2 3" stroke-width=".6"/>`;
      }
      return s;
    },
  },
  {
    id: 'handwriting', cat: 'study', name: { vi: 'Luyện viết chữ (4 ô ly)', en: 'Handwriting practice', ko: '글씨 연습' },
    render: (w, h, k) => {
      let s = '';
      const unit = 2.2 * MM;
      for (let y = 26 * MM; y < h - 30; y += unit * 6) {
        for (let i = 0; i <= 4; i++) s += `<line x1="${M * 0.6}" x2="${f(w - M * 0.6)}" y1="${f(y + i * unit)}" y2="${f(y + i * unit)}" stroke="${i === 3 ? k.accent : k.soft}" stroke-width="${i === 3 ? 1 : 0.6}"/>`;
      }
      for (let x = M * 0.6; x < w - M * 0.6; x += 4 * unit) s += `<line x1="${f(x)}" x2="${f(x)}" y1="${f(26 * MM)}" y2="${h - 30}" stroke="${k.soft}" stroke-width=".4"/>`;
      return s;
    },
  },
  {
    id: 'dot-journal', cat: 'planning', name: { vi: 'Bullet journal', en: 'Bullet journal', ko: '불렛 저널' },
    render: (w, h, k, lang) => {
      const keyH = 80;
      return dots(w, h, 5 * MM, k.line, 0.9) + `<rect x="${M}" y="${h - M - keyH}" width="${w - 2 * M}" height="${keyH}" rx="8" fill="#fff" stroke="${k.line}"/>` +
        text(M + 14, h - M - keyH + 24, lbl({ vi: 'KÝ HIỆU:  •  việc   ○  sự kiện   –  ghi chú   ×  xong   >  dời', en: 'KEY:  •  task   ○  event   –  note   ×  done   >  migrated', ko: '기호:  •  할 일   ○  일정   –  메모   ×  완료   >  이월' }, lang), k, 10, 500);
    },
  },
];

export const PAPER_LAYOUTS = L;
export const PAPER_CATEGORIES: PaperCategory[] = ['basic', 'writing', 'planning', 'study', 'creative'];

/** templateId format: `${layoutId}` or `${layoutId}:${colorId}` */
export function parseTemplate(id: string): { layout: PaperLayout; color: PaperColor } {
  const [lid, cid] = id.split(':');
  const layout = L.find((l) => l.id === lid) ?? L[0];
  const color = PAPER_COLORS.find((c) => c.id === cid) ?? PAPER_COLORS[0];
  return { layout, color };
}

export function paperBg(id: string): string {
  const { layout, color } = parseTemplate(id);
  return layout.bg ?? color.bg;
}

function inkFor(color: PaperColor): Ink {
  return color.dark
    ? { line: 'rgba(169,222,255,.32)', soft: 'rgba(169,222,255,.18)', accent: 'rgba(255,140,140,.6)', text: 'rgba(214,230,255,.65)' }
    : { line: 'rgba(40,70,130,.28)', soft: 'rgba(40,70,130,.15)', accent: 'rgba(214,72,72,.55)', text: 'rgba(30,50,95,.55)' };
}

export function paperSvg(id: string, w: number, h: number, lang: Lang): string {
  const { layout, color } = parseTemplate(id);
  const bg = layout.bg ?? color.bg;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${bg}"/>${layout.render(w, h, inkFor(color), lang)}</svg>`;
}

const cache = new Map<string, string>();
export function paperUrl(id: string, w: number, h: number, lang: Lang): string {
  const key = `${id}|${w}|${h}|${lang}`;
  let u = cache.get(key);
  if (!u) {
    u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(paperSvg(id, w, h, lang));
    cache.set(key, u);
  }
  return u;
}

export function isDarkPaper(id: string) {
  return !!parseTemplate(id).color.dark && !parseTemplate(id).layout.bg;
}

export function paperStats() {
  return { layouts: L.length, colors: PAPER_COLORS.length };
}
