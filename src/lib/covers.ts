// KimNotes cover collection. Every cover is original procedural SVG artwork
// written for KimNotes (no third-party images). Source: src/lib/covers.ts.
// A "design" is a distinct layout/illustration; each design ships in several
// colorways. We report both numbers honestly (see coverStats()).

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

export interface CoverPreset {
  id: string;
  designId: string;
  category: CoverCategory;
  name: string;
  /** default title color for this colorway */
  ink: string;
  /** dominant color, used for bookmark ribbon + placeholders */
  tone: string;
  svg: string;
}

interface Pal {
  c: string[];
  ink: string;
}

interface Design {
  id: string;
  cat: CoverCategory;
  name: string;
  pals: Pal[];
  render: (c: string[], r: () => number) => string;
}

export const COVER_W = 300;
export const COVER_H = 420;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const f = (n: number) => Math.round(n * 10) / 10;

const noiseOverlay = (op = 0.12) =>
  `<filter id="nz"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 ${op} 0"/></filter>`;
const noise = `<rect width="300" height="420" filter="url(#nz)" style="mix-blend-mode:overlay"/>`;

const D: Design[] = [];
const add = (d: Design) => D.push(d);

/* ───────────── Minimal ───────────── */
add({
  id: 'frame', cat: 'minimal', name: 'Khung nổi',
  pals: [{ c: ['#EFE9DD', '#D9CFBD'], ink: '#3B3326' }, { c: ['#1F3A68', '#2E4E85'], ink: '#F4EEDD' }, { c: ['#2C2C2E', '#47474B'], ink: '#E9E3D3' }],
  render: (c) => `<defs>${noiseOverlay(0.18)}</defs><rect width="300" height="420" fill="${c[0]}"/>
  <path d="M40 30h220a14 14 0 0 0 14 14v332a14 14 0 0 0-14 14H40a14 14 0 0 0-14-14V44a14 14 0 0 0 14-14z" fill="none" stroke="${c[1]}" stroke-width="3"/>
  <path d="M48 42h204a10 10 0 0 0 10 10v316a10 10 0 0 0-10 10H48a10 10 0 0 0-10-10V52a10 10 0 0 0 10-10z" fill="none" stroke="${c[1]}" stroke-width="1.2"/>${noise}`,
});
add({
  id: 'band', cat: 'minimal', name: 'Dải màu',
  pals: [{ c: ['#F3F1EC', '#1B4AA8', '#C9D6EE'], ink: '#14244A' }, { c: ['#0E2A5C', '#E8B04A', '#294C8C'], ink: '#F7F1E1' }, { c: ['#E8EDE6', '#3F6B4E', '#BFD0C1'], ink: '#203A2A' }],
  render: (c) => `<defs>${noiseOverlay()}</defs><rect width="300" height="420" fill="${c[0]}"/><rect y="290" width="300" height="46" fill="${c[1]}"/><rect y="342" width="300" height="6" fill="${c[2]}"/>${noise}`,
});
add({
  id: 'sun', cat: 'minimal', name: 'Mặt trời đơn',
  pals: [{ c: ['#F2E8D8', '#D9542C'], ink: '#2A1C14' }, { c: ['#14213D', '#F2C14E'], ink: '#F4F1EA' }, { c: ['#DCE7F2', '#2F6FD6'], ink: '#0D2247' }],
  render: (c) => `<defs>${noiseOverlay()}</defs><rect width="300" height="420" fill="${c[0]}"/><circle cx="150" cy="270" r="74" fill="${c[1]}"/>${noise}`,
});
add({
  id: 'split', cat: 'minimal', name: 'Hai nửa',
  pals: [{ c: ['#E9E4DA', '#203864'], ink: '#FFFFFF' }, { c: ['#F5D9C8', '#B8492F'], ink: '#FFF7EE' }, { c: ['#D6E4DC', '#29473A'], ink: '#F2F5EF' }],
  render: (c) => `<defs>${noiseOverlay()}</defs><rect width="300" height="420" fill="${c[0]}"/><rect y="210" width="300" height="210" fill="${c[1]}"/>${noise}`,
});
add({
  id: 'pinstripe', cat: 'minimal', name: 'Kẻ chỉ',
  pals: [{ c: ['#F7F6F2', '#1D3F8A'], ink: '#14244A' }, { c: ['#1B1B1D', '#C8A86A'], ink: '#EBDDBF' }, { c: ['#EFE7F3', '#6A4C93'], ink: '#33204F' }],
  render: (c) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    for (let y = 250; y < 400; y += 7) s += `<line x1="26" x2="274" y1="${y}" y2="${y}" stroke="${c[1]}" stroke-width="1" opacity=".7"/>`;
    return s;
  },
});

/* ───────────── Cloth & leather ───────────── */
add({
  id: 'linen', cat: 'fabric', name: 'Vải lanh',
  pals: [{ c: ['#E9E2D3'], ink: '#4A3F2E' }, { c: ['#5A6E8C'], ink: '#F4F1E9' }, { c: ['#8E3B32'], ink: '#F6E9D9' }],
  render: (c) => `<defs><filter id="ln"><feTurbulence type="fractalNoise" baseFrequency="0.9 0.03" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .35 0"/></filter><filter id="ln2"><feTurbulence type="fractalNoise" baseFrequency="0.03 0.9" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .25 0"/></filter></defs>
  <rect width="300" height="420" fill="${c[0]}"/><rect width="300" height="420" filter="url(#ln)"/><rect width="300" height="420" filter="url(#ln2)"/>`,
});
add({
  id: 'leather', cat: 'fabric', name: 'Da khâu chỉ',
  pals: [{ c: ['#6B3E26', '#E3C9A3'], ink: '#F1DDBF' }, { c: ['#1E2B3F', '#9FB3CF'], ink: '#DCE6F3' }, { c: ['#2B2B2B', '#B79B67'], ink: '#E6D3AA' }],
  render: (c) => `<defs><filter id="lt"><feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="4" seed="2"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .45 0"/></filter>
  <radialGradient id="lg" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient></defs>
  <rect width="300" height="420" fill="${c[0]}"/><rect width="300" height="420" filter="url(#lt)"/><rect width="300" height="420" fill="url(#lg)"/>
  <rect x="18" y="18" width="264" height="384" rx="10" fill="none" stroke="${c[1]}" stroke-width="1.6" stroke-dasharray="6 5" opacity=".8"/>`,
});
add({
  id: 'weave', cat: 'fabric', name: 'Vải bố',
  pals: [{ c: ['#C9B48E', '#B29C74'], ink: '#3C2F1C' }, { c: ['#2F4A6D', '#264060'], ink: '#EDE6D6' }, { c: ['#5C6B4F', '#4F5D43'], ink: '#EEF0E4' }],
  render: (c) => `<defs><pattern id="wv" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="${c[0]}"/><rect width="3" height="3" fill="${c[1]}"/><rect x="3" y="3" width="3" height="3" fill="${c[1]}"/></pattern>${noiseOverlay(0.25)}</defs>
  <rect width="300" height="420" fill="url(#wv)"/>${noise}`,
});
add({
  id: 'herringbone', cat: 'fabric', name: 'Xương cá',
  pals: [{ c: ['#4C4A48', '#6A6764'], ink: '#EFEAE2' }, { c: ['#D8CDBB', '#C4B69F'], ink: '#3A3125' }, { c: ['#2E3D5B', '#3E5076'], ink: '#E8EDF7' }],
  render: (c) => `<defs><pattern id="hb" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="${c[0]}"/><path d="M0 20L10 10L0 0M10 20L20 10L10 0" stroke="${c[1]}" stroke-width="4" fill="none"/></pattern>${noiseOverlay(0.2)}</defs><rect width="300" height="420" fill="url(#hb)"/>${noise}`,
});
add({
  id: 'tartan', cat: 'fabric', name: 'Kẻ ca-rô',
  pals: [{ c: ['#1F3B2D', '#8C2A2A', '#E3C565'], ink: '#F3EBD6' }, { c: ['#203A6B', '#5C7FB8', '#F1F1EC'], ink: '#FFFFFF' }, { c: ['#E9E1D2', '#B46A4E', '#3F4C6B'], ink: '#2A2520' }],
  render: (c) => {
    let s = `<defs>${noiseOverlay(0.2)}</defs><rect width="300" height="420" fill="${c[0]}"/>`;
    for (let i = 0; i < 300; i += 60) s += `<rect x="${i + 10}" width="22" height="420" fill="${c[1]}" opacity=".55"/><rect x="${i + 40}" width="3" height="420" fill="${c[2]}" opacity=".8"/>`;
    for (let i = 0; i < 420; i += 60) s += `<rect y="${i + 10}" height="22" width="300" fill="${c[1]}" opacity=".55"/><rect y="${i + 40}" height="3" width="300" fill="${c[2]}" opacity=".8"/>`;
    return s + noise;
  },
});

