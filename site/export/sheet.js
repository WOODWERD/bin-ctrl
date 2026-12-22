// Liene sheets (BN-R50 to BN-R58), Route B only. Pure layout, then SVG in mm on a 90 × 170 sheet.
// Labels turn so their width runs along the 170 side, in columns across the 90 side (BN-R52).
import { labelArt } from '../label/render.js';

export const SHEET = { w: 90, h: 170, gap: 4, px: { w: 1063, h: 2008 } };  // 300 dpi
export const ROUTE_B = { art: 1 };                                         // border −1: art is finished + 1 each side
const artGap = SHEET.gap - 2 * ROUTE_B.art;                                // 2 between art shapes

export const perColumn = (w) => Math.floor((SHEET.h + artGap) / (w + 2 * ROUTE_B.art + artGap));
export const colWidth = (h) => h + 2 * ROUTE_B.art;

// items: [{ h, w, ... }] in print order, copies already repeated. A column holds one height (BN-R53);
// a column is filled before the next starts, and a new height starts a new column.
export function packSheets(items) {
  const sheets = []; let sheet = null, col = null;
  const used = (s) => s.cols.reduce((t, c) => t + colWidth(c.h), 0) + Math.max(0, s.cols.length - 1) * artGap;
  for (const it of items) {
    if (!col || col.h !== it.h || col.w !== it.w || col.items.length >= perColumn(it.w)) {
      if (!sheet || used(sheet) + artGap + colWidth(it.h) > SHEET.w) { sheet = { cols: [] }; sheets.push(sheet); }
      col = { h: it.h, w: it.w, items: [] }; sheet.cols.push(col);
    }
    col.items.push(it);
  }
  return sheets;
}

// Where each sticker goes, in mm: the finished label's top-left before it is turned
export function placeSheet(sheet) {
  const totalX = sheet.cols.reduce((t, c) => t + colWidth(c.h), 0) + (sheet.cols.length - 1) * artGap;
  let x = (SHEET.w - totalX) / 2;
  const out = [];
  for (const c of sheet.cols) {
    const n = perColumn(c.w), down = c.w + 2 * ROUTE_B.art;
    const y0 = (SHEET.h - (n * down + (n - 1) * artGap)) / 2;       // a short column keeps its places (SPEC section 8)
    c.items.forEach((it, i) => out.push({ it, x: x + ROUTE_B.art, y: y0 + i * (down + artGap) + ROUTE_B.art, h: c.h, w: c.w }));
    x += colWidth(c.h) + artGap;
  }
  return out;
}

// One sheet: art shapes on transparent, turned 90°. prep(it) gives the prepared label for an item.
export function sheetSvg(sheet, prep, { px = true } = {}) {
  const parts = placeSheet(sheet).map((s) => `<g transform="translate(${(s.x + s.h).toFixed(3)} ${s.y.toFixed(3)}) rotate(90)">${labelArt(prep(s.it), ROUTE_B.art)}</g>`);
  const dims = px ? `width="${SHEET.px.w}" height="${SHEET.px.h}"` : `width="${SHEET.w}mm" height="${SHEET.h}mm"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" ${dims} viewBox="0 0 ${SHEET.w} ${SHEET.h}">${parts.join('')}</svg>`;
}

export const sheetName = (i, n) => `BinCtrl_Sheet_B_${i + 1}-of-${n}.png`;

export const PRINT_TXT = (n, date) => `Bin Ctrl · Liene PixCut S1 · ${n} ${n === 1 ? 'sheet' : 'sheets'} · ${date}

For each sheet:
1. Open Liene Photo on the Mac and import the PNG.
2. Lock aspect. Type W 90, H 170, X 0, Y 0.
3. Cutting mode: Separate (not Overall). Border: -1.
4. Do not use AI remove background.
5. Print and cut.

Print one test sheet before a full run.
`;
