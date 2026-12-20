import { create } from 'zustand';
import type { PenTool, ShapeKind, TextFont } from '../lib/types';

export type Tool = PenTool | 'eraser' | 'lasso' | 'shape' | 'text' | 'sticky' | 'hand' | 'selectText';

export interface ToolStyle {
  color: string;
  width: number;
}

export interface Selection {
  pageId: string;
  ids: string[];
}

export interface EditorState {
  tool: Tool;
  styles: Record<PenTool | 'shape', ToolStyle>;
  eraser: 'stroke' | 'area';
  eraserSize: number;
  shape: ShapeKind;
  shapeFill: string | null;
  textFont: TextFont;
  textSize: number;
  selection: Selection | null;
  editing: { pageId: string; id: string } | null;
  zoom: number;
  fit: boolean;
  currentPageId: string | null;
  thumbs: boolean;
  readMode: boolean;
  focus: boolean;
  panel: null | 'outline' | 'trash' | 'audio' | 'kim' | 'history';
  side: { notebookId: string; split: number; mobileTab: 'main' | 'side' } | null;
  stickyColor: string;
  /** playback: strokes recorded after `playT` (ms) are dimmed */
  play: { recId: string; t: number; playing: boolean } | null;
  seekByInk: boolean;
  lastPen: 'fountain' | 'ballpoint' | 'brush';
}

export const useEditor = create<EditorState>(() => ({
  tool: 'fountain',
  styles: {
    fountain: { color: '#1A3A8F', width: 2.6 },
    ballpoint: { color: '#111827', width: 1.8 },
    brush: { color: '#1F6FEB', width: 5 },
    highlighter: { color: '#FFE45C', width: 18 },
    shape: { color: '#1A3A8F', width: 2 },
  },
  eraser: 'stroke',
  eraserSize: 14,
  shape: 'rect',
  shapeFill: null,
  textFont: 'sans',
  textSize: 20,
  selection: null,
  editing: null,
  zoom: 1,
  fit: true,
  currentPageId: null,
  thumbs: typeof window !== 'undefined' ? window.innerWidth > 760 : true,
  readMode: false,
  focus: false,
  panel: null,
  side: null,
  stickyColor: '#FFE89A',
  play: null,
  seekByInk: false,
  lastPen: 'fountain',
}));

useEditor.subscribe((s) => {
  if ((s.tool === 'fountain' || s.tool === 'ballpoint' || s.tool === 'brush') && s.lastPen !== s.tool) useEditor.setState({ lastPen: s.tool });
});

export const setEditor = useEditor.setState;

export const PEN_TOOLS: PenTool[] = ['fountain', 'ballpoint', 'brush', 'highlighter'];
export function isPen(t: Tool): t is PenTool {
  return (PEN_TOOLS as string[]).includes(t);
}

export const WIDTHS: Record<PenTool | 'shape', [number, number, number]> = {
  fountain: [1.6, 2.6, 4.2],
  ballpoint: [1.2, 1.8, 2.8],
  brush: [3, 5, 9],
  highlighter: [10, 18, 28],
  shape: [1.4, 2, 3.4],
};

export const HL_COLORS = ['#FFE45C', '#8EF0B5', '#9FD3FF', '#FFB3D1', '#FFC58A'];
export const STICKY_COLORS = ['#FFE89A', '#FFC9D6', '#C9F0D9', '#CFE3FF', '#E6D7FF'];