/* ───────────── Photographic ───────────── */
add({
  id: 'mist', cat: 'photo', name: 'Núi sương',
  pals: [{ c: ['#7E97B8', '#5F7BA0', '#3D5A82', '#26416A', '#162B4D'], ink: '#FFFFFF' }, { c: ['#E8C7B5', '#C9A0A0', '#97798C', '#665870', '#3B3550'], ink: '#FFF9F2' }, { c: ['#B9CDB8', '#8DAA92', '#5E8068', '#3D5C47', '#22382A'], ink: '#FFFFFF' }],
  render: (c, r) => {
    const ridge = (base: number, amp: number, seed: number) => {
      let d = `M0 ${base}`;
      for (let x = 0; x <= 300; x += 15) d += ` L${x} ${f(base - amp * (0.5 + 0.5 * Math.sin(x / 37 + seed) * Math.cos(x / 23 + seed * 2)) - r() * amp * 0.25)}`;
      return d + ' L300 420 L0 420Z';
    };
    let s = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[1]}"/><stop offset=".55" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[0]}"/></linearGradient>
    <linearGradient id="fog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".6" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <filter id="bl"><feGaussianBlur stdDeviation="6"/></filter>${noiseOverlay(0.15)}</defs><rect width="300" height="420" fill="url(#sky)"/>`;
    const layers = [[205, 40], [240, 50], [285, 55], [330, 60], [380, 55]];
    layers.forEach(([b, a], i) => {
      s += `<path d="${ridge(b, a, i * 1.7 + 1)}" fill="${c[Math.min(4, i)]}" opacity="${0.75 + i * 0.05}"/>`;
      s += `<rect y="${b - 10}" width="300" height="60" fill="url(#fog)" filter="url(#bl)" opacity=".75"/>`;
    });
    for (let i = 0; i < 90; i++) {
      const x = r() * 300, y = 360 + r() * 50, h = 8 + r() * 12;
      s += `<path d="M${f(x)} ${f(y - h)}l${f(h / 4)} ${f(h)}h${f(-h / 2)}z" fill="${c[4]}" opacity=".9"/>`;
    }
    return s + noise;
  },
});
add({
  id: 'wave', cat: 'photo', name: 'Sóng lớn',
  pals: [{ c: ['#020B2E', '#0A3BA8', '#1E7BFF', '#A9DEFF'], ink: '#FFFFFF' }, { c: ['#062B2E', '#0B6B6B', '#2CC2B2', '#D2FFF4'], ink: '#FFFFFF' }, { c: ['#1A0F2E', '#3B2A8C', '#7C6CFF', '#E3DCFF'], ink: '#FFFFFF' }],
  render: (c) => `<defs>
  <linearGradient id="wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[1]}"/><stop offset=".6" stop-color="${c[2]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>
  <filter id="foam"><feTurbulence type="fractalNoise" baseFrequency="0.035 0.08" numOctaves="4" seed="11"/><feDisplacementMap in="SourceGraphic" scale="26"/><feGaussianBlur stdDeviation=".6"/></filter>
  <filter id="spray"><feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -2.2 1.4"/></filter>
  <radialGradient id="glow" cx=".7" cy=".35" r=".6"><stop offset="0" stop-color="${c[3]}" stop-opacity=".35"/><stop offset="1" stop-color="${c[0]}" stop-opacity="0"/></radialGradient></defs>
  <rect width="300" height="420" fill="${c[0]}"/><rect width="300" height="420" fill="url(#glow)"/>
  <path d="M-20 420 C40 300 70 230 150 200 C215 176 270 205 300 250 L300 420Z" fill="url(#wg)"/>
  <path d="M60 300 C90 230 150 190 210 200 C250 206 285 240 290 280 C260 250 220 240 190 260 C160 280 150 320 120 340 C100 320 70 320 60 300Z" fill="${c[3]}" opacity=".85" filter="url(#foam)"/>
  <path d="M150 200 C190 170 250 180 285 228 C255 210 220 205 190 214Z" fill="#fff" opacity=".9" filter="url(#foam)"/>
  <path d="M0 360 C80 330 160 380 300 340 L300 420 L0 420Z" fill="${c[1]}" opacity=".8"/>
  <path d="M0 380 C70 360 130 400 220 380 C260 372 285 360 300 362" stroke="${c[3]}" stroke-width="3" fill="none" opacity=".6" filter="url(#foam)"/>
  <rect y="150" width="300" height="140" filter="url(#spray)" opacity=".35"/>`,
});
add({
  id: 'lily', cat: 'photo', name: 'Hoa rum',
  pals: [{ c: ['#08080A', '#F4F2EE', '#C9C6BF', '#E8B43A', '#3C6B3A'], ink: '#FFFFFF' }, { c: ['#0C1F3F', '#F2F4FA', '#B8C3DA', '#F0C24B', '#3B6E58'], ink: '#FFFFFF' }, { c: ['#2B0F1A', '#FBE9EE', '#E0B5C2', '#F2B33D', '#4B6B3C'], ink: '#FFFFFF' }],
  render: (c) => `<defs>
  <linearGradient id="pt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[1]}"/><stop offset=".55" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient>
  <linearGradient id="pt2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[2]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>
  <radialGradient id="vg" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>
  <filter id="soft"><feGaussianBlur stdDeviation="1.2"/></filter></defs>
  <rect width="300" height="420" fill="${c[0]}"/>
  <path d="M150 420 C160 360 170 320 175 270" stroke="${c[4]}" stroke-width="9" fill="none" stroke-linecap="round"/>
  <path d="M175 270 C120 250 80 170 110 90 C150 110 250 70 310 40 C300 120 270 200 230 240 C210 262 192 272 175 270Z" fill="url(#pt)"/>
  <path d="M175 270 C150 230 150 170 190 120 C230 90 280 60 310 40 C280 110 250 190 175 270Z" fill="url(#pt2)" opacity=".85"/>
  <path d="M110 90 C140 100 175 98 210 86" stroke="${c[2]}" stroke-width="2" fill="none" opacity=".6" filter="url(#soft)"/>
  <path d="M168 250 C170 220 176 190 186 168" stroke="${c[3]}" stroke-width="9" stroke-linecap="round" fill="none"/>
  <rect width="300" height="420" fill="url(#vg)"/>`,
});
add({
  id: 'silk', cat: 'photo', name: 'Lụa bay',
  pals: [{ c: ['#5A0F14', '#E0453E', '#FF8A7A', '#FFD3C8'], ink: '#FFFFFF' }, { c: ['#06204F', '#1B5FE0', '#6FA8FF', '#D6E7FF'], ink: '#FFFFFF' }, { c: ['#2B1640', '#8C4BD1', '#C99CFF', '#F1E4FF'], ink: '#FFFFFF' }],
  render: (c, r) => {
    let s = `<defs><filter id="sb"><feGaussianBlur stdDeviation="7"/></filter><filter id="sb2"><feGaussianBlur stdDeviation="2"/></filter>${noiseOverlay(0.15)}</defs><rect width="300" height="420" fill="${c[0]}"/>`;
    for (let i = 0; i < 9; i++) {
      const y = 40 + i * 42 + r() * 20;
      const col = c[1 + (i % 3)];
      s += `<path d="M-40 ${f(y + 80)} C60 ${f(y - 60 - r() * 40)} 160 ${f(y + 120)} 340 ${f(y - 20)}" stroke="${col}" stroke-width="${f(24 + r() * 30)}" fill="none" opacity="${f(0.35 + r() * 0.35)}" filter="url(#${i % 2 ? 'sb' : 'sb2'})"/>`;
    }
    return s + noise;
  },
});
add({
  id: 'chrome', cat: 'photo', name: 'Kim loại uốn',
  pals: [{ c: ['#B9B3D9', '#9D96C6', '#FFFFFF', '#5E5A7A', '#2E2B3F'], ink: '#FFFFFF' }, { c: ['#C7D8EE', '#9FB6D8', '#FFFFFF', '#4F6688', '#1D2A40'], ink: '#FFFFFF' }, { c: ['#E9D7C6', '#CDB39A', '#FFFFFF', '#6E5A49', '#2E241C'], ink: '#FFFFFF' }],
  render: (c) => `<defs>
  <linearGradient id="bgc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>
  <linearGradient id="met" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c[4]}"/><stop offset=".2" stop-color="${c[2]}"/><stop offset=".35" stop-color="${c[3]}"/><stop offset=".5" stop-color="${c[2]}"/><stop offset=".7" stop-color="${c[4]}"/><stop offset=".85" stop-color="${c[2]}"/><stop offset="1" stop-color="${c[3]}"/></linearGradient>
  <filter id="cs"><feGaussianBlur stdDeviation="8"/></filter></defs>
  <rect width="300" height="420" fill="url(#bgc)"/>
  <path d="M230 40 C120 90 300 170 180 230 C80 280 220 330 120 420 L170 420 C260 340 120 290 220 240 C330 180 170 110 280 60Z" fill="#000" opacity=".25" filter="url(#cs)" transform="translate(14 14)"/>
  <path d="M230 40 C120 90 300 170 180 230 C80 280 220 330 120 420 L170 420 C260 340 120 290 220 240 C330 180 170 110 280 60Z" fill="url(#met)"/>
  <path d="M244 52 C160 96 300 168 196 228" stroke="#fff" stroke-width="3" fill="none" opacity=".8"/>`,
});
add({
  id: 'glass', cat: 'photo', name: 'Lớp kính',
  pals: [{ c: ['#0F5A3E', '#2F9A6E', '#9FE3C2', '#E6FFF4'], ink: '#FFFFFF' }, { c: ['#0B2E6B', '#2A6BD8', '#9CC7FF', '#EAF4FF'], ink: '#FFFFFF' }, { c: ['#3B2050', '#8B5CC4', '#D2B5FF', '#F7F0FF'], ink: '#FFFFFF' }],
  render: (c) => `<defs><linearGradient id="gb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[0]}"/></linearGradient>
  <linearGradient id="pn" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c[3]}" stop-opacity=".55"/><stop offset=".08" stop-color="${c[2]}" stop-opacity=".25"/><stop offset="1" stop-color="${c[2]}" stop-opacity=".08"/></linearGradient></defs>
  <rect width="300" height="420" fill="url(#gb)"/>
  <path d="M70 120 L190 80 L190 420 L70 420Z" fill="url(#pn)"/><path d="M150 170 L280 130 L280 420 L150 420Z" fill="url(#pn)"/>
  <path d="M30 240 L130 210 L130 420 L30 420Z" fill="url(#pn)"/><path d="M210 230 L320 200 L320 420 L210 420Z" fill="url(#pn)"/>
  <path d="M70 120 L70 420 M150 170 L150 420 M30 240 L30 420 M210 230 L210 420" stroke="${c[3]}" stroke-width="1.2" opacity=".7"/>
  <path d="M70 120 L190 80 M150 170 L280 130 M30 240 L130 210" stroke="${c[3]}" stroke-width="1" opacity=".5"/>`,
});
add({
  id: 'arch', cat: 'photo', name: 'Kiến trúc xoắn',
  pals: [{ c: ['#E6E6E4', '#9B9B98', '#4D4D4B', '#1D1D1C'], ink: '#FFFFFF' }, { c: ['#E9EEF6', '#9AAACC', '#4A5C82', '#18233D'], ink: '#FFFFFF' }, { c: ['#F2EADF', '#C2A98C', '#7A6048', '#2E2219'], ink: '#FFFFFF' }],
  render: (c) => {
    let s = `<defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[3]}"/><stop offset=".5" stop-color="${c[2]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>
    <radialGradient id="sky2" cx=".75" cy=".05" r=".5"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[0]}" stop-opacity="0"/></radialGradient>${noiseOverlay(0.2)}</defs>
    <rect width="300" height="420" fill="url(#ag)"/><rect width="300" height="420" fill="url(#sky2)"/>`;
    for (let i = 0; i < 14; i++) {
      const k = i / 14;
      s += `<path d="M${f(300 - k * 40)} ${f(60 + k * 30)} C${f(120 - k * 30)} ${f(140 + k * 20)} ${f(60 + k * 90)} ${f(280 + k * 10)} ${f(300)} ${f(330 + k * 40)}" stroke="${i % 3 === 0 ? c[0] : c[1]}" stroke-width="${i % 3 === 0 ? 5 : 1.4}" fill="none" opacity="${f(0.4 + k * 0.5)}"/>`;
    }
    s += `<rect x="232" y="246" width="3" height="10" fill="${c[3]}"/><circle cx="233.5" cy="244" r="2" fill="${c[3]}"/>`;
    return s + noise;
  },
});
add({
  id: 'dunes', cat: 'photo', name: 'Đồi cát',
  pals: [{ c: ['#F6D7B0', '#E7A66B', '#C9774A', '#8E4A2C'], ink: '#FFFFFF' }, { c: ['#C9D8F0', '#8BA6D6', '#5675B5', '#2B3F75'], ink: '#FFFFFF' }, { c: ['#F2D4D7', '#D9989E', '#B26670', '#6E3A44'], ink: '#FFFFFF' }],
  render: (c) => `<defs><linearGradient id="dg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>${noiseOverlay(0.25)}</defs>
  <rect width="300" height="420" fill="url(#dg)"/><circle cx="210" cy="150" r="34" fill="#fff" opacity=".55"/>
  <path d="M0 260 C80 220 150 250 220 230 C260 220 290 230 300 236 L300 420 L0 420Z" fill="${c[1]}"/>
  <path d="M0 300 C60 280 120 250 200 300 C240 325 280 320 300 310 L300 420 L0 420Z" fill="${c[2]}"/>
  <path d="M0 360 C90 330 140 380 210 350 C250 334 280 340 300 350 L300 420 L0 420Z" fill="${c[3]}"/>
  <path d="M0 300 C60 280 120 250 200 300" stroke="#fff" stroke-width="1.5" fill="none" opacity=".45"/>${noise}`,
});
add({
  id: 'aurora', cat: 'photo', name: 'Cực quang',
  pals: [{ c: ['#03122B', '#1BE3A0', '#3A7BFF', '#0B2A52'], ink: '#FFFFFF' }, { c: ['#14052B', '#FF5FA2', '#8A5CFF', '#2B0F52'], ink: '#FFFFFF' }, { c: ['#02161F', '#7CF0FF', '#2E9BFF', '#063A4F'], ink: '#FFFFFF' }],
  render: (c, r) => {
    let s = `<defs><filter id="ab"><feGaussianBlur stdDeviation="14"/></filter></defs><rect width="300" height="420" fill="${c[0]}"/>`;
    s += `<path d="M-20 200 C60 80 160 220 320 90" stroke="${c[1]}" stroke-width="60" fill="none" opacity=".55" filter="url(#ab)"/>`;
    s += `<path d="M-20 250 C90 150 180 260 320 160" stroke="${c[2]}" stroke-width="50" fill="none" opacity=".5" filter="url(#ab)"/>`;
    for (let i = 0; i < 70; i++) s += `<circle cx="${f(r() * 300)}" cy="${f(r() * 300)}" r="${f(r() * 1.2 + 0.2)}" fill="#fff" opacity="${f(r() * 0.8 + 0.2)}"/>`;
    s += `<path d="M0 340 L40 300 L70 330 L110 280 L150 330 L190 300 L230 340 L270 310 L300 330 L300 420 L0 420Z" fill="${c[3]}"/>`;
    s += `<path d="M0 370 L300 370 L300 420 L0 420Z" fill="${c[0]}"/>`;
    return s;
  },
});

