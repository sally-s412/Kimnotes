// Second volume of KimNotes covers: 54 more original procedural designs.
// Same rules as covers.ts — hand-written SVG, no third-party artwork.

import { f, noise, noiseOverlay, type Design } from './coverKit';

export const MORE_DESIGNS: Design[] = [];
const add = (d: Design) => MORE_DESIGNS.push(d);
const bg = (c: string) => `<rect width="300" height="420" fill="${c}"/>`;
const vgrad = (id: string, a: string, b: string) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

/* ───────────── Minimal ───────────── */
add({
  id: 'corner', cat: 'minimal', name: 'Góc gấp',
  pals: [{ c: ['#F4F0E8', '#C44536', '#E5DCCB'], ink: '#2A1F18' }, { c: ['#16233F', '#E9B949', '#24365E'], ink: '#F3EEDF' }, { c: ['#E6EEF0', '#2F7A78', '#CBDADE'], ink: '#123534' }],
  render: (c) => `<defs>${noiseOverlay()}</defs>${bg(c[0])}<path d="M300 300 L300 420 L180 420Z" fill="${c[1]}"/><path d="M300 300 L180 420 L196 316Z" fill="${c[2]}"/><line x1="30" x2="120" y1="390" y2="390" stroke="${c[1]}" stroke-width="2"/>${noise}`,
});
add({
  id: 'dotspine', cat: 'minimal', name: 'Chấm gáy',
  pals: [{ c: ['#F6F3EC', '#1E3F8C'], ink: '#14244A' }, { c: ['#202124', '#E9A23B'], ink: '#F5ECDA' }, { c: ['#F3E9EC', '#A23E5A'], ink: '#4A1828' }],
  render: (c) => {
    let s = `<defs>${noiseOverlay()}</defs>${bg(c[0])}<line x1="44" x2="44" y1="0" y2="420" stroke="${c[1]}" stroke-width="1.4"/>`;
    for (let y = 24; y < 420; y += 18) s += `<circle cx="44" cy="${y}" r="${y % 72 === 24 ? 4 : 2}" fill="${c[1]}"/>`;
    return s + noise;
  },
});
add({
  id: 'ledger', cat: 'minimal', name: 'Nhãn sổ cái',
  pals: [{ c: ['#2E4A3B', '#EFE6CF', '#B8A57A'], ink: '#2E2A20' }, { c: ['#7A1F24', '#F5ECDC', '#C9A86A'], ink: '#3A1E14' }, { c: ['#1B2B4A', '#EEF1F6', '#9FB0CC'], ink: '#14203A' }],
  render: (c) => `<defs>${noiseOverlay(0.2)}</defs>${bg(c[0])}<rect x="60" y="150" width="180" height="110" rx="6" fill="${c[1]}"/><rect x="66" y="156" width="168" height="98" rx="4" fill="none" stroke="${c[2]}" stroke-width="1.4"/><line x1="84" x2="216" y1="232" y2="232" stroke="${c[2]}" stroke-width="1"/>${noise}`,
});
add({
  id: 'dusk', cat: 'minimal', name: 'Chuyển sắc',
  pals: [{ c: ['#F7D9C4', '#7A8FC7', '#FFFFFF'], ink: '#1E2747' }, { c: ['#0D1B3E', '#3E6FD8', '#BFD3FF'], ink: '#FFFFFF' }, { c: ['#E4F0E2', '#6B9C8A', '#FFFFFF'], ink: '#1D3A30' }],
  render: (c) => `<defs>${vgrad('dg', c[0], c[1])}${noiseOverlay(0.16)}</defs><rect width="300" height="420" fill="url(#dg)"/><line x1="0" x2="300" y1="300" y2="300" stroke="${c[2]}" stroke-width="1" opacity=".7"/>${noise}`,
});
add({
  id: 'arc', cat: 'minimal', name: 'Cung tròn',
  pals: [{ c: ['#EFEAE1', '#2251A8'], ink: '#14244A' }, { c: ['#1C1C1E', '#E36B4B'], ink: '#F6EEE5' }, { c: ['#EAF2EC', '#4E8A62'], ink: '#1E3A28' }],
  render: (c) => `<defs>${noiseOverlay()}</defs>${bg(c[0])}<path d="M0 220 A200 200 0 0 1 200 420" fill="none" stroke="${c[1]}" stroke-width="36"/><path d="M0 290 A130 130 0 0 1 130 420" fill="none" stroke="${c[1]}" stroke-width="6" opacity=".5"/>${noise}`,
});
add({
  id: 'ninegrid', cat: 'minimal', name: 'Chín ô',
  pals: [{ c: ['#F5F3EE', '#1D3F8A', '#D8452F'], ink: '#14244A' }, { c: ['#26282C', '#D7C9A7', '#7FB3D5'], ink: '#EFE8D8' }, { c: ['#F1ECF6', '#55407E', '#E9A23B'], ink: '#2B1E45' }],
  render: (c) => {
    let s = `<defs>${noiseOverlay()}</defs>${bg(c[0])}`;
    for (let i = 0; i < 9; i++) s += `<rect x="${196 + (i % 3) * 26}" y="${316 + Math.floor(i / 3) * 26}" width="20" height="20" fill="${i === 4 ? c[2] : c[1]}" opacity="${i === 4 ? 1 : 0.85}"/>`;
    return s + noise;
  },
});

/* ───────────── Cloth & leather ───────────── */
add({
  id: 'corduroy', cat: 'fabric', name: 'Nhung tăm',
  pals: [{ c: ['#7B4A2A', '#5E3620'], ink: '#F3E2C9' }, { c: ['#3D4E3A', '#2C3A2A'], ink: '#EDEFE2' }, { c: ['#2D3E63', '#1F2D4B'], ink: '#E4EAF6' }],
  render: (c) => `<defs><linearGradient id="rib" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c[1]}"/><stop offset=".5" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient><pattern id="cr" width="8" height="420" patternUnits="userSpaceOnUse"><rect width="8" height="420" fill="url(#rib)"/></pattern>${noiseOverlay(0.3)}</defs><rect width="300" height="420" fill="url(#cr)"/>${noise}`,
});
add({
  id: 'denim', cat: 'fabric', name: 'Vải denim',
  pals: [{ c: ['#2B4C7E', '#3B5F96', '#E3A44A'], ink: '#F2EBDD' }, { c: ['#1D2433', '#2C3446', '#C9C2B2'], ink: '#ECE7DC' }, { c: ['#7C98BD', '#8EA9CC', '#F2F2F2'], ink: '#14233D' }],
  render: (c) => `<defs><pattern id="tw" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="6" height="6" fill="${c[0]}"/><rect width="2" height="6" fill="${c[1]}"/></pattern>${noiseOverlay(0.35)}</defs>
  <rect width="300" height="420" fill="url(#tw)"/>${noise}<path d="M22 0V420M30 0V420" stroke="${c[2]}" stroke-width="1.4" stroke-dasharray="7 5"/><path d="M0 396H300" stroke="${c[2]}" stroke-width="1.4" stroke-dasharray="7 5"/>`,
});
add({
  id: 'velvet', cat: 'fabric', name: 'Nhung',
  pals: [{ c: ['#5B0F2B', '#A3264F'], ink: '#F6DDE5' }, { c: ['#0F2A4F', '#2E5C9E'], ink: '#DFE9F7' }, { c: ['#16402F', '#2E7A58'], ink: '#DFF0E6' }],
  render: (c) => `<defs><radialGradient id="sh" cx=".3" cy=".25" r=".9"><stop offset="0" stop-color="${c[1]}"/><stop offset=".55" stop-color="${c[0]}"/><stop offset="1" stop-color="#000" stop-opacity=".9"/></radialGradient>
  <filter id="pile"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="1" seed="7"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .12 0"/></filter></defs>
  <rect width="300" height="420" fill="url(#sh)"/><rect width="300" height="420" filter="url(#pile)"/>`,
});
add({
  id: 'suede', cat: 'fabric', name: 'Da lộn dập chìm',
  pals: [{ c: ['#A67B5B', '#8B6447', '#C49B7A'], ink: '#3A2617' }, { c: ['#5D6470', '#4A505B', '#767E8B'], ink: '#EEF0F3' }, { c: ['#7D8B6A', '#667353', '#97A585'], ink: '#26301B' }],
  render: (c) => `<defs><filter id="sd"><feTurbulence type="fractalNoise" baseFrequency="0.5" numOctaves="3" seed="12"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .28 0"/></filter></defs>
  ${bg(c[0])}<rect width="300" height="420" filter="url(#sd)"/>
  <rect x="54" y="130" width="192" height="140" rx="10" fill="none" stroke="${c[1]}" stroke-width="3"/><rect x="55.5" y="131.5" width="192" height="140" rx="10" fill="none" stroke="${c[2]}" stroke-width="1.2" opacity=".8"/>`,
});
add({
  id: 'quilt', cat: 'fabric', name: 'Chần bông',
  pals: [{ c: ['#E8E1D4', '#CFC4B0'], ink: '#3C3326' }, { c: ['#202A3F', '#3A4766'], ink: '#E7ECF6' }, { c: ['#B7564A', '#D07A6E'], ink: '#FFF3EE' }],
  render: (c) => `<defs><pattern id="qt" width="36" height="36" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="36" height="36" fill="${c[0]}"/><path d="M0 0H36M0 0V36" stroke="${c[1]}" stroke-width="1.2" stroke-dasharray="3 3"/></pattern>
  <radialGradient id="pf" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></radialGradient><pattern id="qp" width="36" height="36" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="36" height="36" fill="url(#pf)"/></pattern></defs>
  <rect width="300" height="420" fill="url(#qt)"/><rect width="300" height="420" fill="url(#qp)"/>`,
});

