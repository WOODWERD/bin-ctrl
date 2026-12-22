// Liene test sheet (BN-R61 to BN-R63), Route B. From the approved design's sheet.js: one column of each size at
// full and smaller type, with a measuring frame at the ink-box edge on the framed columns. No marks or icons yet.
import { layout, labelSvg, ROUTES } from './label.js';
import { SHEET } from '../export/sheet.js';

export function testColumns(sizes) {
  const cols = [];
  for (const s of [...sizes].sort((a, b) => a.height - b.height)) {
    if (s.height < 8) cols.push({ s, scale: 1 }, { s, scale: 0.8 }, { s, frame: true });
    else cols.push({ s, scale: 1 }, { s, frame: true });
  }
  return cols;
}
export function testSheet(fonts, samples, sizes, { px = true } = {}) {
  const r = ROUTES.B, artGap = SHEET.gap - 2 * r.art;
  let cols = testColumns(sizes).map((c) => ({ ...c, across: c.s.height + 2 * r.art }));
  const width = () => cols.reduce((t, c) => t + c.across, 0) + (cols.length - 1) * artGap;
  while (width() > SHEET.w && cols.length > 1) cols = cols.filter((c, i) => !(c.scale && c.scale < 1 && i)); // drop the smaller-type column if it doesn't fit
  const down = Math.max(...cols.map((c) => c.s.width)) + 2 * r.art, rows = Math.floor((SHEET.h + artGap) / (down + artGap));
  const totalY = rows * down + (rows - 1) * artGap;
  let x = (SHEET.w - width()) / 2, n = 0;
  const parts = [];
  for (const c of cols) {
    for (let i = 0; i < rows; i++) {
      const y = (SHEET.h - totalY) / 2 + i * (down + artGap);
      const b = samples[n++ % samples.length];
      const L = layout(fonts, b, { h: c.s.height, w: c.s.width }, 'B', { scale: c.scale });
      const art = `<rect x="${-r.art}" y="${-r.art}" width="${c.s.width + 2 * r.art}" height="${c.s.height + 2 * r.art}" fill="#fff"/>`;
      parts.push(`<g transform="translate(${x + r.art + c.s.height} ${y + r.art}) rotate(90)">${art}${labelSvg(L, { ground: 'none', frame: c.frame })}</g>`);
    }
    x += c.across + artGap;
  }
  const dims = px ? `width="${SHEET.px.w}" height="${SHEET.px.h}"` : `width="${SHEET.w}mm" height="${SHEET.h}mm"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" ${dims} viewBox="0 0 ${SHEET.w} ${SHEET.h}">${parts.join('')}</svg>`;
}
export const TEST_NAME = 'BinCtrl_Test_B.png';
export const TEST_STEPS = (sizes, date) => `Bin Ctrl test sheet, Route B (Liene, bleed, border -1) · ${date}

1. Open Liene Photo on the Mac and import ${TEST_NAME}.
2. Lock aspect. Type W 90, H 170, X 0, Y 0.
3. Cutting mode: Separate (not Overall). Border: -1.
   Liene recommends 1.0 and up. Border -1 was confirmed on File Ctrl's coloured labels at 25 x 47, not yet at 6 mm.
4. Do not use AI remove background.
5. Print and cut one sheet.

Columns, left to right: ${testColumns(sizes).map((c) => `${c.s.height} mm${c.frame ? ' with frame' : c.scale < 1 ? ' at 80 % type' : ''}`).join(', ')}.
No marks or icons yet: Icon Ctrl's REV N marks aren't made, so the sheet prints without them.

Measure with calipers, to 0.2 mm, and type the results into Test results in Bin Ctrl:
- Finished size of one sticker per size: target ${sizes.map((s) => `${s.width} x ${s.height}`).join(', ')}, within 0.3.
- On the framed stickers: the gap from the cut edge to the black frame on each side. Target 0.75 on every side.
  The difference between opposite sides is the drift. It passes under 0.75.
- Corners: square or rounded.
- Peel: does every sticker lift in one piece?
- Stick one of each on a bin in a drawer: can you read the size line at arm's length?
`;