/* ───────────── Art ───────────── */
add({
  id: 'bauhaus', cat: 'art', name: 'Bauhaus',
  pals: [{ c: ['#F1E8DA', '#EE6A2C', '#F39B5A', '#2A2522'], ink: '#191512' }, { c: ['#E9EEF7', '#1E5BE0', '#7FA8F2', '#151C2E'], ink: '#101624' }, { c: ['#F4EEDD', '#2D6A4F', '#E9C46A', '#1F1F1F'], ink: '#1F1F1F' }],
  render: (c) => `<defs>${noiseOverlay(0.18)}</defs><rect width="300" height="420" fill="${c[0]}"/>
  <rect x="200" width="100" height="420" fill="${c[2]}"/><path d="M300 150 A150 150 0 0 0 150 300 L300 300Z" fill="${c[1]}"/>
  <path d="M60 420 A90 90 0 0 1 150 330 L150 420Z" fill="${c[3]}"/><line x1="0" y1="300" x2="300" y2="300" stroke="${c[3]}" stroke-width="1.4"/>
  <line x1="150" y1="0" x2="150" y2="420" stroke="${c[3]}" stroke-width="1.4"/><line x1="200" y1="0" x2="200" y2="420" stroke="${c[3]}" stroke-width="1"/>${noise}`,
});
add({
  id: 'cutout', cat: 'art', name: 'Cắt giấy',
  pals: [{ c: ['#F4ECDD', '#1F4E9C', '#E2725B', '#F2C14E'], ink: '#1B2233' }, { c: ['#13294B', '#F6C7B6', '#E9A23B', '#7FB7BE'], ink: '#FFFFFF' }, { c: ['#EFE6F2', '#3E7C59', '#D1495B', '#2D3047'], ink: '#2D3047' }],
  render: (c) => `<defs>${noiseOverlay(0.2)}</defs><rect width="300" height="420" fill="${c[0]}"/>
  <path d="M40 300 C20 240 70 200 60 150 C50 100 100 80 120 120 C140 160 110 200 140 240 C170 280 150 330 100 340 C70 345 50 330 40 300Z" fill="${c[1]}"/>
  <path d="M190 230 C210 200 250 210 260 240 C275 280 250 320 220 330 C190 340 170 300 175 270 C178 255 182 242 190 230Z" fill="${c[2]}"/>
  <path d="M210 120 l12 26 28 2 -22 18 8 28 -26 -16 -26 16 8 -28 -22 -18 28 -2z" fill="${c[3]}"/>
  <path d="M120 360 C160 330 220 350 260 380" stroke="${c[1]}" stroke-width="10" fill="none" stroke-linecap="round"/>${noise}`,
});
add({
  id: 'watercolor', cat: 'art', name: 'Màu nước',
  pals: [{ c: ['#FAF7F1', '#7FA7D9', '#C9DCF2', '#F2B5A0'], ink: '#24324A' }, { c: ['#FBF8F2', '#E89BAF', '#F7D3DC', '#9CC5A1'], ink: '#4A2632' }, { c: ['#F7F6F0', '#86B6A2', '#CFE6DB', '#E8C07D'], ink: '#26423A' }],
  render: (c) => `<defs><filter id="wc" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="4" seed="8"/><feDisplacementMap in="SourceGraphic" scale="45"/><feGaussianBlur stdDeviation="3"/></filter>
  <filter id="pap"><feTurbulence type="fractalNoise" baseFrequency="0.5" numOctaves="3" seed="2"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .08 0"/></filter></defs>
  <rect width="300" height="420" fill="${c[0]}"/>
  <ellipse cx="120" cy="280" rx="120" ry="90" fill="${c[2]}" filter="url(#wc)" opacity=".9"/>
  <ellipse cx="190" cy="230" rx="90" ry="70" fill="${c[1]}" filter="url(#wc)" opacity=".75"/>
  <ellipse cx="90" cy="340" rx="70" ry="50" fill="${c[3]}" filter="url(#wc)" opacity=".6"/>
  <rect width="300" height="420" filter="url(#pap)"/>`,
});
add({
  id: 'deco', cat: 'art', name: 'Art Deco',
  pals: [{ c: ['#0F1E36', '#C9A45C', '#E6D3A3'], ink: '#E6D3A3' }, { c: ['#1C3B33', '#D4AF6A', '#F1E3BE'], ink: '#F1E3BE' }, { c: ['#F1E9DA', '#1E2A44', '#9C7B3C'], ink: '#1E2A44' }],
  render: (c) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    for (let i = 0; i < 9; i++) {
      const rr = 40 + i * 22;
      s += `<path d="M${150 - rr} 420 A${rr} ${rr} 0 0 1 ${150 + rr} 420" fill="none" stroke="${c[1]}" stroke-width="${i % 2 ? 1 : 2.5}"/>`;
    }
    for (let a = -80; a <= 80; a += 10) {
      const rad = (a * Math.PI) / 180;
      s += `<line x1="150" y1="420" x2="${f(150 + Math.sin(rad) * 240)}" y2="${f(420 - Math.cos(rad) * 240)}" stroke="${c[2]}" stroke-width=".7" opacity=".5"/>`;
    }
    s += `<rect x="16" y="16" width="268" height="388" fill="none" stroke="${c[1]}" stroke-width="1.5"/><rect x="22" y="22" width="256" height="376" fill="none" stroke="${c[1]}" stroke-width=".7"/>`;
    return s;
  },
});
add({
  id: 'terrazzo', cat: 'art', name: 'Terrazzo',
  pals: [{ c: ['#F2EEE7', '#E36C4B', '#2F5D8C', '#E9B949', '#9DB4A0'], ink: '#2A2622' }, { c: ['#1E2533', '#F5A97F', '#8FB8DE', '#F2D06B', '#E2E2E2'], ink: '#FFFFFF' }, { c: ['#EAF0F2', '#4D7C8A', '#E07A5F', '#3D405B', '#F2CC8F'], ink: '#2B2E44' }],
  render: (c, r) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    for (let i = 0; i < 70; i++) {
      const x = r() * 300, y = r() * 420, sz = 3 + r() * 14, col = c[1 + Math.floor(r() * 4)];
      const pts = Array.from({ length: 5 }, (_, k) => {
        const a = (k / 5) * Math.PI * 2 + r();
        const d = sz * (0.5 + r() * 0.6);
        return `${f(x + Math.cos(a) * d)},${f(y + Math.sin(a) * d)}`;
      }).join(' ');
      s += `<polygon points="${pts}" fill="${col}" opacity=".9"/>`;
    }
    return s;
  },
});
add({
  id: 'halftone', cat: 'art', name: 'In lưới',
  pals: [{ c: ['#F3EFE6', '#FF4F6D', '#1F3FBF'], ink: '#1A1A1A' }, { c: ['#0E1A3B', '#2FD1C5', '#FFC857'], ink: '#FFFFFF' }, { c: ['#FFF6E8', '#FF7A00', '#3B2E8A'], ink: '#2A2140' }],
  render: (c) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    for (let y = 8; y < 420; y += 12) for (let x = 8; x < 300; x += 12) {
      const d = Math.hypot(x - 170, y - 230);
      const rr = Math.max(0, 5.5 - d / 30);
      if (rr > 0.3) s += `<circle cx="${x}" cy="${y}" r="${f(rr)}" fill="${c[1]}"/>`;
      const d2 = Math.hypot(x - 90, y - 330);
      const r2 = Math.max(0, 4.5 - d2 / 26);
      if (r2 > 0.3) s += `<circle cx="${x + 4}" cy="${y + 4}" r="${f(r2)}" fill="${c[2]}" style="mix-blend-mode:multiply"/>`;
    }
    return s;
  },
});