/* ───────────── Photographic ───────────── */
add({
  id: 'sunset', cat: 'photo', name: 'Hoàng hôn biển',
  pals: [{ c: ['#2A1B4A', '#E9566B', '#FFB36B', '#FFE7B0', '#1B1436'], ink: '#FFFFFF' }, { c: ['#0D2440', '#2F7FB8', '#9ED0E6', '#FFF4D6', '#081626'], ink: '#FFFFFF' }, { c: ['#3A1C2E', '#C2536A', '#F2A07B', '#FAD9B5', '#22101C'], ink: '#FFFFFF' }],
  render: (c) => {
    let s = `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset=".45" stop-color="${c[1]}"/><stop offset=".62" stop-color="${c[2]}"/></linearGradient>
    ${vgrad('sea', c[2], c[4])}<filter id="gl"><feGaussianBlur stdDeviation="8"/></filter>${noiseOverlay(0.12)}</defs>
    <rect width="300" height="262" fill="url(#sk)"/><circle cx="150" cy="258" r="62" fill="${c[3]}" opacity=".5" filter="url(#gl)"/><circle cx="150" cy="258" r="40" fill="${c[3]}"/>
    <rect y="260" width="300" height="160" fill="url(#sea)"/>`;
    for (let i = 0; i < 14; i++) {
      const y = 268 + i * 10, w = 70 - i * 4;
      s += `<rect x="${150 - w / 2}" y="${y}" width="${w}" height="${2 + i * 0.2}" rx="1" fill="${c[3]}" opacity="${f(0.8 - i * 0.05)}"/>`;
    }
    return s + noise;
  },
});
add({
  id: 'fogforest', cat: 'photo', name: 'Rừng sương',
  pals: [{ c: ['#DDE4E3', '#9FB2AE', '#6E8783', '#3F5652', '#1D2D2A'], ink: '#FFFFFF' }, { c: ['#E9DCCF', '#B9A08E', '#8A6F5F', '#5A4337', '#2E201A'], ink: '#FFFFFF' }, { c: ['#D9E1EE', '#9AABC7', '#677B9E', '#3D4E70', '#1C2640'], ink: '#FFFFFF' }],
  render: (c, r) => {
    let s = `<defs>${noiseOverlay(0.14)}<filter id="hz"><feGaussianBlur stdDeviation="1.6"/></filter></defs>${bg(c[0])}`;
    [[230, 1], [270, 2], [320, 3], [372, 4]].forEach(([base, ci]) => {
      let d = '';
      for (let x = -10; x < 310; x += 14 + r() * 10) {
        const h = 50 + ci * 18 + r() * 40, w = 12 + ci * 2;
        d += `M${f(x)} ${f(base - h)}L${f(x + w)} ${base}L${f(x - w)} ${base}Z`;
      }
      s += `<path d="${d}" fill="${c[ci]}" ${ci < 3 ? 'filter="url(#hz)"' : ''}/><rect y="${base}" width="300" height="${420 - base}" fill="${c[ci]}"/>`;
    });
    return s + noise;
  },
});
add({
  id: 'bokeh', cat: 'photo', name: 'Ánh đèn nhoè',
  pals: [{ c: ['#0B0F24', '#F6C15B', '#F08A5D', '#7AA2F7'], ink: '#FFFFFF' }, { c: ['#14081F', '#FF7AC6', '#B388FF', '#7DE2FC'], ink: '#FFFFFF' }, { c: ['#06171A', '#7FE3C4', '#F2E86D', '#5BC0EB'], ink: '#FFFFFF' }],
  render: (c, r) => {
    let s = `<defs><filter id="bk"><feGaussianBlur stdDeviation="3"/></filter><filter id="bk2"><feGaussianBlur stdDeviation="9"/></filter></defs>${bg(c[0])}`;
    for (let i = 0; i < 26; i++) {
      const rad = 10 + r() * 34;
      s += `<circle cx="${f(r() * 300)}" cy="${f(r() * 420)}" r="${f(rad)}" fill="${c[1 + (i % 3)]}" opacity="${f(0.18 + r() * 0.35)}" filter="url(#${rad > 30 ? 'bk2' : 'bk'})"/>`;
    }
    return s;
  },
});
add({
  id: 'ripple', cat: 'photo', name: 'Gợn nước',
  pals: [{ c: ['#0E3A5B', '#2B7BA8', '#BFE6F5'], ink: '#FFFFFF' }, { c: ['#123B2F', '#2D8068', '#C9F0DE'], ink: '#FFFFFF' }, { c: ['#2B2246', '#5E4FA2', '#DCD4FF'], ink: '#FFFFFF' }],
  render: (c) => {
    let s = `<defs><radialGradient id="wt" cx=".55" cy=".62" r=".8"><stop offset="0" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[0]}"/></radialGradient><filter id="rp"><feGaussianBlur stdDeviation=".8"/></filter></defs><rect width="300" height="420" fill="url(#wt)"/>`;
    for (let i = 1; i < 12; i++) s += `<ellipse cx="165" cy="262" rx="${i * 22}" ry="${i * 9}" fill="none" stroke="${c[2]}" stroke-width="${f(2.4 - i * 0.16)}" opacity="${f(0.85 - i * 0.065)}" filter="url(#rp)"/>`;
    return s + `<circle cx="165" cy="262" r="5" fill="${c[2]}"/>`;
  },
});
add({
  id: 'lake', cat: 'photo', name: 'Hồ núi',
  pals: [{ c: ['#BFD8EC', '#6E8FB3', '#3B5577', '#E8F1F8'], ink: '#14243C' }, { c: ['#F3D2C1', '#B57B7B', '#6C4A5E', '#FBEBE2'], ink: '#3A1F2A' }, { c: ['#16213E', '#3A4D7A', '#0B1226', '#C5D3F2'], ink: '#FFFFFF' }],
  render: (c) => `<defs>${vgrad('lk', c[0], c[3])}<linearGradient id="rf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[2]}" stop-opacity=".7"/><stop offset="1" stop-color="${c[1]}" stop-opacity=".15"/></linearGradient>${noiseOverlay(0.12)}</defs>
  <rect width="300" height="420" fill="url(#lk)"/>
  <path d="M0 270 L60 190 L95 225 L150 140 L210 220 L240 195 L300 260 L300 270Z" fill="${c[1]}"/><path d="M150 140 L170 167 L158 162 L150 175 L140 160 L132 164Z" fill="${c[3]}"/>
  <path d="M0 270 L40 240 L90 262 L130 236 L190 266 L250 242 L300 270Z" fill="${c[2]}"/>
  <path d="M0 270 L60 350 L95 315 L150 400 L210 320 L240 345 L300 280 L300 270Z" fill="url(#rf)"/>
  <path d="M30 300H110M170 330H260M60 360H140" stroke="${c[3]}" stroke-width="1" opacity=".5"/>${noise}`,
});
add({
  id: 'crumple', cat: 'photo', name: 'Giấy vò',
  pals: [{ c: ['#F2EEE6', '#D9D2C4', '#FFFFFF'], ink: '#2E2A22' }, { c: ['#2A3550', '#1E2840', '#3C4A6E'], ink: '#EEF1F8' }, { c: ['#E9C8C0', '#CFA59B', '#F7E2DC'], ink: '#4A2A24' }],
  render: (c, r) => {
    const pts: [number, number][] = [];
    for (let y = -40; y <= 460; y += 70) for (let x = -40; x <= 340; x += 70) pts.push([x + (r() - 0.5) * 50, y + (r() - 0.5) * 50]);
    const cols = 6;
    let s = bg(c[0]);
    for (let i = 0; i < pts.length - cols - 1; i++) {
      if ((i + 1) % cols === 0) continue;
      const a = pts[i], b = pts[i + 1], d = pts[i + cols], e = pts[i + cols + 1];
      if (!d || !e) continue;
      s += `<path d="M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}L${f(e[0])} ${f(e[1])}Z" fill="${r() > 0.5 ? c[1] : c[2]}" opacity="${f(0.25 + r() * 0.4)}"/>`;
      s += `<path d="M${f(a[0])} ${f(a[1])}L${f(e[0])} ${f(e[1])}L${f(d[0])} ${f(d[1])}Z" fill="${r() > 0.5 ? c[1] : c[2]}" opacity="${f(0.25 + r() * 0.4)}"/>`;
    }
    return s;
  },
});

