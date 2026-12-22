// Office printer PDF (BN-R70 to BN-R73): vector, labels at finished size, upright, edge to edge.
// Rows of one height run across in bands; crop marks in the margin, 5 long and 2 clear; a 50 mm scale bar.
import { BAR_W, isDriveMark, discPath } from '../label/label.js';

export const PAGES = { letter: { key: 'letter', name: 'Letter', w: 215.9, h: 279.4 }, a4: { key: 'a4', name: 'A4', w: 210, h: 297 } };
export const MARGIN = 12.7, MARK = { len: 5, clear: 2 };
export const pdfName = (page) => `BinCtrl_Labels_${PAGES[page].name}.pdf`;

// Pure: where every label goes. items: [{ h, w, ... }] in print order, copies repeated.
export function pdfLayout(items, page) {
  const P = PAGES[page], usableW = P.w - 2 * MARGIN, usableH = P.h - 2 * MARGIN;
  const pages = []; let pg = null, row = null;
  const newPage = () => { pg = { rows: [], cells: [] }; pages.push(pg); };
  for (const it of items) {
    const cols = Math.floor(usableW / it.w);
    if (!row || row.h !== it.h || row.w !== it.w || row.n >= cols) {
      const top = pg ? pg.rows.reduce((t, r) => t + r.h, 0) : 0;
      if (!pg || top + it.h > usableH + 1e-6) newPage();
      const y = MARGIN + pg.rows.reduce((t, r) => t + r.h, 0);
      row = { y, h: it.h, w: it.w, cols, n: 0 }; pg.rows.push(row);
    }
    const x0 = (P.w - row.cols * row.w) / 2;
    pg.cells.push({ it, x: x0 + row.n * row.w, y: row.y, w: row.w, h: row.h });
    row.n++;
  }
  for (const p of pages) { const w = p.rows[0]?.w || 36, cols = p.rows[0]?.cols || 5; p.x0 = (P.w - cols * w) / 2; p.gridW = cols * w; p.gridH = p.rows.reduce((t, r) => t + r.h, 0); }
  return { page: P, pages };
}

const PT = 72 / 25.4;
const rgb = (lib, h) => lib.rgb(...[1, 3, 5].map((i) => parseInt(h.length === 4 ? h[Math.ceil(i / 2)].repeat(2) : h.slice(i, i + 2), 16) / 255));

// prep(it) gives the prepared label (label/render.js prepare). Text is drawn as vector paths.
export async function buildPdf(lib, items, prep, page) {
  const { page: P, pages } = pdfLayout(items, page);
  const doc = await lib.PDFDocument.create();
  doc.setTitle('Bin Ctrl labels'); doc.setCreator('Bin Ctrl');
  const W = P.w * PT, H = P.h * PT, mark = lib.rgb(0.063, 0.063, 0.063);
  const line = (p, x1, y1, x2, y2) => p.drawLine({ start: { x: x1 * PT, y: H - y1 * PT }, end: { x: x2 * PT, y: H - y2 * PT }, thickness: 0.35, color: mark });
  for (const pg of pages) {
    const p = doc.addPage([W, H]);
    for (const c of pg.cells) {
      const pr = prep(c.it), L = pr.L;
      if (pr.ground !== '#fff') p.drawRectangle({ x: c.x * PT, y: H - (c.y + c.h) * PT, width: c.w * PT, height: c.h * PT, color: rgb(lib, pr.ground) });
      if (pr.bar && L.bar) p.drawRectangle({ x: c.x * PT, y: H - (c.y + c.h) * PT, width: (L.bar.x + BAR_W) * PT, height: c.h * PT, color: rgb(lib, pr.bar.hex) });
      for (const d of L.paths) if (d) p.drawSvgPath(d, { x: c.x * PT, y: H - c.y * PT, scale: PT, color: rgb(lib, pr.ink), borderWidth: 0 });
      // Marks: the baked 24-unit path, scaled into its slot (BN-R40)
      // A drive mark: its disc laid in the recess colour, then the mark in the disc colour (BN-R105, BN-R106)
      for (const m of L.slots) {
        if (!pr.marks || m.small || !pr.marks[m.key]) continue;
        const d = pr.marks[m.key], at = { x: (c.x + m.x) * PT, y: H - (c.y + m.y) * PT, scale: (m.s / 24) * PT };
        if (pr.disc && isDriveMark(m.key)) {
          p.drawSvgPath(discPath(d), { ...at, color: rgb(lib, pr.disc.recess), borderWidth: 0 });
          p.drawSvgPath(d, { ...at, color: rgb(lib, pr.disc.fill), borderWidth: 0 });
        } else p.drawSvgPath(d, { ...at, color: rgb(lib, pr.ink), borderWidth: 0 });
      }
    }
    // Crop marks on every cut line, in the margin only (BN-R71)
    const xs = new Set(pg.cells.map((c) => +c.x.toFixed(3)).concat(pg.cells.map((c) => +(c.x + c.w).toFixed(3))));
    const top = MARGIN, bot = MARGIN + pg.gridH;
    for (const x of xs) { line(p, x, top - MARK.clear - MARK.len, x, top - MARK.clear); line(p, x, bot + MARK.clear, x, bot + MARK.clear + MARK.len); }
    const ys = new Set(); pg.rows.forEach((r) => { ys.add(+r.y.toFixed(3)); ys.add(+(r.y + r.h).toFixed(3)); });
    const left = Math.min(...pg.cells.map((c) => c.x)), right = Math.max(...pg.cells.map((c) => c.x + c.w));
    for (const y of ys) { line(p, left - MARK.clear - MARK.len, y, left - MARK.clear, y); line(p, right + MARK.clear, y, right + MARK.clear + MARK.len, y); }
    // 50 mm scale bar, upright in the left margin outside the crop marks, its words in the top margin (BN-R73)
    const bx = Math.max(4, left - MARK.clear - MARK.len - 3.5);
    line(p, bx, top, bx, top + 50); line(p, bx - 1, top, bx + 1, top); line(p, bx - 1, top + 50, bx + 1, top + 50);
    // The words run down beside the bar, between it and the crop marks, well clear of the paper edge
    p.drawText('50 mm. Print at 100 %.', { x: (bx + 1.3) * PT, y: H - (top + 1) * PT, size: 6, color: mark, rotate: lib.degrees(-90) });
  }
  return doc.save();
}