/* ───────────── Nature ───────────── */
function fern(cx: number, cy: number, len: number, ang: number, col: string, depth: number): string {
  // pinnate leaf: rachis + leaflets, recursive for sub-leaflets
  let s = '';
  const steps = 22;
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = ang + Math.sin(t * 1.4) * 0.35;
    const x = cx + Math.cos(a) * len * t;
    const y = cy + Math.sin(a) * len * t;
    pts.push([x, y]);
  }
  s += `<path d="M${pts.map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')}" stroke="${col}" stroke-width="${depth === 0 ? 2.4 : 1}" fill="none" stroke-linecap="round"/>`;
  for (let i = 2; i < steps; i++) {
    const t = i / steps;
    const [x, y] = pts[i];
    const l = len * 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - t * 0.6);
    const a = ang + Math.sin(t * 1.4) * 0.35;
    for (const side of [-1, 1]) {
      const la = a + side * 1.05;
      if (depth < 1 && l > 14) s += fern(x, y, l, la, col, depth + 1);
      else {
        const ex = x + Math.cos(la) * l, ey = y + Math.sin(la) * l;
        const nx = Math.cos(la + Math.PI / 2) * l * 0.18, ny = Math.sin(la + Math.PI / 2) * l * 0.18;
        s += `<path d="M${f(x)} ${f(y)} Q${f((x + ex) / 2 + nx)} ${f((y + ey) / 2 + ny)} ${f(ex)} ${f(ey)} Q${f((x + ex) / 2 - nx)} ${f((y + ey) / 2 - ny)} ${f(x)} ${f(y)}Z" fill="${col}"/>`;
      }
    }
  }
  return s;
}
add({
  id: 'fern', cat: 'nature', name: 'Dương xỉ cyanotype',
  pals: [{ c: ['#123E86', '#1B4F9F', '#E8F0FA'], ink: '#FFFFFF' }, { c: ['#1F3B2E', '#2D5240', '#E7F0E2'], ink: '#FFFFFF' }, { c: ['#EDE6D8', '#E2D8C5', '#3C5A86'], ink: '#24324A' }],
  render: (c) => `<defs><radialGradient id="fg" cx=".5" cy=".4" r=".8"><stop offset="0" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[0]}"/></radialGradient>${noiseOverlay(0.22)}</defs>
  <rect width="300" height="420" fill="url(#fg)"/><g opacity=".92">${fern(150, 420, 380, -1.35, c[2], 0)}</g>${noise}`,
});
add({
  id: 'petal', cat: 'nature', name: 'Cánh hoa',
  pals: [{ c: ['#FBE3E8', '#F4B8C6', '#E98AA3', '#FFFFFF'], ink: '#6B2238' }, { c: ['#E6EEFF', '#B8CBF4', '#7F9EE3', '#FFFFFF'], ink: '#1E2F63' }, { c: ['#FFF1DE', '#F8CFA0', '#EE9F62', '#FFFFFF'], ink: '#6A3A14' }],
  render: (c) => {
    let s = `<defs><linearGradient id="pg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[3]}" stop-opacity=".7"/><stop offset="1" stop-color="${c[2]}"/></linearGradient><filter id="pb"><feGaussianBlur stdDeviation=".6"/></filter></defs><rect width="300" height="420" fill="${c[0]}"/>`;
    const petal = (x: number, y: number, rot: number, sc: number, op: number) => {
      let p = `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${sc})" opacity="${op}"><path d="M0 0 C-90 -60 -110 -220 0 -300 C110 -220 90 -60 0 0Z" fill="url(#pg1)"/>`;
      for (let k = -4; k <= 4; k++) p += `<path d="M0 0 Q${k * 14} -150 ${k * 22} -270" stroke="${c[3]}" stroke-width=".8" fill="none" opacity=".5" filter="url(#pb)"/>`;
      return p + '</g>';
    };
    s += petal(80, 460, -25, 1.1, 0.75) + petal(250, 470, 20, 1.2, 0.85) + petal(160, 520, 0, 1.4, 0.95);
    return s;
  },
});
add({
  id: 'eucalyptus', cat: 'nature', name: 'Cành bạch đàn',
  pals: [{ c: ['#EEF1EA', '#7C9A86', '#A8C0AE', '#4E6B58'], ink: '#26372C' }, { c: ['#1F2D2A', '#8FB3A0', '#C3DACB', '#5A7D6A'], ink: '#EAF2EC' }, { c: ['#F6EEE6', '#C9A28C', '#E2C6B4', '#8B6450'], ink: '#4A3428' }],
  render: (c, r) => {
    let s = `<defs>${noiseOverlay(0.15)}</defs><rect width="300" height="420" fill="${c[0]}"/>`;
    s += `<path d="M60 420 C110 330 150 250 230 120" stroke="${c[3]}" stroke-width="2.4" fill="none"/>`;
    for (let i = 0; i < 12; i++) {
      const t = i / 12;
      const x = 60 + (230 - 60) * t + Math.sin(t * 3) * 10, y = 420 - 300 * t;
      const side = i % 2 ? 1 : -1;
      const rr = 18 - t * 7 + r() * 3;
      s += `<ellipse cx="${f(x + side * rr)}" cy="${f(y)}" rx="${f(rr)}" ry="${f(rr * 0.8)}" fill="${i % 3 ? c[1] : c[2]}" opacity=".9"/>`;
    }
    return s + noise;
  },
});
add({
  id: 'lemon', cat: 'nature', name: 'Cành chanh',
  pals: [{ c: ['#F6F2E6', '#F2C932', '#4E7A3A', '#8BAA6A'], ink: '#2F3A1E' }, { c: ['#1D3557', '#F4D35E', '#5B9A63', '#A6C48A'], ink: '#FFFFFF' }, { c: ['#E9F2F4', '#F5B841', '#2F6F5E', '#7DB39E'], ink: '#1E3E35' }],
  render: (c) => `<defs><radialGradient id="lm" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".4" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[1]}"/></radialGradient>${noiseOverlay(0.15)}</defs>
  <rect width="300" height="420" fill="${c[0]}"/>
  <path d="M300 40 C230 70 190 110 150 190" stroke="${c[2]}" stroke-width="3" fill="none"/>
  <path d="M260 60 C240 30 200 30 190 50 C215 62 240 66 260 60Z" fill="${c[3]}"/><path d="M220 90 C230 120 210 150 190 150 C190 125 200 105 220 90Z" fill="${c[2]}"/>
  <path d="M185 130 C150 120 130 135 128 150 C150 155 170 148 185 130Z" fill="${c[3]}"/>
  <ellipse cx="160" cy="215" rx="30" ry="24" fill="url(#lm)" transform="rotate(-20 160 215)"/><ellipse cx="205" cy="190" rx="26" ry="21" fill="url(#lm)" transform="rotate(15 205 190)"/>${noise}`,
});
add({
  id: 'meadow', cat: 'nature', name: 'Đồng hoa',
  pals: [{ c: ['#EAF2F7', '#6C9A5B', '#F2A541', '#E86A92', '#FFFFFF'], ink: '#203040' }, { c: ['#14233A', '#3F6E4E', '#F5C26B', '#F08AA6', '#E8E8FF'], ink: '#FFFFFF' }, { c: ['#FFF4E6', '#7BA05B', '#D1495B', '#EDAE49', '#FFFFFF'], ink: '#3A2A1A' }],
  render: (c, r) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    for (let i = 0; i < 46; i++) {
      const x = r() * 300, h = 120 + r() * 160, bend = (r() - 0.5) * 40;
      s += `<path d="M${f(x)} 420 Q${f(x + bend)} ${f(420 - h / 2)} ${f(x + bend * 1.4)} ${f(420 - h)}" stroke="${c[1]}" stroke-width="1.2" fill="none"/>`;
      if (r() > 0.35) {
        const col = c[2 + Math.floor(r() * 3)], cx = x + bend * 1.4, cy = 420 - h;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          s += `<circle cx="${f(cx + Math.cos(a) * 4)}" cy="${f(cy + Math.sin(a) * 4)}" r="3.4" fill="${col}"/>`;
        }
        s += `<circle cx="${f(cx)}" cy="${f(cy)}" r="2" fill="${c[2]}"/>`;
      }
    }
    return s;
  },
});