/* ───────────── Art ───────────── */
add({
  id: 'leafcut', cat: 'art', name: 'Lá cắt giấy',
  pals: [{ c: ['#F3ECDF', '#1E4FA3', '#E2553B', '#F2B83A'], ink: '#14244A' }, { c: ['#1A1A2E', '#F2B83A', '#E86A92', '#4FC3B5'], ink: '#FFFFFF' }, { c: ['#E8F0E9', '#2E6B4F', '#D8783E', '#3C5FA8'], ink: '#1C3326' }],
  render: (c, r) => {
    let s = `<defs>${noiseOverlay(0.15)}</defs>${bg(c[0])}`;
    const leaf = (x: number, y: number, rot: number, sc: number, col: string) => `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(sc)})" d="M0 0 C20 -30 14 -60 0 -90 C-6 -70 -30 -66 -22 -44 C-38 -40 -36 -16 -14 -14 C-20 -2 -8 2 0 0Z" fill="${col}"/>`;
    for (let i = 0; i < 9; i++) s += leaf(30 + r() * 240, 250 + r() * 170, r() * 360, 0.6 + r() * 0.7, c[1 + (i % 3)]);
    return s + noise;
  },
});
add({
  id: 'blocks', cat: 'art', name: 'Ô màu',
  pals: [{ c: ['#F4F1EA', '#1C1C1C', '#D9382A', '#1D4FA0', '#F0C02C'], ink: '#1C1C1C' }, { c: ['#EFE9F4', '#2B2440', '#E86A92', '#4E7AC7', '#F5B841'], ink: '#2B2440' }, { c: ['#EDF1EC', '#22302A', '#C4553A', '#3B7A6A', '#E2B23C'], ink: '#22302A' }],
  render: (c) => `${bg(c[0])}<rect x="0" y="250" width="110" height="90" fill="${c[2]}"/><rect x="200" y="300" width="100" height="120" fill="${c[3]}"/><rect x="110" y="380" width="90" height="40" fill="${c[4]}"/>
  <g stroke="${c[1]}" stroke-width="8"><line x1="110" x2="110" y1="210" y2="420"/><line x1="200" x2="200" y1="210" y2="420"/><line x1="0" x2="300" y1="250" y2="250"/><line x1="0" x2="200" y1="340" y2="340"/><line x1="110" x2="300" y1="380" y2="380"/><line x1="200" x2="300" y1="300" y2="300"/></g>`,
});
add({
  id: 'brushstroke', cat: 'art', name: 'Nét cọ lớn',
  pals: [{ c: ['#F2EEE6', '#1B2A4A'], ink: '#1B2A4A' }, { c: ['#141414', '#E9D7B5'], ink: '#E9D7B5' }, { c: ['#F6E7E4', '#B23A48'], ink: '#4A1820' }],
  render: (c) => `<defs><filter id="br"><feTurbulence type="fractalNoise" baseFrequency="0.02 0.4" numOctaves="3" seed="8"/><feDisplacementMap in="SourceGraphic" scale="18"/></filter>${noiseOverlay(0.18)}</defs>${bg(c[0])}
  <path d="M30 300 C90 270 180 280 270 250" stroke="${c[1]}" stroke-width="46" stroke-linecap="round" fill="none" filter="url(#br)"/><path d="M60 350 C130 340 190 345 250 330" stroke="${c[1]}" stroke-width="12" stroke-linecap="round" fill="none" opacity=".7" filter="url(#br)"/>${noise}`,
});
add({
  id: 'riso', cat: 'art', name: 'In riso',
  pals: [{ c: ['#F5F1E8', '#FF48B0', '#0078BF'], ink: '#1A1A2E' }, { c: ['#F4EFE6', '#FF6C2F', '#00A95C'], ink: '#1A1A1A' }, { c: ['#EEF0F5', '#FFE800', '#765BA7'], ink: '#24183A' }],
  render: (c) => `<defs><filter id="gr"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="1" seed="2"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -1.6 1.1"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>${bg(c[0])}
  <g style="mix-blend-mode:multiply"><circle cx="125" cy="300" r="78" fill="${c[1]}" opacity=".85"/><circle cx="180" cy="320" r="78" fill="${c[2]}" opacity=".85"/><rect x="40" y="380" width="220" height="14" fill="${c[2]}" opacity=".85"/></g>
  <rect width="300" height="420" fill="${c[0]}" filter="url(#gr)" opacity=".35"/>`,
});
add({
  id: 'linocut', cat: 'art', name: 'Khắc gỗ sóng',
  pals: [{ c: ['#EFE6D2', '#1D2B4C'], ink: '#1D2B4C' }, { c: ['#1E1E1E', '#E8DCC2'], ink: '#E8DCC2' }, { c: ['#F2E1DA', '#8E2C2C'], ink: '#4A1414' }],
  render: (c) => {
    let s = bg(c[0]);
    for (let i = 0; i < 16; i++) {
      const y = 220 + i * 13;
      let d = `M-10 ${y}`;
      for (let x = -10; x <= 310; x += 20) d += ` Q${x + 10} ${y - 7 - (i % 3)} ${x + 20} ${y}`;
      s += `<path d="${d}" stroke="${c[1]}" stroke-width="${f(3 + (i % 4) * 0.8)}" fill="none" stroke-linecap="round"/>`;
    }
    return s;
  },
});
add({
  id: 'collage', cat: 'art', name: 'Cắt dán',
  pals: [{ c: ['#EFEAE0', '#D8B4A0', '#7C9EB2', '#E9C46A', '#264653'], ink: '#1E2A2E' }, { c: ['#20242E', '#E07A5F', '#81B29A', '#F2CC8F', '#F4F1DE'], ink: '#F4F1DE' }, { c: ['#F3EEF5', '#B8A1C9', '#F4A9A8', '#9AD1D4', '#3A3355'], ink: '#3A3355' }],
  render: (c, r) => {
    let s = `<defs>${noiseOverlay(0.2)}</defs>${bg(c[0])}`;
    for (let i = 0; i < 7; i++) {
      const w = 60 + r() * 90, h = 40 + r() * 80;
      s += `<rect x="${f(r() * 240 - 20)}" y="${f(220 + r() * 170)}" width="${f(w)}" height="${f(h)}" fill="${c[1 + (i % 4)]}" transform="rotate(${f((r() - 0.5) * 24)} 150 300)" opacity=".92"/>`;
    }
    return s + noise;
  },
});
add({
  id: 'enso', cat: 'art', name: 'Vòng mực',
  pals: [{ c: ['#F1ECE2', '#1A1A1A', '#B83A2E'], ink: '#1A1A1A' }, { c: ['#162032', '#E9E3D3', '#D9A441'], ink: '#E9E3D3' }, { c: ['#E8EEE8', '#24352C', '#A33B3B'], ink: '#24352C' }],
  render: (c) => `<defs><filter id="ink"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="4" seed="21"/><feDisplacementMap in="SourceGraphic" scale="9"/></filter>${noiseOverlay(0.2)}</defs>${bg(c[0])}
  <path d="M206 210 A72 72 0 1 1 168 196" stroke="${c[1]}" stroke-width="18" fill="none" stroke-linecap="round" filter="url(#ink)"/><rect x="232" y="356" width="22" height="22" rx="2" fill="${c[2]}"/>${noise}`,
});

