/** Build a small valid PDF (2 pages, second one rotated landscape) with real text. */
export function makePdf(lines: string[][]): Buffer {
  const objs: string[] = [];
  const pageIds: number[] = [];
  // 1 catalog, 2 pages, 3 font, then per page: page obj + content obj
  let n = 4;
  const pageObjs: string[] = [];
  lines.forEach((pageLines, i) => {
    const content = `BT /F1 20 Tf 60 760 Td 24 TL ${pageLines.map((l) => `(${l}) Tj T*`).join(' ')} ET`;
    const pid = n++, cid = n++;
    pageIds.push(pid);
    const rotate = i === 1 ? ' /Rotate 90' : '';
    pageObjs[pid] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842]${rotate} /Resources << /Font << /F1 3 0 R >> >> /Contents ${cid} 0 R >>`;
    pageObjs[cid] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = `<< /Type /Pages /Kids [${pageIds.map((p) => `${p} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  for (let i = 4; i < n; i++) objs[i] = pageObjs[i];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let i = 1; i < n; i++) {
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${n}\n0000000000 65535 f \n`;
  for (let i = 1; i < n; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