/* ───────────── Geometric ───────────── */
add({
  id: 'rings', cat: 'geometric', name: 'Vòng tròn đồng tâm',
  pals: [{ c: ['#0E2F73', '#5B8DEF'], ink: '#FFFFFF' }, { c: ['#F4EFE6', '#C4553B'], ink: '#2E1D17' }, { c: ['#163A30', '#9ED9B7'], ink: '#FFFFFF' }],
  render: (c) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    for (let i = 1; i < 22; i++) s += `<circle cx="300" cy="420" r="${i * 22}" fill="none" stroke="${c[1]}" stroke-width="${i % 4 ? 1 : 3}" opacity=".8"/>`;
    return s;
  },
});
add({
  id: 'triangles', cat: 'geometric', name: 'Tam giác',
  pals: [{ c: ['#F5F3EE', '#1E4FC2', '#8FB0F2', '#0B1E4A'], ink: '#0B1E4A' }, { c: ['#20232B', '#E9A23B', '#F2D08A', '#E8E8E8'], ink: '#FFFFFF' }, { c: ['#F1E7E4', '#B2453E', '#E3A89C', '#3A2A2A'], ink: '#3A2A2A' }],
  render: (c, r) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    const sz = 50;
    for (let y = 0; y < 420; y += sz) for (let x = 0; x < 300; x += sz) {
      const v = r();
      if (v < 0.35) continue;
      const col = c[1 + Math.floor(r() * 3)];
      const flip = r() > 0.5;
      s += flip ? `<path d="M${x} ${y}h${sz}v${sz}z" fill="${col}"/>` : `<path d="M${x} ${y + sz}h${sz}L${x} ${y}z" fill="${col}"/>`;
    }
    return s;
  },
});
add({
  id: 'hex', cat: 'geometric', name: 'Lục giác',
  pals: [{ c: ['#0D2654', '#3C6FD6', '#A9DEFF'], ink: '#FFFFFF' }, { c: ['#FFF8EC', '#E9B44C', '#9B2915'], ink: '#4A1E10' }, { c: ['#EAF4EF', '#5DA58A', '#1E4D3B'], ink: '#1E4D3B' }],
  render: (c) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    const R = 20, w = Math.sqrt(3) * R;
    for (let row = 0; row < 16; row++) for (let col = 0; col < 10; col++) {
      const cx = col * w + (row % 2 ? w / 2 : 0), cy = row * R * 1.5;
      const d = Math.hypot(cx - 220, cy - 300);
      const op = Math.max(0.12, 1 - d / 260);
      const pts = Array.from({ length: 6 }, (_, k) => `${f(cx + Math.cos((k * Math.PI) / 3 + Math.PI / 6) * (R - 2))},${f(cy + Math.sin((k * Math.PI) / 3 + Math.PI / 6) * (R - 2))}`).join(' ');
      s += `<polygon points="${pts}" fill="${d < 90 ? c[1] : 'none'}" stroke="${c[2]}" stroke-width="1" opacity="${f(op)}"/>`;
    }
    return s;
  },
});
add({
  id: 'memphis', cat: 'geometric', name: 'Memphis',
  pals: [{ c: ['#FFF3E2', '#FF6B6B', '#4D96FF', '#FFD93D', '#1A1A1A'], ink: '#1A1A1A' }, { c: ['#1B1F3B', '#FF8FAB', '#7BDFF2', '#F7D488', '#FFFFFF'], ink: '#FFFFFF' }, { c: ['#EEF5FF', '#2EC4B6', '#FF9F1C', '#E71D36', '#011627'], ink: '#011627' }],
  render: (c, r) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    for (let i = 0; i < 26; i++) {
      const x = r() * 300, y = r() * 420, col = c[1 + Math.floor(r() * 4)], k = Math.floor(r() * 4);
      if (k === 0) s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(6 + r() * 12)}" fill="${col}"/>`;
      else if (k === 1) s += `<path d="M${f(x)} ${f(y)} q10 -12 20 0 t20 0 t20 0" stroke="${col}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
      else if (k === 2) s += `<path d="M${f(x)} ${f(y)} l14 -24 l14 24z" fill="none" stroke="${col}" stroke-width="3.5"/>`;
      else s += `<rect x="${f(x)}" y="${f(y)}" width="18" height="18" fill="${col}" transform="rotate(${f(r() * 90)} ${f(x + 9)} ${f(y + 9)})"/>`;
    }
    return s;
  },
});
add({
  id: 'cubes', cat: 'geometric', name: 'Khối lập phương',
  pals: [{ c: ['#1E3A8A', '#3B82F6', '#93C5FD'], ink: '#FFFFFF' }, { c: ['#57534E', '#A8A29E', '#E7E5E4'], ink: '#FFFFFF' }, { c: ['#7C2D12', '#EA580C', '#FDBA74'], ink: '#FFFFFF' }],
  render: (c) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    const a = 22, h = a * Math.sqrt(3) / 2;
    for (let row = -1; row < 15; row++) for (let col = -1; col < 9; col++) {
      const x = col * h * 2 + (row % 2 ? h : 0), y = row * a * 1.5;
      s += `<path d="M${f(x)} ${f(y)} l${f(h)} ${a / 2} l${f(-h)} ${a / 2} l${f(-h)} ${-a / 2}z" fill="${c[2]}"/>`;
      s += `<path d="M${f(x - h)} ${f(y + a / 2)} l${f(h)} ${a / 2} v${a} l${f(-h)} ${-a / 2}z" fill="${c[1]}"/>`;
      s += `<path d="M${f(x)} ${f(y + a)} l${f(h)} ${-a / 2} v${a} l${f(-h)} ${a / 2}z" fill="${c[0]}"/>`;
    }
    return s;
  },
});

/* ───────────── Abstract ───────────── */
add({
  id: 'orb', cat: 'abstract', name: 'Quả cầu sáng',
  pals: [{ c: ['#07236A', '#0748BC', '#076DD2', '#A9DEFF'], ink: '#FFFFFF' }, { c: ['#2A0C3B', '#7A1FA2', '#F06292', '#FFD1E0'], ink: '#FFFFFF' }, { c: ['#0B2B26', '#1B7F6A', '#5FE3B5', '#E2FFF5'], ink: '#FFFFFF' }],
  render: (c) => `<defs><radialGradient id="ob" cx=".4" cy=".35" r=".6"><stop offset="0" stop-color="${c[3]}"/><stop offset=".35" stop-color="${c[2]}"/><stop offset="1" stop-color="${c[1]}" stop-opacity="0"/></radialGradient><filter id="obb"><feGaussianBlur stdDeviation="20"/></filter>${noiseOverlay(0.2)}</defs>
  <rect width="300" height="420" fill="${c[0]}"/><circle cx="170" cy="250" r="150" fill="url(#ob)" filter="url(#obb)"/><circle cx="90" cy="120" r="60" fill="${c[2]}" opacity=".5" filter="url(#obb)"/>${noise}`,
});
add({
  id: 'marble', cat: 'abstract', name: 'Đá cẩm thạch',
  pals: [{ c: ['#0E4D3A', '#1F7A5C', '#D9B45A'], ink: '#FFFFFF' }, { c: ['#EEEDEA', '#C9C6C0', '#B08D57'], ink: '#2E2A24' }, { c: ['#14213D', '#2C3E66', '#E0C27A'], ink: '#FFFFFF' }],
  render: (c) => `<defs><filter id="mb" x="0" y="0" width="100%" height="100%"><feTurbulence type="turbulence" baseFrequency="0.012 0.03" numOctaves="5" seed="21" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3 1.6"/><feComposite in2="SourceGraphic" operator="in"/></filter>
  <filter id="vein"><feTurbulence type="turbulence" baseFrequency="0.01 0.02" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="60"/></filter></defs>
  <rect width="300" height="420" fill="${c[0]}"/><rect width="300" height="420" fill="${c[1]}" filter="url(#mb)" opacity=".85"/>
  <g filter="url(#vein)" stroke="${c[2]}" fill="none" stroke-width="2"><path d="M-10 80 L120 160 L180 140 L320 260"/><path d="M-10 300 L90 260 L170 330 L320 300"/><path d="M120 160 L140 230 L100 270" stroke-width="1"/></g>`,
});
add({
  id: 'blobs', cat: 'abstract', name: 'Hình hữu cơ',
  pals: [{ c: ['#F7F0E8', '#F2A07B', '#8FB9A8', '#2F4858'], ink: '#2F4858' }, { c: ['#0F172A', '#38BDF8', '#A78BFA', '#F472B6'], ink: '#FFFFFF' }, { c: ['#EDF2FB', '#ABC4FF', '#FFC6FF', '#3A0CA3'], ink: '#3A0CA3' }],
  render: (c) => `<rect width="300" height="420" fill="${c[0]}"/>
  <path d="M-30 120 C40 40 160 70 170 150 C180 230 80 250 40 300 C0 350 -60 260 -30 120Z" fill="${c[1]}"/>
  <path d="M180 220 C240 180 330 220 320 300 C310 380 230 400 190 360 C150 320 130 250 180 220Z" fill="${c[2]}"/>
  <path d="M80 330 C120 310 160 340 150 380 C140 420 70 430 60 395 C52 368 60 342 80 330Z" fill="${c[3]}"/>`,
});
add({
  id: 'topo', cat: 'abstract', name: 'Đường đồng mức',
  pals: [{ c: ['#F3F0EA', '#5B6B7A'], ink: '#26313C' }, { c: ['#0B2447', '#5A8DEE'], ink: '#FFFFFF' }, { c: ['#203A2E', '#9CC9A5'], ink: '#FFFFFF' }],
  render: (c) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    for (let k = 1; k < 18; k++) {
      let d = '';
      for (let a = 0; a <= 64; a++) {
        const t = (a / 64) * Math.PI * 2;
        const rr = k * 13 * (1 + 0.18 * Math.sin(3 * t + k * 0.3) + 0.08 * Math.cos(5 * t - k * 0.2));
        d += `${a ? 'L' : 'M'}${f(170 + Math.cos(t) * rr)} ${f(230 + Math.sin(t) * rr * 1.1)}`;
      }
      s += `<path d="${d}Z" fill="none" stroke="${c[1]}" stroke-width="${k % 5 ? 0.9 : 1.8}" opacity=".85"/>`;
    }
    return s;
  },
});

/* ───────────── Astronomy ───────────── */
add({
  id: 'constellation', cat: 'astronomy', name: 'Bản đồ sao',
  pals: [{ c: ['#0C1A3A', '#E8C873', '#3A4F86'], ink: '#F5E9C8' }, { c: ['#101418', '#C9D6FF', '#2E3A4D'], ink: '#FFFFFF' }, { c: ['#1E1033', '#FFB86B', '#4A2F70'], ink: '#FFE9CC' }],
  render: (c, r) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    for (let i = 1; i < 6; i++) s += `<circle cx="150" cy="420" r="${i * 70}" fill="none" stroke="${c[2]}" stroke-width=".8"/>`;
    for (let a = 0; a < 12; a++) s += `<line x1="150" y1="420" x2="${f(150 + Math.cos(Math.PI + (a * Math.PI) / 11) * 400)}" y2="${f(420 + Math.sin(Math.PI + (a * Math.PI) / 11) * 400)}" stroke="${c[2]}" stroke-width=".6"/>`;
    for (let i = 0; i < 120; i++) s += `<circle cx="${f(r() * 300)}" cy="${f(r() * 420)}" r="${f(r() * 1.1 + 0.2)}" fill="${c[1]}" opacity="${f(0.4 + r() * 0.6)}"/>`;
    const stars: [number, number][] = [[60, 120], [95, 95], [130, 110], [150, 150], [190, 140], [220, 175], [205, 215]];
    s += `<polyline points="${stars.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${c[1]}" stroke-width=".8" opacity=".8"/>`;
    for (const [x, y] of stars) s += `<circle cx="${x}" cy="${y}" r="2.3" fill="${c[1]}"/>`;
    s += `<path d="M210 60 a16 16 0 1 0 14 24 a12 12 0 1 1 -14 -24z" fill="${c[1]}"/>`;
    s += `<g transform="translate(200 330)" fill="${c[1]}"><path d="M0 -26 L3 -3 L26 0 L3 3 L0 26 L-3 3 L-26 0 L-3 -3Z"/></g>`;
    return s;
  },
});
add({
  id: 'moons', cat: 'astronomy', name: 'Tuần trăng',
  pals: [{ c: ['#0F1A2E', '#E9E4D4', '#26344F'], ink: '#E9E4D4' }, { c: ['#F2EFE8', '#1E2A44', '#D8D2C4'], ink: '#1E2A44' }, { c: ['#2A1B3D', '#F4D9A8', '#44305E'], ink: '#F4D9A8' }],
  render: (c) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    const phases = 7;
    for (let i = 0; i < phases; i++) {
      const y = 70 + i * 46, x = 150, R = 16;
      const k = (i / (phases - 1)) * 2 - 1;
      s += `<circle cx="${x}" cy="${y}" r="${R}" fill="${c[2]}"/>`;
      s += `<path d="M${x} ${y - R} A${R} ${R} 0 0 ${k < 0 ? 0 : 1} ${x} ${y + R} A${f(Math.abs(k) * R)} ${R} 0 0 ${k < 0 ? 1 : 0} ${x} ${y - R}Z" fill="${c[1]}"/>`;
    }
    s += `<line x1="150" y1="40" x2="150" y2="54" stroke="${c[1]}" opacity=".5"/><line x1="150" y1="366" x2="150" y2="390" stroke="${c[1]}" opacity=".5"/>`;
    return s;
  },
});
add({
  id: 'galaxy', cat: 'astronomy', name: 'Thiên hà xoắn',
  pals: [{ c: ['#050816', '#6EA8FF', '#F3C1FF'], ink: '#FFFFFF' }, { c: ['#0A0A12', '#FFC98B', '#FF7A7A'], ink: '#FFFFFF' }, { c: ['#02101A', '#7CF6E3', '#B4C8FF'], ink: '#FFFFFF' }],
  render: (c, r) => {
    let s = `<defs><radialGradient id="core"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="${c[2]}" stop-opacity=".7"/><stop offset="1" stop-color="${c[0]}" stop-opacity="0"/></radialGradient></defs><rect width="300" height="420" fill="${c[0]}"/>`;
    for (let i = 0; i < 900; i++) {
      const arm = i % 2, t = r() * 5, ang = t * 1.2 + arm * Math.PI + (r() - 0.5) * 0.6;
      const rad = t * 26 + r() * 10;
      s += `<circle cx="${f(150 + Math.cos(ang) * rad)}" cy="${f(220 + Math.sin(ang) * rad * 0.6)}" r="${f(r() * 0.9 + 0.2)}" fill="${r() > 0.5 ? c[1] : c[2]}" opacity="${f(0.3 + r() * 0.7)}"/>`;
    }
    return s + `<circle cx="150" cy="220" r="60" fill="url(#core)"/>`;
  },
});
add({
  id: 'planet', cat: 'astronomy', name: 'Hành tinh vành đai',
  pals: [{ c: ['#0B1026', '#E8B77A', '#B0703C', '#F7E1C1'], ink: '#FFFFFF' }, { c: ['#08162B', '#7FB2FF', '#3B6BC4', '#E1EDFF'], ink: '#FFFFFF' }, { c: ['#F3EEE6', '#D96C4E', '#8C3B28', '#FFE0CC'], ink: '#3A1F17' }],
  render: (c, r) => {
    let s = `<defs><linearGradient id="pl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[3]}"/><stop offset=".5" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient></defs><rect width="300" height="420" fill="${c[0]}"/>`;
    for (let i = 0; i < 60; i++) s += `<circle cx="${f(r() * 300)}" cy="${f(r() * 420)}" r="${f(r() + 0.2)}" fill="${c[3]}" opacity="${f(r())}"/>`;
    s += `<ellipse cx="150" cy="250" rx="120" ry="26" fill="none" stroke="${c[3]}" stroke-width="6" opacity=".55" transform="rotate(-16 150 250)"/>`;
    s += `<circle cx="150" cy="250" r="62" fill="url(#pl)"/>`;
    s += `<path d="M38 270 A120 26 0 0 0 262 230" fill="none" stroke="${c[3]}" stroke-width="6" opacity=".8" transform="rotate(-16 150 250)"/>`;
    return s;
  },
});

/* ───────────── Korean ───────────── */
add({
  id: 'dancheong', cat: 'korean', name: 'Dancheong',
  pals: [{ c: ['#1F5E57', '#C9322E', '#F2C14E', '#2D4E9A', '#F4EDE0'], ink: '#F4EDE0' }, { c: ['#F4EDE0', '#1F5E57', '#C9322E', '#2D4E9A', '#1E1E1E'], ink: '#1E1E1E' }, { c: ['#2D2A4A', '#E07A5F', '#F2CC8F', '#81B29A', '#F4F1DE'], ink: '#F4F1DE' }],
  render: (c) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    for (let y = 250; y < 420; y += 60) for (let x = 0; x <= 300; x += 60) {
      for (let k = 4; k > 0; k--) {
        const col = [c[4], c[1], c[2], c[3]][k - 1];
        s += `<circle cx="${x}" cy="${y}" r="${k * 7}" fill="${col}"/>`;
      }
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        s += `<ellipse cx="${f(x + Math.cos(a) * 24)}" cy="${f(y + Math.sin(a) * 24)}" rx="5" ry="3" fill="${c[4]}" transform="rotate(${f((a * 180) / Math.PI)} ${f(x + Math.cos(a) * 24)} ${f(y + Math.sin(a) * 24)})"/>`;
      }
    }
    s += `<rect y="236" width="300" height="6" fill="${c[2]}"/><rect y="228" width="300" height="4" fill="${c[1]}"/>`;
    return s;
  },
});
add({
  id: 'saekdong', cat: 'korean', name: 'Saekdong',
  pals: [{ c: ['#F4EEE2', '#D7263D', '#F46036', '#F9C80E', '#1B998B', '#2E294E', '#F7A1C4'], ink: '#2E294E' }, { c: ['#1D1D2C', '#E56B6F', '#EAAC8B', '#F6E7B4', '#6D9F71', '#5B7DB1', '#B56576'], ink: '#FFFFFF' }, { c: ['#FBF7F0', '#E6A0A9', '#F3C6A5', '#F5E6A8', '#A8D5BA', '#A0C4E8', '#C7B1E3'], ink: '#3B3355' }],
  render: (c) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    const cols = c.slice(1);
    const bw = 300 / cols.length;
    cols.forEach((col, i) => (s += `<rect x="${f(i * bw)}" y="250" width="${f(bw + 0.5)}" height="170" fill="${col}"/>`));
    return s;
  },
});
add({
  id: 'bojagi', cat: 'korean', name: 'Bojagi',
  pals: [{ c: ['#EFE6D6', '#C9D7E8', '#F2C9C0', '#D8E4C8', '#F3DFA2', '#B9A7D4', '#8C7B6B'], ink: '#3A3028' }, { c: ['#2C3E50', '#5D7FA3', '#A3BFD9', '#7DA88C', '#C47A6C', '#E8D5A9', '#F2EEE5'], ink: '#FFFFFF' }, { c: ['#F7F1EA', '#E8B4BC', '#D5E1DF', '#F4D6A0', '#A9C5A0', '#C3B1E1', '#7A6A5A'], ink: '#3A3028' }],
  render: (c, r) => {
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    const rects: [number, number, number, number][] = [[0, 0, 300, 420]];
    for (let i = 0; i < 14; i++) {
      rects.sort((a, b) => b[2] * b[3] - a[2] * a[3]);
      const [x, y, w, h] = rects.shift()!;
      if (w > h) { const cut = w * (0.3 + r() * 0.4); rects.push([x, y, cut, h], [x + cut, y, w - cut, h]); }
      else { const cut = h * (0.3 + r() * 0.4); rects.push([x, y, w, cut], [x, y + cut, w, h - cut]); }
    }
    rects.forEach(([x, y, w, h], i) => {
      s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${c[1 + (i % 5)]}" opacity=".85" stroke="${c[6]}" stroke-width="1.6"/>`;
    });
    return s;
  },
});
add({
  id: 'moonjar', cat: 'korean', name: 'Bình trăng',
  pals: [{ c: ['#E9E1D3', '#FBF8F2', '#D8CDBA', '#B9AC96'], ink: '#4A4034' }, { c: ['#1E2A3A', '#F3EFE7', '#CFC6B6', '#8E8574'], ink: '#F3EFE7' }, { c: ['#C9D6DF', '#FAFAF7', '#D6D3CA', '#9FA4A6'], ink: '#2F3B45' }],
  render: (c) => `<defs><radialGradient id="mj" cx=".38" cy=".35" r=".7"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></radialGradient><filter id="mjs"><feGaussianBlur stdDeviation="8"/></filter>${noiseOverlay(0.18)}</defs>
  <rect width="300" height="420" fill="${c[0]}"/><ellipse cx="150" cy="352" rx="70" ry="10" fill="${c[3]}" opacity=".5" filter="url(#mjs)"/>
  <path d="M128 170 L172 170 L170 180 C230 190 250 240 245 280 C240 320 205 350 168 352 L132 352 C95 350 60 320 55 280 C50 240 70 190 130 180Z" fill="url(#mj)"/>
  <path d="M60 270 C110 262 190 262 240 270" stroke="${c[2]}" stroke-width="1" fill="none" opacity=".6"/>${noise}`,
});
add({
  id: 'plum', cat: 'korean', name: 'Hoa mai trên giấy hanji',
  pals: [{ c: ['#F2EBDD', '#3A2E26', '#D9485F', '#F7C6CF'], ink: '#3A2E26' }, { c: ['#EEF0EA', '#2D3436', '#4D6CD6', '#C7D3FF'], ink: '#2D3436' }, { c: ['#20262E', '#C9B79C', '#F28AA0', '#FFD9E1'], ink: '#F0E6D6' }],
  render: (c, r) => {
    let s = `<defs><filter id="hj"><feTurbulence type="fractalNoise" baseFrequency="0.04 0.5" numOctaves="3" seed="12"/><feColorMatrix values="0 0 0 0 0.4  0 0 0 0 0.35  0 0 0 0 0.3  0 0 0 .12 0"/></filter></defs>
    <rect width="300" height="420" fill="${c[0]}"/><rect width="300" height="420" filter="url(#hj)"/>
    <path d="M300 300 C250 290 220 250 190 240 C160 230 140 200 120 160 M190 240 C185 210 200 190 210 170 M220 262 C230 300 260 330 270 360" stroke="${c[1]}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M120 160 C105 140 100 120 102 100" stroke="${c[1]}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    const blooms: [number, number][] = [[120, 158], [104, 110], [210, 170], [195, 228], [250, 285], [268, 350], [160, 205]];
    for (const [x, y] of blooms) {
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + r();
        s += `<circle cx="${f(x + Math.cos(a) * 6)}" cy="${f(y + Math.sin(a) * 6)}" r="5.5" fill="${c[2]}" opacity=".9"/>`;
      }
      s += `<circle cx="${x}" cy="${y}" r="2.5" fill="${c[3]}"/>`;
    }
    return s;
  },
});
add({
  id: 'cloud', cat: 'korean', name: 'Mây cát tường',
  pals: [{ c: ['#18325E', '#E8D7A8', '#2A4A85'], ink: '#E8D7A8' }, { c: ['#F3ECE0', '#B5413A', '#E7D8C4'], ink: '#5A1E1A' }, { c: ['#24453D', '#E6E1C5', '#2F5A50'], ink: '#E6E1C5' }],
  render: (c) => {
    const cloud = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${c[1]}" stroke-width="${2.4 / s}" stroke-linecap="round">
    <path d="M0 0 C-10 -18 10 -30 22 -20 C26 -38 52 -40 58 -22 C70 -32 90 -22 84 -6 C96 -2 96 14 82 16 L-2 16 C-16 14 -14 2 0 0Z" fill="${c[2]}"/>
    <path d="M22 -20 C20 -8 30 -2 38 -8 C44 -14 38 -22 32 -18"/><path d="M58 -22 C56 -12 64 -6 70 -10"/><path d="M84 30 C100 30 110 44 100 54 C92 60 82 52 88 46"/></g>`;
    return `<rect width="300" height="420" fill="${c[0]}"/>${cloud(40, 280, 1.2)}${cloud(150, 340, 1)}${cloud(170, 220, 0.8)}${cloud(20, 380, 0.7)}`;
  },
});
add({
  id: 'hangul', cat: 'korean', name: 'Chữ Hangul',
  pals: [{ c: ['#F5F1E8', '#1F3A93', '#D94B3D'], ink: '#14204A' }, { c: ['#111827', '#93C5FD', '#FCA5A5'], ink: '#FFFFFF' }, { c: ['#ECF3EE', '#2F6B4F', '#E3A33B'], ink: '#1D3B2C' }],
  render: (c) => {
    const letters = 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ';
    let s = `<rect width="300" height="420" fill="${c[0]}"/>`;
    [...letters].forEach((ch, i) => {
      const x = 30 + (i % 4) * 70, y = 220 + Math.floor(i / 4) * 54;
      s += `<text x="${x}" y="${y}" font-family="'Noto Sans KR','Apple SD Gothic Neo',sans-serif" font-size="44" font-weight="700" fill="${i % 5 === 2 ? c[2] : c[1]}" opacity="${i % 5 === 2 ? 1 : 0.85}">${ch}</text>`;
    });
    return s;
  },
});