/* ───────────── Nature ───────────── */
add({
  id: 'palm', cat: 'nature', name: 'Lá cọ',
  pals: [{ c: ['#F1EEE4', '#2F6B4F', '#4E8C6B'], ink: '#1C3A2B' }, { c: ['#10261F', '#5FAE84', '#2E6B50'], ink: '#EAF5EE' }, { c: ['#F6E7DA', '#B5653F', '#D88A5E'], ink: '#4A2614' }],
  render: (c) => {
    let s = `<defs>${noiseOverlay()}</defs>${bg(c[0])}`;
    const frond = (x: number, y: number, rot: number, col: string) => {
      let g = `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M0 0 L0 -170" stroke="${col}" stroke-width="3"/>`;
      for (let i = 1; i < 16; i++) {
        const yy = -i * 10.5, len = 60 - Math.abs(i - 7) * 5;
        g += `<path d="M0 ${yy} Q${len * 0.5} ${yy - 4} ${len} ${yy + 14}" stroke="${col}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M0 ${yy} Q${-len * 0.5} ${yy - 4} ${-len} ${yy + 14}" stroke="${col}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
      }
      return g + '</g>';
    };
    return s + frond(90, 430, 18, c[1]) + frond(230, 440, -22, c[2]) + noise;
  },
});
add({
  id: 'birch', cat: 'nature', name: 'Rừng bạch dương',
  pals: [{ c: ['#E9EEF0', '#FBFBF8', '#2B2B2B', '#C9D3D6'], ink: '#1E2629' }, { c: ['#2E3B33', '#ECE9DF', '#1A1A1A', '#45574B'], ink: '#ECE9DF' }, { c: ['#F4E3CF', '#FFFDF8', '#3A2A20', '#E5CDB2'], ink: '#3A2A20' }],
  render: (c, r) => {
    let s = bg(c[0]);
    [[30, 22], [96, 14], [150, 26], [222, 16], [262, 20]].forEach(([x, w]) => {
      s += `<rect x="${x}" y="0" width="${w}" height="420" fill="${c[1]}"/><rect x="${x + w - 3}" y="0" width="3" height="420" fill="${c[3]}"/>`;
      for (let y = 10; y < 420; y += 18 + r() * 30) s += `<rect x="${f(x + r() * w * 0.4)}" y="${f(y)}" width="${f(w * (0.3 + r() * 0.5))}" height="${f(2 + r() * 3)}" rx="1.5" fill="${c[2]}"/>`;
    });
    return s;
  },
});
add({
  id: 'seawaves', cat: 'nature', name: 'Lớp sóng',
  pals: [{ c: ['#F3EFE6', '#1F4E79', '#3D7AB0', '#8FB9DC'], ink: '#14304A' }, { c: ['#0E1B2B', '#2F6E8F', '#5AA5B8', '#BFE3E6'], ink: '#E6F4F6' }, { c: ['#F7EEE6', '#C4573F', '#E28A5C', '#F2C28C'], ink: '#4A1E12' }],
  render: (c) => {
    let s = bg(c[0]);
    [[250, 3], [300, 2], [350, 1]].forEach(([y, ci], k) => {
      let d = `M0 ${y}`;
      for (let x = 0; x < 300; x += 50) d += ` C${x + 12} ${y - 34} ${x + 38} ${y - 34} ${x + 50} ${y}`;
      s += `<path d="${d} L300 420 L0 420Z" fill="${c[ci]}" transform="translate(${k * 18} 0)"/>`;
    });
    return s;
  },
});
add({
  id: 'wildflower', cat: 'nature', name: 'Hoa dại',
  pals: [{ c: ['#F5F0E6', '#5E7B4C', '#E06C75', '#E5B83A', '#7A8FD1'], ink: '#2E3A24' }, { c: ['#1F2A24', '#7FA36B', '#F28FA0', '#F2D16B', '#A9B8F2'], ink: '#F1F4EC' }, { c: ['#EEF2F6', '#4F6B7A', '#C0567A', '#E2A93B', '#5E7FC1'], ink: '#24333B' }],
  render: (c, r) => {
    let s = `<defs>${noiseOverlay()}</defs>${bg(c[0])}`;
    for (let i = 0; i < 14; i++) {
      const x = 20 + r() * 260, top = 240 + r() * 110, bend = (r() - 0.5) * 30;
      s += `<path d="M${f(x)} 420 Q${f(x + bend)} ${f((420 + top) / 2)} ${f(x + bend * 0.6)} ${f(top)}" stroke="${c[1]}" stroke-width="2" fill="none"/>`;
      const col = c[2 + (i % 3)], cx = x + bend * 0.6;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        s += `<circle cx="${f(cx + Math.cos(a) * 5)}" cy="${f(top + Math.sin(a) * 5)}" r="4.2" fill="${col}"/>`;
      }
      s += `<circle cx="${f(cx)}" cy="${f(top)}" r="2.4" fill="${c[0]}"/>`;
    }
    return s + noise;
  },
});
add({
  id: 'pines', cat: 'nature', name: 'Đồi thông',
  pals: [{ c: ['#EEF0E8', '#2F5640', '#4C7A5C', '#A9C2A8'], ink: '#1C3326' }, { c: ['#1A2233', '#2E4D46', '#467062', '#E8D7A8'], ink: '#E8E2CF' }, { c: ['#F6E9DE', '#7A4B3A', '#A86F55', '#E3BFA6'], ink: '#3E2218' }],
  render: (c, r) => {
    let s = `<defs>${noiseOverlay()}</defs>${bg(c[0])}<circle cx="226" cy="120" r="26" fill="${c[3]}"/>`;
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 9; i++) {
        const x = i * 36 + (row % 2) * 18 + r() * 8, base = 300 + row * 50, h = 60 + r() * 30;
        s += `<path d="M${f(x)} ${f(base - h)} L${f(x + 16)} ${base} L${f(x - 16)} ${base}Z" fill="${c[row === 1 ? 2 : 1]}"/>`;
      }
      s += `<rect y="${300 + row * 50}" width="300" height="50" fill="${c[row === 1 ? 2 : 1]}"/>`;
    }
    return s + noise;
  },
});
add({
  id: 'feather', cat: 'nature', name: 'Lông vũ',
  pals: [{ c: ['#F2EDE4', '#3E5A7A', '#8AA3BF'], ink: '#1E2E40' }, { c: ['#13161E', '#C9A86A', '#7D6A45'], ink: '#EDE2C8' }, { c: ['#F4E8EC', '#8C4A62', '#C38BA0'], ink: '#3C1A28' }],
  render: (c) => {
    const feather = (x: number, y: number, rot: number) => {
      let g = `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M0 0 C-30 -40 -34 -120 0 -190 C34 -120 30 -40 0 0Z" fill="${c[2]}" opacity=".55"/><path d="M0 20 L0 -190" stroke="${c[1]}" stroke-width="2"/>`;
      for (let i = 1; i < 18; i++) {
        const yy = -i * 10, w = 28 * Math.sin((i / 18) * Math.PI);
        g += `<path d="M0 ${yy} Q${f(w * 0.6)} ${yy - 8} ${f(w)} ${yy - 16}M0 ${yy} Q${f(-w * 0.6)} ${yy - 8} ${f(-w)} ${yy - 16}" stroke="${c[1]}" stroke-width="1" fill="none" opacity=".8"/>`;
      }
      return g + '</g>';
    };
    return `<defs>${noiseOverlay()}</defs>${bg(c[0])}${feather(120, 410, -18)}${feather(200, 400, 14)}${noise}`;
  },
});
add({
  id: 'rain', cat: 'nature', name: 'Mưa',
  pals: [{ c: ['#2D3A4F', '#9DB4D0', '#5D7391'], ink: '#EEF3FA' }, { c: ['#E9EEF2', '#4E6F8F', '#B5C6D6'], ink: '#1E3247' }, { c: ['#25313A', '#B9D3C6', '#4F6B62'], ink: '#EAF3EE' }],
  render: (c, r) => {
    let s = `<defs>${vgrad('rg', c[2], c[0])}</defs><rect width="300" height="420" fill="url(#rg)"/>`;
    for (let i = 0; i < 90; i++) {
      const x = r() * 320, y = r() * 420, l = 10 + r() * 22;
      s += `<line x1="${f(x)}" y1="${f(y)}" x2="${f(x - l * 0.3)}" y2="${f(y + l)}" stroke="${c[1]}" stroke-width="1.2" opacity="${f(0.3 + r() * 0.5)}" stroke-linecap="round"/>`;
    }
    for (let i = 0; i < 5; i++) s += `<ellipse cx="${f(30 + r() * 240)}" cy="${f(380 + r() * 30)}" rx="${f(14 + r() * 16)}" ry="3" fill="none" stroke="${c[1]}" opacity=".5"/>`;
    return s;
  },
});

/* ───────────── Geometric ───────────── */
add({
  id: 'chevron', cat: 'geometric', name: 'Chữ V',
  pals: [{ c: ['#F2EFE8', '#1E3F8A'], ink: '#14244A' }, { c: ['#202124', '#E3B23C'], ink: '#F5ECDA' }, { c: ['#EAF3EF', '#2D7A5F'], ink: '#173B2E' }],
  render: (c) => `<defs><pattern id="cv" width="40" height="28" patternUnits="userSpaceOnUse"><rect width="40" height="28" fill="${c[0]}"/><path d="M0 4 L20 18 L40 4" stroke="${c[1]}" stroke-width="7" fill="none"/></pattern></defs><rect width="300" height="420" fill="url(#cv)"/>`,
});
add({
  id: 'nested', cat: 'geometric', name: 'Ô lồng nhau',
  pals: [{ c: ['#F1ECE2', '#C4553A', '#1E3F6E'], ink: '#1E3F6E' }, { c: ['#14213D', '#FCA311', '#E5E5E5'], ink: '#FFFFFF' }, { c: ['#EEF0F7', '#5B5FC7', '#E06C9F'], ink: '#24275E' }],
  render: (c) => {
    let s = bg(c[0]);
    for (let i = 0; i < 9; i++) {
      const m = 22 + i * 14;
      s += `<rect x="${m}" y="${m + 80}" width="${300 - m * 2}" height="${340 - m * 2}" fill="none" stroke="${i % 2 ? c[2] : c[1]}" stroke-width="5"/>`;
    }
    return s;
  },
});
add({
  id: 'checker', cat: 'geometric', name: 'Bàn cờ nghiêng',
  pals: [{ c: ['#F3F0E9', '#22314F'], ink: '#C9382B' }, { c: ['#1B1B1B', '#D9CBB0'], ink: '#E85D3F' }, { c: ['#F2EAF0', '#7A3E65'], ink: '#2E1726' }],
  render: (c) => `<defs><pattern id="ck" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="40" height="40" fill="${c[0]}"/><rect width="20" height="20" fill="${c[1]}"/><rect x="20" y="20" width="20" height="20" fill="${c[1]}"/></pattern></defs>${bg(c[0])}<rect y="250" width="300" height="170" fill="url(#ck)"/>`,
});
add({
  id: 'truchet', cat: 'geometric', name: 'Vòng cung ghép',
  pals: [{ c: ['#F4F1EA', '#2E5AA8'], ink: '#14244A' }, { c: ['#1E2230', '#7FD1C1'], ink: '#EAF7F4' }, { c: ['#F6ECE6', '#C1553B'], ink: '#4A1C10' }],
  render: (c, r) => {
    let s = bg(c[0]);
    for (let y = 0; y < 420; y += 30) for (let x = 0; x < 300; x += 30) {
      const flip = r() > 0.5;
      s += flip
        ? `<path d="M${x + 15} ${y} A15 15 0 0 1 ${x} ${y + 15} M${x + 30} ${y + 15} A15 15 0 0 0 ${x + 15} ${y + 30}" stroke="${c[1]}" stroke-width="5" fill="none"/>`
        : `<path d="M${x + 15} ${y} A15 15 0 0 0 ${x + 30} ${y + 15} M${x} ${y + 15} A15 15 0 0 1 ${x + 15} ${y + 30}" stroke="${c[1]}" stroke-width="5" fill="none"/>`;
    }
    return s;
  },
});
add({
  id: 'diagstripe', cat: 'geometric', name: 'Sọc chéo',
  pals: [{ c: ['#F5F2EB', '#1D3F8A', '#D8452F'], ink: '#14244A' }, { c: ['#1F2933', '#F2C14E', '#4FB3BF'], ink: '#FFFFFF' }, { c: ['#EFF4EE', '#2F6B4F', '#E3A33B'], ink: '#1C3326' }],
  render: (c) => `${bg(c[0])}<g transform="rotate(-35 150 210)"><rect x="-200" y="260" width="700" height="36" fill="${c[1]}"/><rect x="-200" y="306" width="700" height="12" fill="${c[2]}"/><rect x="-200" y="328" width="700" height="36" fill="${c[1]}"/></g>`,
});
add({
  id: 'isogrid', cat: 'geometric', name: 'Lưới đẳng cự',
  pals: [{ c: ['#F2F4F8', '#9BAACB', '#2A4BA0'], ink: '#14244A' }, { c: ['#0E1626', '#2C3E63', '#6FD3FF'], ink: '#FFFFFF' }, { c: ['#F6F1EA', '#D3C2AA', '#B5543C'], ink: '#3A2216' }],
  render: (c) => {
    let s = bg(c[0]);
    const k = Math.tan(Math.PI / 6);
    for (let x = -420; x < 720; x += 24) {
      s += `<line x1="${x}" y1="0" x2="${f(x + 420 / k)}" y2="420" stroke="${c[1]}" stroke-width=".8"/><line x1="${x}" y1="0" x2="${f(x - 420 / k)}" y2="420" stroke="${c[1]}" stroke-width=".8"/>`;
    }
    for (let x = 0; x <= 300; x += 24) s += `<line x1="${x}" y1="0" x2="${x}" y2="420" stroke="${c[1]}" stroke-width=".5" opacity=".5"/>`;
    return s + `<path d="M150 250 L198 278 L198 334 L150 362 L102 334 L102 278Z" fill="${c[2]}" opacity=".9"/><path d="M150 250 L198 278 L150 306 L102 278Z" fill="#fff" opacity=".25"/>`;
  },
});
add({
  id: 'starstile', cat: 'geometric', name: 'Sao tám cánh',
  pals: [{ c: ['#1C2F5A', '#D7B56D', '#24396B'], ink: '#F2E6C8' }, { c: ['#F3EEE4', '#2F6E6A', '#E4DACA'], ink: '#1F3D3B' }, { c: ['#3A1C2C', '#E3A1B5', '#4A2638'], ink: '#FBE7EE' }],
  render: (c) => `<defs><pattern id="st8" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="${c[0]}"/>
  <path d="M30 6 L36 24 L54 30 L36 36 L30 54 L24 36 L6 30 L24 24Z" fill="none" stroke="${c[1]}" stroke-width="1.6"/><rect x="17" y="17" width="26" height="26" fill="none" stroke="${c[1]}" stroke-width="1.6" transform="rotate(45 30 30)"/><circle cx="30" cy="30" r="3" fill="${c[1]}"/></pattern></defs>
  <rect width="300" height="420" fill="url(#st8)"/><rect x="40" y="150" width="220" height="110" fill="${c[2]}" stroke="${c[1]}" stroke-width="1.4"/>`,
});

/* ───────────── Abstract ───────────── */
add({
  id: 'flowlines', cat: 'abstract', name: 'Dòng chảy',
  pals: [{ c: ['#0F1B3D', '#5B8CFF', '#B9CCFF'], ink: '#FFFFFF' }, { c: ['#F4EFE6', '#C2553B', '#E9A48C'], ink: '#3A1A10' }, { c: ['#10241F', '#4FC3A1', '#BDEFD9'], ink: '#FFFFFF' }],
  render: (c) => {
    let s = bg(c[0]);
    for (let i = 0; i < 26; i++) {
      const y0 = 160 + i * 10;
      let d = `M-10 ${y0}`;
      for (let x = 0; x <= 320; x += 20) d += ` L${x} ${f(y0 + Math.sin(x / 48 + i * 0.22) * 28 + Math.cos(x / 90 - i * 0.1) * 16)}`;
      s += `<path d="${d}" stroke="${i % 5 === 0 ? c[2] : c[1]}" stroke-width="1.3" fill="none" opacity="${f(0.4 + (i % 5) * 0.12)}"/>`;
    }
    return s;
  },
});
add({
  id: 'mesh', cat: 'abstract', name: 'Lưới màu mềm',
  pals: [{ c: ['#F6E7FF', '#7C5CFF', '#FF7AB6', '#5EDBFF'], ink: '#1F1240' }, { c: ['#FFF4E6', '#FF8A3D', '#FFD23F', '#EE4266'], ink: '#3A1408' }, { c: ['#E8FFF6', '#2BC4A0', '#3D7BFF', '#B4F06B'], ink: '#0C2E28' }],
  render: (c) => `<defs><filter id="mb"><feGaussianBlur stdDeviation="40"/></filter>${noiseOverlay(0.2)}</defs>${bg(c[0])}
  <g filter="url(#mb)"><circle cx="70" cy="110" r="110" fill="${c[1]}"/><circle cx="250" cy="200" r="120" fill="${c[2]}"/><circle cx="110" cy="360" r="120" fill="${c[3]}"/></g>${noise}`,
});
add({
  id: 'shards', cat: 'abstract', name: 'Mảnh vỡ',
  pals: [{ c: ['#111827', '#3B82F6', '#93C5FD', '#F9FAFB'], ink: '#FFFFFF' }, { c: ['#F7F3EC', '#C2410C', '#FDBA74', '#1C1917'], ink: '#1C1917' }, { c: ['#1E1B2E', '#A78BFA', '#F0ABFC', '#FDF4FF'], ink: '#FFFFFF' }],
  render: (c, r) => {
    let s = bg(c[0]);
    for (let i = 0; i < 14; i++) {
      const cx = 30 + r() * 240, cy = 200 + r() * 220, k = 30 + r() * 50;
      const p = [0, 1, 2].map(() => `${f(cx + (r() - 0.5) * k * 2)} ${f(cy + (r() - 0.5) * k * 2)}`).join(' L');
      s += `<path d="M${p}Z" fill="${c[1 + (i % 3)]}" opacity="${f(0.5 + r() * 0.45)}"/>`;
    }
    return s;
  },
});
add({
  id: 'grainorb', cat: 'abstract', name: 'Cầu hạt',
  pals: [{ c: ['#1B1F3B', '#FF8A5B', '#FFD6A5'], ink: '#FFFFFF' }, { c: ['#F2EEE7', '#2F5BEA', '#A7C1FF'], ink: '#14244A' }, { c: ['#0F1E17', '#E8C547', '#FFF1B8'], ink: '#FFFFFF' }],
  render: (c) => `<defs><radialGradient id="go" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="${c[2]}"/><stop offset=".6" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[0]}" stop-opacity="0"/></radialGradient>
  <filter id="gn"><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="1" seed="4"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 .5 0"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
  ${bg(c[0])}<circle cx="150" cy="290" r="120" fill="url(#go)"/><circle cx="150" cy="290" r="120" fill="#000" filter="url(#gn)" style="mix-blend-mode:overlay"/>`,
});
add({
  id: 'spiral', cat: 'abstract', name: 'Xoắn ốc',
  pals: [{ c: ['#F3EFE7', '#1E3F8A'], ink: '#14244A' }, { c: ['#16161D', '#F2A65A'], ink: '#FBEBD9' }, { c: ['#EEF5F1', '#2E7D5B'], ink: '#173B2E' }],
  render: (c) => {
    let d = 'M150 290';
    for (let a = 0; a < Math.PI * 12; a += 0.2) {
      const rr = 2 + a * 3.4;
      d += ` L${f(150 + Math.cos(a) * rr)} ${f(290 + Math.sin(a) * rr)}`;
    }
    return `${bg(c[0])}<path d="${d}" stroke="${c[1]}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  },
});
add({
  id: 'marbling', cat: 'abstract', name: 'Vân loang',
  pals: [{ c: ['#F4EFE6', '#1F4E8C', '#D9A441', '#B3412F'], ink: '#14244A' }, { c: ['#151A2C', '#5F8BFF', '#F2C14E', '#FF6F91'], ink: '#FFFFFF' }, { c: ['#EEF4EF', '#2D6A4F', '#B7894B', '#8E3B5A'], ink: '#1C3326' }],
  render: (c) => {
    let s = `<defs><filter id="mr"><feTurbulence type="turbulence" baseFrequency="0.006 0.018" numOctaves="2" seed="17"/><feDisplacementMap in="SourceGraphic" scale="38"/></filter></defs>${bg(c[0])}<g filter="url(#mr)">`;
    for (let i = 0; i < 12; i++) s += `<circle cx="150" cy="300" r="${150 - i * 12}" fill="${[c[1], c[0], c[2], c[0], c[3], c[0]][i % 6]}"/>`;
    return s + '</g>';
  },
});

/* ───────────── Astronomy ───────────── */
add({
  id: 'eclipse', cat: 'astronomy', name: 'Nhật thực',
  pals: [{ c: ['#05060D', '#FFE2A8', '#FFB347'], ink: '#FFFFFF' }, { c: ['#0A0F24', '#BFE3FF', '#6FA8FF'], ink: '#FFFFFF' }, { c: ['#14060E', '#FFC2D4', '#FF6F91'], ink: '#FFFFFF' }],
  render: (c, r) => {
    let s = `<defs><radialGradient id="cor" cx=".5" cy=".5" r=".5"><stop offset=".45" stop-color="${c[1]}"/><stop offset=".6" stop-color="${c[2]}" stop-opacity=".6"/><stop offset="1" stop-color="${c[0]}" stop-opacity="0"/></radialGradient><filter id="eb"><feGaussianBlur stdDeviation="4"/></filter></defs>${bg(c[0])}`;
    for (let i = 0; i < 70; i++) s += `<circle cx="${f(r() * 300)}" cy="${f(r() * 420)}" r="${f(r() * 1.2 + 0.2)}" fill="#fff" opacity="${f(0.3 + r() * 0.6)}"/>`;
    return s + `<circle cx="150" cy="250" r="110" fill="url(#cor)" filter="url(#eb)"/><circle cx="150" cy="250" r="58" fill="${c[0]}"/><circle cx="196" cy="216" r="4" fill="${c[1]}"/>`;
  },
});
add({
  id: 'orbits', cat: 'astronomy', name: 'Quỹ đạo',
  pals: [{ c: ['#0D1430', '#7D8FC7', '#F2C14E', '#E86A4A'], ink: '#FFFFFF' }, { c: ['#F3F0E8', '#9AA5BF', '#1E3F8A', '#D8452F'], ink: '#14244A' }, { c: ['#0F1E1A', '#5E8C7C', '#E3D08A', '#7FC8F8'], ink: '#FFFFFF' }],
  render: (c) => {
    let s = `${bg(c[0])}<circle cx="150" cy="280" r="18" fill="${c[2]}"/>`;
    [40, 66, 94, 124].forEach((rr, i) => {
      s += `<ellipse cx="150" cy="280" rx="${rr}" ry="${f(rr * 0.42)}" fill="none" stroke="${c[1]}" stroke-width="1" transform="rotate(-18 150 280)"/>`;
      const a = 0.8 + i * 1.7, x = 150 + Math.cos(a) * rr, y = 280 + Math.sin(a) * rr * 0.42;
      s += `<circle cx="${f(x)}" cy="${f(y)}" r="${4 + i}" fill="${i % 2 ? c[3] : c[2]}" transform="rotate(-18 150 280)"/>`;
    });
    return s;
  },
});
add({
  id: 'comet', cat: 'astronomy', name: 'Sao chổi',
  pals: [{ c: ['#070B1F', '#9CD3FF', '#FFFFFF'], ink: '#FFFFFF' }, { c: ['#1A0B2E', '#FFB4E1', '#FFFFFF'], ink: '#FFFFFF' }, { c: ['#06161A', '#9BF2D6', '#FFFFFF'], ink: '#FFFFFF' }],
  render: (c, r) => {
    let s = `<defs><linearGradient id="tail" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[1]}" stop-opacity="0"/><stop offset="1" stop-color="${c[1]}" stop-opacity=".9"/></linearGradient><filter id="cg"><feGaussianBlur stdDeviation="3"/></filter></defs>${bg(c[0])}`;
    for (let i = 0; i < 90; i++) s += `<circle cx="${f(r() * 300)}" cy="${f(r() * 420)}" r="${f(r() * 1.1 + 0.2)}" fill="#fff" opacity="${f(0.25 + r() * 0.6)}"/>`;
    return s + `<path d="M20 120 L220 300 L212 312Z" fill="url(#tail)" filter="url(#cg)"/><path d="M60 110 L222 298 L216 304Z" fill="url(#tail)" opacity=".5"/><circle cx="220" cy="306" r="9" fill="${c[2]}" filter="url(#cg)"/><circle cx="220" cy="306" r="5" fill="${c[2]}"/>`;
  },
});
add({
  id: 'starchart', cat: 'astronomy', name: 'Bản đồ sao',
  pals: [{ c: ['#13213F', '#C9B37E', '#E9DDB8'], ink: '#E9DDB8' }, { c: ['#F2EDE2', '#2C3E66', '#5B6E96'], ink: '#1C2A48' }, { c: ['#1E1430', '#B8A1E3', '#EDE4FF'], ink: '#EDE4FF' }],
  render: (c, r) => {
    let s = `${bg(c[0])}<g fill="none" stroke="${c[1]}" stroke-width=".8"><circle cx="150" cy="270" r="120"/><circle cx="150" cy="270" r="80" stroke-dasharray="3 3"/><circle cx="150" cy="270" r="40" stroke-dasharray="3 3"/>`;
    for (let a = 0; a < 12; a++) s += `<line x1="150" y1="270" x2="${f(150 + Math.cos((a * Math.PI) / 6) * 120)}" y2="${f(270 + Math.sin((a * Math.PI) / 6) * 120)}" opacity=".5"/>`;
    s += '</g>';
    const pts: [number, number][] = [];
    for (let i = 0; i < 40; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 115;
      pts.push([150 + Math.cos(a) * d, 270 + Math.sin(a) * d]);
      s += `<circle cx="${f(pts[i][0])}" cy="${f(pts[i][1])}" r="${f(0.8 + r() * 2)}" fill="${c[2]}"/>`;
    }
    s += `<path d="M${pts.slice(0, 6).map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')}" stroke="${c[2]}" stroke-width=".8" fill="none" opacity=".7"/>`;
    return s;
  },
});
add({
  id: 'nebula', cat: 'astronomy', name: 'Tinh vân',
  pals: [{ c: ['#06071A', '#7B2FF7', '#F72585', '#4CC9F0'], ink: '#FFFFFF' }, { c: ['#020E12', '#0FA3B1', '#F7B267', '#F25F5C'], ink: '#FFFFFF' }, { c: ['#0D0716', '#B5179E', '#FFB703', '#8ECAE6'], ink: '#FFFFFF' }],
  render: (c, r) => {
    let s = `<defs><filter id="nb"><feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="4" seed="31"/><feDisplacementMap in="SourceGraphic" scale="80"/><feGaussianBlur stdDeviation="14"/></filter></defs>${bg(c[0])}
    <g filter="url(#nb)" opacity=".85"><ellipse cx="120" cy="220" rx="110" ry="60" fill="${c[1]}"/><ellipse cx="190" cy="280" rx="90" ry="70" fill="${c[2]}"/><ellipse cx="140" cy="330" rx="80" ry="40" fill="${c[3]}"/></g>`;
    for (let i = 0; i < 110; i++) s += `<circle cx="${f(r() * 300)}" cy="${f(r() * 420)}" r="${f(r() * 1.3 + 0.2)}" fill="#fff" opacity="${f(0.3 + r() * 0.7)}"/>`;
    return s;
  },
});

