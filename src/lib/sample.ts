// Sample content for a first-run library, mirroring the approved editor mockup.
import { newPage } from './store';
import { uid } from './text';
import type { Lang, Page, PaperSpec, PageObject } from './types';

const copy: Record<Lang, { title: string; checks: string[]; bullets: string[]; notes: [string, string, string] }> = {
  vi: {
    title: 'Kế hoạch ra mắt',
    checks: ['Duyệt thiết kế', 'Chuẩn bị demo'],
    bullets: ['Thời gian: Tuần 2 tháng 3', 'Phạm vi: bản demo v1', 'Tham gia: team sản phẩm, thiết kế, kỹ thuật'],
    notes: ['Trang chủ (v1)', 'Ghi chú nhanh', '+ Tạo mới'],
  },
  en: {
    title: 'Launch plan',
    checks: ['Review design', 'Prepare demo'],
    bullets: ['Timing: week 2 of March', 'Scope: demo v1', 'People: product, design, engineering'],
    notes: ['Home (v1)', 'Quick notes', '+ New'],
  },
  ko: {
    title: '출시 계획',
    checks: ['디자인 검토', '데모 준비'],
    bullets: ['일정: 3월 2주차', '범위: 데모 v1', '참여: 제품, 디자인, 엔지니어링 팀'],
    notes: ['홈 화면 (v1)', '빠른 메모', '+ 새로 만들기'],
  },
};

export function samplePage(paper: PaperSpec, lang: Lang): Page[] {
  const c = copy[lang];
  const p1 = newPage('tmp', paper);
  const ink = '#1A2B5F';
  const blue = '#1F4FD6';
  const hl: PageObject = {
    id: uid(), type: 'stroke', tool: 'highlighter', color: '#FFE45C', width: 22,
    points: Array.from({ length: 24 }, (_, i) => [92 + i * 15, 168 + Math.sin(i / 3) * 2, 0.5, i * 16] as [number, number, number, number]),
  };
  const objs: PageObject[] = [
    hl,
    { id: uid(), type: 'text', x: 84, y: 104, w: 520, h: 80, rotation: 0, font: 'hand', size: 50, color: '#121A33', blocks: [{ type: 'p', runs: [{ text: c.title }] }] },
    { id: uid(), type: 'text', x: 84, y: 230, w: 380, h: 110, rotation: 0, font: 'hand', size: 30, color: ink, blocks: c.checks.map((t) => ({ type: 'check' as const, checked: true, runs: [{ text: t }] })) },
    { id: uid(), type: 'text', x: 84, y: 380, w: 400, h: 150, rotation: 0, font: 'hand', size: 24, color: ink, blocks: c.bullets.map((t) => ({ type: 'li' as const, runs: [{ text: t }] })) },
    { id: uid(), type: 'shape', kind: 'arrow', x: 360, y: 300, w: 120, h: 10, rotation: 0, color: ink, width: 2 },
    // phone wireframe
    { id: uid(), type: 'shape', kind: 'rect', x: 500, y: 200, w: 170, h: 320, rotation: 0, color: ink, width: 2.2 },
    { id: uid(), type: 'shape', kind: 'rect', x: 520, y: 270, w: 130, h: 80, rotation: 0, color: ink, width: 1.6 },
    { id: uid(), type: 'shape', kind: 'line', x: 520, y: 270, w: 130, h: 80, rotation: 0, color: ink, width: 1.2 },
    { id: uid(), type: 'shape', kind: 'line', x: 520, y: 350, w: 130, h: -80, rotation: 0, color: ink, width: 1.2 },
    { id: uid(), type: 'shape', kind: 'rect', x: 520, y: 372, w: 16, h: 16, rotation: 0, color: ink, width: 1.4 },
    { id: uid(), type: 'shape', kind: 'line', x: 546, y: 380, w: 100, h: 0, rotation: 0, color: ink, width: 1.2 },
    { id: uid(), type: 'shape', kind: 'rect', x: 520, y: 404, w: 16, h: 16, rotation: 0, color: ink, width: 1.4 },
    { id: uid(), type: 'shape', kind: 'line', x: 546, y: 412, w: 80, h: 0, rotation: 0, color: ink, width: 1.2 },
    { id: uid(), type: 'shape', kind: 'rect', x: 520, y: 460, w: 130, h: 26, rotation: 0, color: ink, width: 1.4, fill: '#D6E4FF' },
    { id: uid(), type: 'text', x: 520, y: 210, w: 40, h: 30, rotation: 0, font: 'sans', size: 18, color: ink, blocks: [{ type: 'p', runs: [{ text: 'K', b: true }] }] },
    { id: uid(), type: 'text', x: 680, y: 170, w: 110, h: 70, rotation: 0, font: 'hand', size: 20, color: blue, blocks: [{ type: 'p', runs: [{ text: c.notes[0] }] }] },
    { id: uid(), type: 'shape', kind: 'arrow', x: 700, y: 236, w: -28, h: 22, rotation: 0, color: blue, width: 1.6 },
    { id: uid(), type: 'text', x: 684, y: 380, w: 110, h: 60, rotation: 0, font: 'hand', size: 20, color: blue, blocks: [{ type: 'p', runs: [{ text: c.notes[1] }] }] },
    { id: uid(), type: 'text', x: 660, y: 530, w: 130, h: 40, rotation: 0, font: 'hand', size: 20, color: blue, blocks: [{ type: 'p', runs: [{ text: c.notes[2] }] }] },
    { id: uid(), type: 'shape', kind: 'arrow', x: 660, y: 548, w: -40, h: -46, rotation: 0, color: blue, width: 1.6 },
  ];
  p1.objects = objs;
  const p2 = newPage('tmp', paper);
  const todo: Record<Lang, [string, string[]]> = {
    vi: ['Việc tuần này', ['Chốt luồng tạo sổ', 'Thử bút trên iPad', 'Gửi bản demo cho nhóm', 'Ghi lại phản hồi']],
    en: ['This week', ['Finalise notebook flow', 'Test pen on iPad', 'Send demo to the team', 'Collect feedback']],
    ko: ['이번 주 할 일', ['노트 생성 흐름 확정', '아이패드 펜 테스트', '팀에 데모 공유', '피드백 정리']],
  };
  p2.title = todo[lang][0];
  p2.objects = [
    { id: uid(), type: 'text', x: 84, y: 100, w: 520, h: 60, rotation: 0, font: 'hand', size: 40, color: '#121A33', blocks: [{ type: 'p', runs: [{ text: todo[lang][0] }] }] },
    { id: uid(), type: 'text', x: 84, y: 190, w: 520, h: 200, rotation: 0, font: 'hand', size: 26, color: ink, blocks: todo[lang][1].map((t, i) => ({ type: 'check' as const, checked: i === 0, runs: [{ text: t }] })) },
  ];
  const p3 = newPage('tmp', { ...paper, templateId: 'meeting' });
  return [p1, p2, p3];
}
