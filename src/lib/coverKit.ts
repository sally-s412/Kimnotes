// Shared types and SVG helpers for the procedural cover collection.

export type CoverCategory =
  | 'minimal'
  | 'fabric'
  | 'photo'
  | 'art'
  | 'nature'
  | 'geometric'
  | 'abstract'
  | 'astronomy'
  | 'korean';

export interface Pal {
  c: string[];
  ink: string;
}

export interface Design {
  id: string;
  cat: CoverCategory;
  name: string;
  pals: Pal[];
  render: (c: string[], r: () => number) => string;
}

/** Round to one decimal so generated SVG stays small. */
export const f = (n: number) => Math.round(n * 10) / 10;

export const noiseOverlay = (op = 0.12) =>
  `<filter id="nz"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 ${op} 0"/></filter>`;
export const noise = `<rect width="300" height="420" filter="url(#nz)" style="mix-blend-mode:overlay"/>`;