/* ───────────── Korean ───────────── */
add({
  id: 'hanok', cat: 'korean', name: 'Mái hanok',
  pals: [{ c: ['#F2ECE0', '#3B3F46', '#8C6A4A', '#B5413A'], ink: '#2A2C30' }, { c: ['#1B2433', '#C9CED6', '#7A5A3C', '#E3B04B'], ink: '#EEF1F5' }, { c: ['#E6EFE9', '#2E3B36', '#7B5B44', '#3E7A63'], ink: '#1F2A26' }],
  render: (c) => {
    let s = `<defs>${noiseOverlay(0.14)}</defs>${bg(c[0])}<path d="M10 300 C60 292 90 262 110 250 L190 250 C210 262 240 292 290 300 C250 304 215 300 195 290 L105 290 C85 300 50 304 10 300Z" fill="${c[1]}"/>`;
    for (let x = 116; x < 186; x += 8) s += `<line x1="${x}" y1="252" x2="${x}" y2="288" stroke="${c[0]}" stroke-width="1" opacity=".35"/>`;
    s += `<rect x="96" y="290" width="108" height="10" fill="${c[3]}"/><rect x="104" y="300" width="92" height="70" fill="${c[2]}"/>`;
    for (let x = 112; x < 196; x += 14) s += `<rect x="${x}" y="308" width="10" height="54" fill="none" stroke="${c[0]}" stroke-width="1.2" opacity=".7"/>`;
    return s + `<rect x="80" y="370" width="140" height="8" fill="${c[1]}"/>${noise}`;
  },
});
add({
  id: 'norigae', cat: 'korean', name: 'Tua norigae',
  pals: [{ c: ['#F5EEE4', '#B5413A', '#E3B04B', '#2E5A8C'], ink: '#4A1A16' }, { c: ['#16243F', '#E86A92', '#E8C76A', '#7FC8C1'], ink: '#F5EBDD' }, { c: ['#EEF3EC', '#3E7A63', '#D9A441', '#9C3D5A'], ink: '#1F3A2E' }],
  render: (c) => {
    const tassel = (x: number, col: string, len: number) => {
      let g = `<line x1="${x}" y1="160" x2="${x}" y2="230" stroke="${c[2]}" stroke-width="2"/><circle cx="${x}" cy="236" r="10" fill="${c[2]}"/><path d="M${x - 9} 244 L${x + 9} 244 L${x + 6} 260 L${x - 6} 260Z" fill="${col}"/>`;
      for (let k = -6; k <= 6; k += 2) g += `<line x1="${x + k * 0.8}" y1="260" x2="${x + k * 1.4}" y2="${260 + len}" stroke="${col}" stroke-width="1.6"/>`;
      return g;
    };
    return `${bg(c[0])}<path d="M100 160 Q150 130 200 160" stroke="${c[2]}" stroke-width="3" fill="none"/><circle cx="150" cy="146" r="8" fill="${c[3]}"/>${tassel(110, c[1], 120)}${tassel(150, c[3], 140)}${tassel(190, c[1], 120)}`;
  },
});
add({
  id: 'hanji', cat: 'korean', name: 'Giấy hanji',
  pals: [{ c: ['#F3EBDB', '#D9CDB4', '#B5413A'], ink: '#3A2E1E' }, { c: ['#E6E0D2', '#C2B8A2', '#2E5A8C'], ink: '#2A2418' }, { c: ['#EBDDD5', '#CDB8AB', '#7A2E3A'], ink: '#3A2420' }],
  render: (c, r) => {
    let s = `<defs><filter id="fb"><feTurbulence type="fractalNoise" baseFrequency="0.04 0.9" numOctaves="3" seed="6"/><feColorMatrix values="0 0 0 0 .4  0 0 0 0 .35  0 0 0 0 .25  0 0 0 .22 0"/></filter></defs>${bg(c[0])}<rect width="300" height="420" filter="url(#fb)"/>`;
    for (let i = 0; i < 60; i++) {
      const x = r() * 300, y = r() * 420, l = 8 + r() * 26, a = r() * Math.PI;
      s += `<path d="M${f(x)} ${f(y)} q${f(Math.cos(a) * l * 0.5)} ${f(Math.sin(a) * l * 0.5 + 3)} ${f(Math.cos(a) * l)} ${f(Math.sin(a) * l)}" stroke="${c[1]}" stroke-width=".7" fill="none"/>`;
    }
    return s + `<rect x="226" y="350" width="36" height="36" rx="3" fill="${c[2]}" opacity=".9"/><rect x="231" y="355" width="26" height="26" rx="2" fill="none" stroke="${c[0]}" stroke-width="1.6"/><path d="M238 362h12M244 362v12M238 374h12" stroke="${c[0]}" stroke-width="1.6"/>`;
  },
});
add({
  id: 'chaekgeori', cat: 'korean', name: 'Kệ sách',
  pals: [{ c: ['#F2EADB', '#6B4A33', '#2E5A8C', '#B5413A', '#3E7A63', '#E3B04B'], ink: '#3A2617' }, { c: ['#1C2230', '#8C6A4A', '#7FA7D9', '#E8846B', '#7FC8A9', '#E8C76A'], ink: '#F1E9DA' }, { c: ['#EEF1EA', '#4F5B46', '#5D7FB8', '#C4553A', '#6B9C7A', '#D9A441'], ink: '#26301E' }],
  render: (c) => {
    let s = `${bg(c[0])}<rect x="40" y="200" width="220" height="200" fill="none" stroke="${c[1]}" stroke-width="6"/><line x1="40" x2="260" y1="300" y2="300" stroke="${c[1]}" stroke-width="6"/><line x1="150" x2="150" y1="200" y2="400" stroke="${c[1]}" stroke-width="6"/>`;
    const books = [[50, 2, 22], [58, 3, 18], [66, 4, 26], [74, 5, 14], [82, 2, 30], [90, 3, 20]];
    books.forEach(([y, ci, w], i) => (s += `<rect x="${52 + (i % 2) * 6}" y="${y + 200}" width="${w + 50}" height="7" fill="${c[ci]}"/>`));
    s += `<path d="M180 296 C176 270 186 240 205 236 C224 240 234 270 230 296Z" fill="${c[2]}"/><path d="M196 238 L196 226 L214 226 L214 238" fill="none" stroke="${c[2]}" stroke-width="3"/>`;
    s += `<rect x="58" y="350" width="70" height="44" fill="${c[5]}"/><circle cx="93" cy="372" r="10" fill="${c[3]}"/>`;
    s += `<path d="M175 396 C175 360 200 330 230 340 C250 348 250 380 236 396Z" fill="${c[4]}"/>`;
    return s;
  },
});
add({
  id: 'changho', cat: 'korean', name: 'Song cửa changho',
  pals: [{ c: ['#F5EEDF', '#7A5A3C'], ink: '#3A2617' }, { c: ['#20262E', '#C9A86A'], ink: '#EFE4CC' }, { c: ['#EDF1EA', '#4F6B57'], ink: '#24352A' }],
  render: (c) => `<defs><pattern id="ch" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="${c[0]}"/>
  <path d="M0 0H40V40H0Z M20 0V40 M0 20H40 M10 10H30V30H10Z" fill="none" stroke="${c[1]}" stroke-width="2.4"/></pattern>${noiseOverlay(0.15)}</defs>
  <rect width="300" height="420" fill="url(#ch)"/><rect x="14" y="14" width="272" height="392" fill="none" stroke="${c[1]}" stroke-width="10"/>${noise}`,
});
