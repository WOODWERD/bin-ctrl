// Marks and part icons from Icon Ctrl (BN-R40 to BN-R46).
// marks/draft/ holds REV N's head, drive and part marks, shown before approval by Drew's choice
// ("Yes, show them", 2026-12-21) and labelled as drafts wherever they are used. They must not ship in a
// public release until Icon Ctrl's IC-R97 print check passes. On approval, move each file to marks/icons/
// and change its status here; nothing else changes.
// marks/icons/ holds whole-part icons from Icon Ctrl's public x0.0.12 release (Hardware group).

export const MARKS = {
  'mark-drive-cross': 'draft', 'mark-drive-cross-ticks': 'draft', 'mark-drive-hex': 'draft', 'mark-drive-slot': 'draft', 'mark-drive-square': 'draft', 'mark-drive-star': 'draft',
  'mark-head-button': 'draft', 'mark-head-flat': 'draft', 'mark-head-hex': 'draft', 'mark-head-pan': 'draft', 'mark-head-socket': 'draft',
  'mark-top-insert': 'draft',
  'mark-part-insert': 'draft', 'mark-part-nut': 'draft', 'mark-part-standoff': 'draft', 'mark-part-washer': 'draft',
  'screw-socket': 'icon', 'screw-machine': 'icon', bolt: 'icon', 'screw-set': 'icon', 'nut-hex': 'icon', 'nut-wing': 'icon', 'nut-cap': 'icon', washer: 'icon', 'threaded-insert': 'icon'
};
export const markFile = (key) => `marks/${MARKS[key] === 'draft' ? 'draft' : 'icons'}/${key}.svg`;
export const isDraft = (key) => MARKS[key] === 'draft';

// What each key is called in a readout
export const MARK_NAME = {
  'mark-drive-cross': 'Phillips drive', 'mark-drive-cross-ticks': 'Pozidriv drive', 'mark-drive-hex': 'hex drive', 'mark-drive-slot': 'slot drive', 'mark-drive-square': 'square drive', 'mark-drive-star': '6-lobe drive',
  'mark-head-button': 'button head', 'mark-head-flat': 'flat head', 'mark-head-hex': 'hex head', 'mark-head-pan': 'pan head', 'mark-head-socket': 'socket head',
  'mark-top-insert': 'insert top view',
  'mark-part-insert': 'insert', 'mark-part-nut': 'nut', 'mark-part-standoff': 'standoff', 'mark-part-washer': 'washer',
  'screw-socket': 'socket screw icon', 'screw-machine': 'pan screw icon', 'screw-button': 'button screw icon', 'screw-flat': 'flat screw icon', bolt: 'bolt icon', 'screw-set': 'set screw icon',
  'nut-hex': 'nut icon', 'nut-wing': 'wing nut icon', 'nut-cap': 'cap nut icon', washer: 'washer icon', 'threaded-insert': 'insert icon', standoff: 'standoff icon'
};

// Icon Ctrl's files are one path with one transform: translate(a b) scale(s -s) translate(0 c), using M, m, c, l
// and z. Bake the transform in, so the same absolute path draws in an SVG (in a 24 × 24 box) and in the PDF.
export function bakeMark(svg) {
  const d = svg.match(/\sd="([^"]+)"/)?.[1];
  const tf = svg.match(/transform="([^"]+)"/)?.[1] || '';
  if (!d || /[^MmLlCcZz\d\s.,eE-]/.test(d)) return null;     // a command this reader doesn't handle: leave the mark out
  let a = 0, b = 0, sx = 1, sy = 1, c = 0, e = 0;
  const m = tf.match(/^translate\(([-\d.]+)[ ,]+([-\d.]+)\)\s*scale\(([-\d.]+)[ ,]+([-\d.]+)\)\s*translate\(([-\d.]+)[ ,]+([-\d.]+)\)$/);
  if (m) [a, b, sx, sy, e, c] = m.slice(1).map(Number);
  else if (tf) return null;                                   // a shape this reader doesn't know: leave it out
  const X = (x) => a + sx * (x + e), Y = (y) => b + sy * (y + c);
  const toks = d.match(/[MmLlCcZz]|-?\d*\.?\d+(?:e-?\d+)?/g);
  const out = []; let cmd = null, x = 0, y = 0, sx0 = 0, sy0 = 0, i = 0;
  const n = () => +toks[i++];
  const f = (v) => +v.toFixed(3);
  while (i < toks.length) {
    if (/[A-Za-z]/.test(toks[i])) cmd = toks[i++];
    if (cmd === 'Z' || cmd === 'z') { out.push('Z'); x = sx0; y = sy0; cmd = null; continue; }
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    if (C === 'M' || C === 'L') {
      const px = n(), py = n(); x = rel ? x + px : px; y = rel ? y + py : py;
      out.push(`${C === 'M' ? 'M' : 'L'}${f(X(x))} ${f(Y(y))}`);
      if (C === 'M') { sx0 = x; sy0 = y; cmd = rel ? 'l' : 'L'; }   // more pairs after a move are lines
    } else if (C === 'C') {
      const p = [n(), n(), n(), n(), n(), n()];
      const q = rel ? p.map((v, k) => v + (k % 2 ? y : x)) : p;
      out.push(`C${f(X(q[0]))} ${f(Y(q[1]))} ${f(X(q[2]))} ${f(Y(q[3]))} ${f(X(q[4]))} ${f(Y(q[5]))}`);
      x = q[4]; y = q[5];
    } else return null;
  }
  return out.join('');
}

// Load every mark: read(path) gives the file's text (fetch in the browser, readFileSync in tests).
// A file that is missing or unreadable is simply absent, so its labels print text only (BN-R40).
export async function loadMarks(read) {
  const map = {};
  await Promise.all(Object.keys(MARKS).map(async (k) => { try { const d = bakeMark(await read(markFile(k))); if (d) map[k] = d; } catch { /* absent */ } }));
  return map;
}