/* ─────────────────────────────────────────── */

function wrap(inner: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${COVER_W} ${COVER_H}" width="${COVER_W}" height="${COVER_H}" preserveAspectRatio="xMidYMid slice">${inner}</svg>`;
}

let cache: CoverPreset[] | null = null;
export function coverPresets(): CoverPreset[] {
  if (cache) return cache;
  cache = [];
  for (const d of D) {
    d.pals.forEach((p, i) => {
      const id = `${d.id}-${i + 1}`;
      cache!.push({
        id,
        designId: d.id,
        category: d.cat,
        name: d.name,
        ink: p.ink,
        tone: p.c[0],
        svg: wrap(d.render(p.c, rng(hash(id)))),
      });
    });
  }
  return cache;
}

const urlCache = new Map<string, string>();
export function coverUrl(presetId: string): string {
  const hit = urlCache.get(presetId);
  if (hit) return hit;
  const p = coverPresets().find((x) => x.id === presetId) ?? coverPresets()[0];
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(p.svg);
  urlCache.set(presetId, url);
  return url;
}

export function getPreset(id: string) {
  return coverPresets().find((x) => x.id === id);
}

export const COVER_CATEGORIES: CoverCategory[] = ['minimal', 'fabric', 'photo', 'art', 'nature', 'geometric', 'abstract', 'astronomy', 'korean'];

export function coverStats() {
  const all = coverPresets();
  return { designs: D.length, colorways: all.length };
}
