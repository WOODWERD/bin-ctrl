// Labels, sheets, the PDF and D11 rasters (BN-A09 to BN-A30, BN-A73). Fonts and pdf-lib are the vendored copies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as c from '../site/core.js';
import { parseFonts } from '../site/label/fonts.js';
import { prepare, labelFile } from '../site/label/render.js';
import { packSheets, placeSheet, sheetSvg, SHEET, perColumn } from '../site/export/sheet.js';
import { pdfLayout, buildPdf, MARGIN } from '../site/export/pdf.js';
import { oneBit, DOTS } from '../site/export/d11.js';

const site = new URL('../site/', import.meta.url);
const fonts = parseFonts(readFileSync(new URL('fonts/InterTight-700.ttf', site)).buffer, readFileSync(new URL('fonts/InterTight-400.ttf', site)).buffer);
const PDFLib = createRequire(import.meta.url)('../site/vendor/pdf-lib.min.js');
const sizes = c.DEFAULT_SIZES();
const M = (size, len, extra = {}) => c.makeLabel({ kind: 'screw', thread: { system: 'metric', size, pitch: null }, length: len ? { value: len, unit: 'mm' } : null, ...extra });
const set = { colourRule: 'wera', sizeBar: false };

test('BN-A09 a 6 mm M3 × 20 socket label on Route B: one line, ink inside 34.5 × 4.5', () => {
  const p = prepare(fonts, M('M3', '20', { head: 'socket', drive: 'hex', size: '6' }), sizes, 'B', set);
  assert.deepEqual(p.L.text.map((t) => t.text), ['M3 × 20']);
  assert.deepEqual([p.L.box.w, p.L.box.h], [34.5, 4.5]);
  const bb = fonts.bold.getPath(p.L.text[0].text, p.L.box.x, p.L.text[0].base, p.L.text[0].cap / (1490 / 2048)).getBoundingBox();
  // Round glyphs (3, 0) overshoot the cap height and baseline by about 1.3 %, as every typeface does: 0.06 mm here
  const o = 0.1;
  assert.ok(bb.x1 >= p.L.box.x - o && bb.x2 <= p.L.box.x + p.L.box.w + o && bb.y1 >= p.L.box.y - o && bb.y2 <= p.L.box.y + p.L.box.h + o, JSON.stringify(bb));
});

test('BN-A12 a 6 mm M3 nut reads M3 nut', () => {
  const p = prepare(fonts, c.makeLabel({ kind: 'nut', thread: { system: 'metric', size: 'M3', pitch: null }, size: '6' }), sizes, 'B', set);
  assert.equal(p.L.text[0].text, 'M3 nut');
});

// Spec question: BN-A13 was written for 30 wide. At 36 wide the line fits at 11.5 pt, so nothing holds it.
test('BN-A13 M2.5 × 0.45 × 12 at 6 mm is held by BN-K03', { todo: 'fits at 11.5 pt on a 36 wide label; BN-A13 needs Drew to restate it' }, () => {
  const l = M('M2.5', '12', { thread: { system: 'metric', size: 'M2.5', pitch: '0.45' }, size: '6', head: 'socket' });
  const p = prepare(fonts, l, sizes, 'B', { ...set, sizeBar: true });
  const ch = c.checks(l, { sizes, layoutNotes: p.L.notes, text: p.L.text, fonts });
  assert.ok(ch.some((x) => x.id === 'BN-K03' && x.hold), JSON.stringify(ch));
});

test('BN-A20 36 labels of 6 × 36: one sheet, 9 columns of 4, nothing outside 90 × 170', () => {
  const items = Array.from({ length: 36 }, () => ({ h: 6, w: 36 }));
  const sheets = packSheets(items);
  assert.equal(sheets.length, 1);
  assert.equal(sheets[0].cols.length, 9); assert.ok(sheets[0].cols.every((col) => col.items.length === 4));
  const at = placeSheet(sheets[0]);
  for (const s of at) { // the art shape, turned: s.h across, s.w down, 1 mm round the finished sticker
    assert.ok(s.x - 1 >= -1e-9 && s.x + s.h + 1 <= SHEET.w + 1e-9 && s.y - 1 >= -1e-9 && s.y + s.w + 1 <= SHEET.h + 1e-9);
  }
  const xs = [...new Set(at.map((s) => +s.x.toFixed(3)))].sort((a, b) => a - b);
  assert.ok(xs.slice(1).every((x, i) => Math.abs(x - xs[i] - 10) < 1e-9), 'finished stickers 4 apart across: 6 + 4');
  const ys = [...new Set(at.map((s) => +s.y.toFixed(3)))].sort((a, b) => a - b);
  assert.ok(ys.slice(1).every((y, i) => Math.abs(y - ys[i] - 40) < 1e-9), 'and 4 apart down: 36 + 4');
  assert.equal(perColumn(36), 4);
  assert.deepEqual([6, 9, 12].map((h) => packSheets(Array.from({ length: 60 }, () => ({ h, w: 36 })))[0].cols.length), [9, 7, 5]);
  const svg = sheetSvg(sheets[0], () => prepare(fonts, M('M3', '8', { size: '6' }), sizes, 'B', set));
  assert.match(svg, /width="1063" height="2008" viewBox="0 0 90 170"/);
});

test('A new height starts a new column', () => {
  const s = packSheets([{ h: 9, w: 36 }, { h: 9, w: 36 }, { h: 12, w: 36 }]);
  assert.deepEqual(s[0].cols.map((col) => [col.h, col.items.length]), [[9, 2], [12, 1]]);
});

test('BN-A23 Route B, a 6 × 36 label: art shape 38 × 8, shapes 2 apart', () => {
  const p = prepare(fonts, M('M3', '8', { size: '6', drive: 'hex' }), sizes, 'B', set);
  const svg = sheetSvg({ cols: [{ h: 6, w: 36, items: [{}, {}] }] }, () => p);
  const rects = [...svg.matchAll(/<rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="#1565C0"/g)].map((m) => m.slice(1).map(Number));
  assert.ok(rects.length >= 2);
  assert.deepEqual(rects[0].slice(2), [38, 8]);
  const at = placeSheet({ cols: [{ h: 6, w: 36, items: [{}, {}] }] });
  assert.equal(+(at[1].y - 1 - (at[0].y + 36 + 1)).toFixed(6), 2);
});

test('BN-A30 300 labels of 6 mm on Letter: two pages, 210 then 90, edge to edge', async () => {
  const items = Array.from({ length: 300 }, () => ({ h: 6, w: 36, l: M('M3', '8', { size: '6' }) }));
  const L = pdfLayout(items, 'letter');
  assert.deepEqual(L.pages.map((p) => p.cells.length), [210, 90]);
  const row = L.pages[0].cells.filter((c2) => c2.y === L.pages[0].cells[0].y);
  assert.equal(row.length, 5);
  assert.ok(row.slice(1).every((c2, i) => Math.abs(c2.x - (row[i].x + 36)) < 1e-9), 'no gap between labels');
  assert.ok(L.pages[0].cells.every((c2) => c2.y >= MARGIN - 1e-9 && c2.y + c2.h <= 279.4 - MARGIN + 1e-9));
  assert.deepEqual(['letter', 'a4'].flatMap((pg) => [6, 9, 12].map((h) => pdfLayout(Array.from({ length: 400 }, () => ({ h, w: 36 })), pg).pages[0].cells.length)), [210, 140, 105, 225, 150, 110]);
  const bytes = await buildPdf(PDFLib, items, (x) => prepare(fonts, x.l, sizes, 'PDF', set), 'letter');
  const doc = await PDFLib.PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 2);
  assert.deepEqual([doc.getPage(0).getWidth(), doc.getPage(0).getHeight()].map((v) => Math.round(v)), [612, 792]);
});

test('BN-A73 the D11 raster is pure black or white, 240 × 96 on the band', () => {
  assert.deepEqual(DOTS, { w: 240, h: 96 });
  const px = new Uint8ClampedArray([0, 0, 0, 255, 120, 130, 140, 255, 200, 200, 200, 255, 10, 10, 10, 0, 90, 90, 90, 128]);
  oneBit(px);
  for (let i = 0; i < px.length; i += 4) { assert.ok(px[i] === 0 || px[i] === 255); assert.equal(px[i], px[i + 1]); assert.equal(px[i + 3], 255); }
  const p = prepare(fonts, M('M3', '8', { head: 'socket', drive: 'hex', size: '6' }), sizes, 'D11', { colourRule: 'wera', sizeBar: true });
  assert.deepEqual([p.ground, p.ink, p.bar], ['#fff', '#000', null], 'the D11 is black only, no colour and no bar');
  assert.equal(p.L.trim, undefined, 'no trim line (BN-R102 withdrawn)');
  assert.equal(p.L.h, 12, 'the label fills the 12 mm band');
  assert.ok(!labelFile(p).includes('height="0.25"'), 'no trim line drawn');
});

test('BN-R101 inch threads ladder with metric: same colour as the nearest metric thread', async () => {
  const { barFor, WERA_HEX_KEY, INCH_FOR_RUNG, rungForInch } = await import('../site/label/colour.js');
  const U = (size) => ({ thread: { system: 'unified', size, tpi: 32 } });
  for (const [inch, m] of [['#2', '2'], ['#4', '3'], ['#8', '4'], ['#10', '5'], ['1/4', '6'], ['5/16', '8'], ['3/8', '10']]) {
    assert.equal(barFor(U(inch)).hex, WERA_HEX_KEY[m].hex, inch);
    assert.equal(rungForInch(INCH_FOR_RUNG[m]), m, `legend pair M${m}`);
  }
  assert.equal(barFor(U('#10')).why, '#10, as M5');
  assert.equal(barFor(U('1/2')), null, 'no rung near 1/2 inch');
});

// Add label makes a blank label; Import can bring half-filled rows. Every route must lay them out
// and hold them (BN-K01), never throw: a throw here stopped Add label and Import in x0.0.1 before release.
test('Blank and half-filled labels lay out on every route and are held, not thrown', () => {
  const half = [c.makeLabel({}), c.makeLabel({ kind: 'nut' }), c.makeLabel({ kind: 'washer', material: 'brass' }),
    c.makeLabel({ length: { value: '10', unit: 'mm' } }), c.makeLabel({ thread: { system: null, raw: '3mm' } }), c.makeLabel({ thread: { system: 'unified', size: null } })];
  for (const l of half) for (const route of ['B', 'PDF', 'D11']) {
    const p = prepare(fonts, l, sizes, route, { colourRule: 'wera', sizeBar: true });
    assert.ok(labelFile(p).length > 0);
    const ch = c.checks(l, { sizes, layoutNotes: p.L.notes, text: p.L.text, fonts });
    assert.ok(ch.some((x) => x.hold && (x.id === 'BN-K01' || x.id === 'BN-K02')), `${JSON.stringify(l.thread)} is held`);
  }
});

test('Add label and Import, from an empty list and a full one: every label lays out and checks', () => {
  const template = c.readCsv(readFileSync(new URL('bin-ctrl-template.csv', site), 'utf8'));
  const catalogue = ['18-8 Stainless Steel Socket Head Screw, M3 x 0.5 mm Thread, 8 mm Long, Packs of 100',
    'Brass Heat-Set Threaded Inserts for Plastic, Flanged Profile, M5 x 0.8mm Size, 9.5mm Installed Length, Packs of 50',
    'Zinc-Plated Steel Hex Nut, Low-Strength, M5 x 0.8 mm Thread, Packs of 100'].map((t) => c.makeLabel(c.parseLine(t).fields));
  const runs = { empty: [], full: template.labels.map((l) => ({ ...l })) };
  for (const [name, list] of Object.entries(runs)) {
    list.push(c.makeLabel({}));                      // Add label
    list.push(...c.readCsv(c.toCsv(template.labels)).labels, ...catalogue); // Import
    for (const l of list) {
      const p = prepare(fonts, l, sizes, 'B', set);
      c.checks(l, { sizes, layoutNotes: p.L.notes, text: p.L.text, fonts });
    }
    const ok = list.filter((l) => l.thread?.size);
    assert.equal(list.length - ok.length, 1, `${name}: only the blank label lacks a thread`);
    assert.ok(packSheets(ok.map((l) => prepare(fonts, l, sizes, 'B', set)), sizes).length >= 1, `${name}: the rest pack onto a sheet`);
  }
});

// ---------- BN-R103 overrides ----------
import { readFileSync as rf } from 'node:fs';
import { contrast } from '../site/label/colour.js';
const PH = (extra = {}) => M('M3', '10', { head: 'flat', drive: 'cross-ph', size: '9', ...extra });

test('BN-R103 a Colour override holds when the list switches between Wera and White', () => {
  const l = PH({ colour: 'hex' });
  for (const rule of ['wera', 'white']) {
    const p = prepare(fonts, l, sizes, 'B', { colourRule: rule, sizeBar: true });
    assert.equal(p.ground, '#1565C0', rule); assert.equal(p.colour.why, 'your choice'); assert.equal(p.chosen, true);
  }
  const w = PH({ colour: 'white' });
  const pw = prepare(fonts, w, sizes, 'B', { colourRule: 'wera', sizeBar: true });
  assert.equal(pw.ground, '#fff'); assert.equal(pw.chosen, true);
  const auto = prepare(fonts, PH(), sizes, 'B', { colourRule: 'white', sizeBar: true });
  assert.equal(auto.ground, '#fff'); assert.equal(auto.chosen, false);
});

test('BN-R103 a Thread bar override: a chosen colour holds with the bar setting off, None removes it', () => {
  const on = prepare(fonts, PH({ bar: '5' }), sizes, 'B', { colourRule: 'wera', sizeBar: false });
  assert.equal(on.bar.hex, '#F08A24'); assert.equal(on.bar.why, 'your choice'); assert.ok(on.L.bar);
  const none = prepare(fonts, PH({ bar: 'none' }), sizes, 'B', { colourRule: 'wera', sizeBar: true });
  assert.equal(none.bar, null); assert.ok(!none.L.bar);
  assert.equal(prepare(fonts, PH(), sizes, 'B', { colourRule: 'wera', sizeBar: true }).bar.name, 'Pink');
});

test('BN-R103 ink still follows an overridden ground by contrast (BN-R96)', () => {
  for (const k of ['cross-ph', 'cross-pz', 'torx', 'slot', 'hex']) {
    const p = prepare(fonts, PH({ colour: k, kind: 'nut', drive: null }), sizes, 'B', set);
    const other = p.ink === '#000' ? '#FFFFFF' : '#000000';
    assert.ok(contrast(p.ink === '#000' ? '#101010' : '#FFFFFF', p.ground) >= contrast(other === '#000000' ? '#101010' : other, p.ground), k);
  }
  assert.equal(prepare(fonts, PH({ colour: 'slot' }), sizes, 'B', set).ink, '#000');
  assert.equal(prepare(fonts, PH({ colour: 'cross-pz' }), sizes, 'B', set).ink, '#FFFFFF');
});

test('BN-R103 the D11 ignores both overrides', () => {
  const p = prepare(fonts, PH({ colour: 'torx', bar: '8' }), sizes, 'D11', set);
  assert.equal(p.ground, '#fff'); assert.equal(p.bar, null); assert.equal(p.chosen, false);
});

test('BN-R103 overrides round-trip through CSV, read friendly names and leave Auto blank', () => {
  const ls = [PH({ colour: 'torx', bar: 'none' }), PH({ bar: '2.5' }), PH()];
  const back = c.readCsv(c.toCsv(ls));
  assert.equal(back.held.length, 0);
  assert.deepEqual(back.labels.map((l) => [l.colour, l.bar]), [['torx', 'none'], [null, '2.5'], [null, null]]);
  const csv = 'kind,thread,length,colour,thread_bar\nscrew,M3,8,Phillips,M4\nscrew,M3,8,white,Pink\nscrew,M3,8,auto,\nscrew,M3,8,purple,\n';
  const r = c.readCsv(csv);
  assert.deepEqual(r.labels.slice(0, 3).map((l) => [l.colour, l.bar]), [['cross-ph', '4'], ['white', '3'], [null, null]]);
  assert.equal(r.held.length, 1); assert.match(r.held[0].why.join(), /colour "purple"/);
  const tpl = c.readCsv(rf(new URL('bin-ctrl-template.csv', site), 'utf8'));
  assert.equal(tpl.held.length, 0);
});

test('BN-R103 overrides survive the data file and a bulk change sets every selected label once', () => {
  const ls = [PH({ id: 'a' }), PH({ id: 'b', colour: 'hex' }), PH({ id: 'c' })];
  const ids = new Set(ls.slice(0, 2).map((l) => l.id));
  assert.equal(c.setOnLabels(ls, ids, 'colour', 'hex'), 1);
  assert.equal(c.setOnLabels(ls, ids, 'bar', 'none'), 2);
  assert.equal(c.setOnLabels(ls, ids, 'size', '12'), 2);
  assert.equal(c.setOnLabels(ls, ids, 'status', 'printed'), 2, 'Mark printed sets every selected label');
  assert.equal(c.setOnLabels(ls, ids, 'status', 'printed'), 0, 'already printed counts as no change');
  assert.deepEqual(ls.map((l) => [l.colour, l.bar, l.size]), [['hex', 'none', '12'], ['hex', 'none', '12'], [null, null, '9']]);
  assert.throws(() => c.setOnLabels(ls, ids, 'note', 'x'));
  const doc = { ...c.emptyDoc?.() , labels: ls };
  const r = c.readData(c.writeData(doc));
  assert.deepEqual(r.doc.labels.map((l) => [l.colour, l.bar]), [['hex', 'none'], ['hex', 'none'], [null, null]]);
});

// ---------- Marks: Bin Ctrl's own head, drive and part marks (BN-R40 to BN-R46) ----------
import { loadMarks, bakeMark, MARKS, isDraft } from '../site/label/marks.js';
const mtest = test;
const markMap = await loadMarks(async (f) => rf(new URL(f, site), 'utf8'));
const withSize = (mark) => sizes.map((s) => (s.height >= 9 ? { ...s, mark } : s));
const mset = { colourRule: 'wera', sizeBar: false, marks: markMap };

mtest('Marks: every listed mark and icon loads and bakes to a path in the 24 box', () => {
  assert.equal(Object.keys(markMap).length, Object.keys(MARKS).length);
  for (const [k, d] of Object.entries(markMap)) {
    const nums = d.match(/-?\d*\.?\d+/g).map(Number);
    assert.ok(nums.every((n) => n > -1 && n < 25), k);
  }
  assert.equal(bakeMark('<svg><path d="M0 0 q1 1 2 2z"/></svg>'), null);   // an unknown command is left out, not guessed
});

mtest('Marks: Head and drive puts the drive (top view) over the head profile (side view) at 9 and 12 mm', () => {
  for (const size of ['9', '12']) {
    const p = prepare(fonts, PH({ size }), withSize('auto'), 'B', mset);
    assert.deepEqual(p.drawn, ['mark-drive-cross', 'mark-head-flat'], size);
    const [drive, head] = p.L.slots; assert.ok(drive.y < head.y && head.x === drive.x, size);
    assert.ok(p.L.text[0].text && p.L.paths.length, size);
    assert.ok(labelFile(p).includes('fill-rule="evenodd"'));
    assert.deepEqual(p.missing, []);
  }
});

mtest('Marks: Head and drive or None; an old Part icon setting reads as Head and drive; no Icon Ctrl part icons', () => {
  const sock = M('M3', '20', { head: 'socket', drive: 'hex', size: '12' });
  const head = prepare(fonts, sock, withSize('auto'), 'B', mset);
  const old = prepare(fonts, sock, withSize('icon'), 'B', mset);
  const none = prepare(fonts, sock, withSize('off'), 'B', mset);
  assert.deepEqual(head.drawn, ['mark-drive-hex', 'mark-head-socket']);
  assert.equal(labelFile(old), labelFile(head));
  assert.deepEqual(none.drawn, []); assert.equal(none.L.slots.length, 0);
  assert.notEqual(labelFile(head), labelFile(none));
  assert.ok(none.L.text[0].cap >= head.L.text[0].cap);   // text gets the room back
  assert.ok(Object.keys(MARKS).every((k) => k.startsWith('mark-')));
  const r = c.readData(c.writeData({ ...c.emptyDoc(), sizes: withSize('icon') }));
  assert.ok(r.doc.sizes.every((x) => x.mark === 'auto'));
});

mtest('Marks: a part with no mark prints text only, and the readout names what is missing', () => {
  const flat = PH({ size: '12' });
  const { 'mark-head-flat': _, ...lack } = markMap;
  const p = prepare(fonts, flat, withSize('auto'), 'B', { ...mset, marks: lack });
  assert.deepEqual(p.drawn, ['mark-drive-cross']);
  assert.deepEqual(p.missing, ['mark-head-flat']);
  const k = c.checks(flat, { sizes: withSize('auto'), marks: 'auto', missingMarks: p.missing }).find((x) => x.id === 'BN-K08');
  assert.match(k.text, /^No flat head mark yet/);
  const none = prepare(fonts, PH(), withSize('auto'), 'B', { ...mset, marks: {} });
  assert.deepEqual(none.drawn, []); assert.equal(none.L.slots.length, 0); assert.deepEqual(none.missing, ['mark-head-flat', 'mark-drive-cross']);
  assert.equal(c.checks(PH(), { sizes, marks: 'auto', missingMarks: [] }).find((x) => x.id === 'BN-K08'), undefined);
});

mtest('Marks: drawn on the Liene sheet, the PDF and the D11, in the ink of the ground', async () => {
  const blue = PH({ colour: 'hex', size: '9' });
  const b = prepare(fonts, blue, withSize('auto'), 'B', mset);
  assert.equal(b.ink, '#FFFFFF'); assert.ok(labelFile(b).includes(`<path d="${markMap['mark-head-flat']}" fill="#FFFFFF"`));
  assert.ok(labelFile(b).includes(`<path d="${markMap['mark-drive-cross']}" fill="#fff"`));      // white disc on colour (BN-R106)
  const sheet = sheetSvg(packSheets([{ l: blue, h: 9, w: 36 }])[0], () => b);
  assert.ok(sheet.includes(markMap['mark-head-flat']));
  const d = prepare(fonts, blue, withSize('auto'), 'D11', mset);
  assert.equal(d.ink, '#000'); assert.ok(d.drawn.length === 2); assert.ok(labelFile(d).includes('fill="#000" fill-rule'));
  const it = [{ l: blue, h: 9, w: 36 }];
  const pdf = await buildPdf(PDFLib, it, () => prepare(fonts, blue, withSize('auto'), 'PDF', mset), 'letter');
  const off = await buildPdf(PDFLib, it, () => prepare(fonts, blue, withSize('off'), 'PDF', mset), 'letter');
  assert.ok(pdf.length > off.length + 500);
  assert.ok(!isDraft('mark-head-flat') && !isDraft('mark-drive-cross'));   // approved 2026-12-22
});

mtest('Marks: a nut or washer holds the top spot, the same place as a drive', () => {
  for (const kind of ['nut', 'washer']) {
    const p = prepare(fonts, { ...PH({ size: '9' }), kind, head: null, drive: null, type: 'hex' }, withSize('auto'), 'B', mset);
    const scr = prepare(fonts, PH({ size: '9' }), withSize('auto'), 'B', mset);
    assert.deepEqual(p.drawn, [`mark-part-${kind}`], kind);
    assert.equal(p.L.slots[0].y, scr.L.slots[0].y, kind); assert.equal(p.L.slots[0].x, scr.L.slots[0].x, kind);
  }
});

mtest('Marks: an insert shows its top view over its side view', () => {
  const p = prepare(fonts, { ...PH({ size: '9' }), kind: 'insert', head: null, drive: null }, withSize('auto'), 'B', mset);
  assert.deepEqual(p.drawn, ['mark-top-insert', 'mark-part-insert']);
  const [top, side] = p.L.slots; assert.ok(top.y < side.y);
});

// BN-R105, BN-R106: on white the disc takes the drive colour, recess paper white; on colour the disc is white, recess in the drive colour
const { WERA_PROFILE } = await import('../site/label/colour.js');
const { discPath } = await import('../site/label/label.js');
const fillOf = (f, d) => { const at = f.indexOf(`<path d="${d}" fill=`); return at < 0 ? null : f.slice(at).match(/fill="([^"]+)"/)[1]; };
const discOf = (p, key) => { const f = labelFile(p), d = markMap[key]; return { f, fill: fillOf(f, d), recess: fillOf(f, discPath(d)), stroke: f.includes('stroke="') && /<path[^>]*stroke=/.test(f) }; };
const DRIVE_KEY = { 'cross-ph': 'mark-drive-cross', 'cross-pz': 'mark-drive-cross-ticks', torx: 'mark-drive-star', slot: 'mark-drive-slot', hex: 'mark-drive-hex' };
const W = (drive, extra = {}, rule = 'white', route = 'B') => prepare(fonts, PH({ drive, size: '9', ...extra }), withSize('auto'), route, { ...mset, colourRule: rule });

mtest('BN-R105 on a white ground the disc takes its Wera colour and the recess is paper white', () => {
  for (const [drive, key] of Object.entries(DRIVE_KEY)) {
    const p = W(drive); assert.equal(p.ground, '#fff');
    const d = discOf(p, key);
    assert.equal(d.fill, WERA_PROFILE[drive].hex, drive); assert.equal(d.recess, '#fff', drive);
  }
  const w = W('cross-ph', { colour: 'white' }, 'wera');                  // White by the label's own choice: the same
  assert.equal(discOf(w, 'mark-drive-cross').fill, '#E3261F');
  const head = discOf(W('cross-ph'), 'mark-head-flat');
  assert.equal(head.fill, '#000');                                         // head marks stay in ink
});

mtest('BN-R106 on a coloured ground the disc is paper white and the recess takes the drive colour, no outline', () => {
  for (const [drive, key] of Object.entries(DRIVE_KEY)) {
    const p = W(drive, {}, 'wera'); assert.notEqual(p.ground, '#fff');
    const d = discOf(p, key);
    assert.equal(d.fill, '#fff', drive); assert.equal(d.recess, WERA_PROFILE[drive].hex, drive); assert.ok(!d.stroke, `${drive}: no outline`);
  }
});

mtest('BN-R106 a label with its own Colour follows the ground: white disc, recess in the drive colour', () => {
  const p = W('cross-ph', { colour: 'torx' }, 'white');
  assert.equal(p.ground, WERA_PROFILE.torx.hex); assert.ok(p.chosen);
  const d = discOf(p, 'mark-drive-cross');
  assert.equal(d.fill, '#fff'); assert.equal(d.recess, WERA_PROFILE['cross-ph'].hex);
});

mtest('BN-R106 a square drive: all ink on white, a white disc with a black recess on colour', () => {
  const w = W('square'); assert.equal(w.disc, null); assert.equal(discOf(w, 'mark-drive-square').fill, w.ink);
  for (const colour of ['hex', 'slot']) {                                   // a dark and a light ground
    const p = W('square', { colour }, 'white'); const d = discOf(p, 'mark-drive-square');
    assert.equal(d.fill, '#fff', colour); assert.equal(d.recess, '#000', colour);
  }
});

mtest('BN-R105 the D11 prints the drive mark black', () => {
  const p = W('torx', {}, 'wera', 'D11');
  assert.equal(p.disc, null);
  const d = discOf(p, 'mark-drive-star'); assert.equal(d.fill, '#000'); assert.equal(d.recess, null);
  for (const v of Object.values(WERA_PROFILE)) assert.ok(!labelFile(p).includes(v.hex));
});

mtest('BN-R106 the PDF lays the recess colour under the disc colour', async () => {
  const calls = [], proto = PDFLib.PDFPage.prototype, orig = proto.drawSvgPath;
  proto.drawSvgPath = function (d, o) { calls.push({ d, o }); return orig.call(this, d, o); };
  const hex = (c) => '#' + ['red', 'green', 'blue'].map((k) => Math.round(c[k] * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  try {
    const l = PH({ drive: 'hex', size: '9' }), it = [{ l, h: 9, w: 36 }], d = markMap['mark-drive-hex'], o = discPath(d);
    for (const [rule, under, over] of [['wera', WERA_PROFILE.hex.hex, '#FFFFFF'], ['white', '#FFFFFF', WERA_PROFILE.hex.hex]]) {
      calls.length = 0;
      await buildPdf(PDFLib, it, () => prepare(fonts, l, withSize('auto'), 'PDF', { ...mset, colourRule: rule }), 'letter');
      assert.equal(hex(calls.find((c) => c.d === o).o.color), under, rule); assert.equal(hex(calls.find((c) => c.d === d).o.color), over, rule);
      assert.ok(!calls.some((c) => c.o.borderColor), `${rule}: no outline`);
    }
  } finally { proto.drawSvgPath = orig; }
});

// Thread form (BN-R107, BN-A74)
const U = (extra = {}) => c.makeLabel({ kind: 'screw', thread: { system: 'unified', size: '#4', tpi: 20 }, length: { value: '1/2', unit: 'in' }, head: 'pan', drive: 'torx', ...extra });
const detailOf = (l, size = '9') => prepare(fonts, { ...l, size }, sizes, 'B', set).L.text.map((t) => t.text);
test('BN-A74 a 9 mm #4-20 × 1/2 pan T screw reads Pan · T · Plastic, and Pan · T as Machine', () => {
  assert.deepEqual(detailOf(U({ threadForm: 'plastic' })), ['#4-20 × 1/2″', 'Pan · T · Plastic']);
  assert.deepEqual(detailOf(U()), ['#4-20 × 1/2″', 'Pan · T']);
  assert.deepEqual(detailOf(U({ threadForm: 'plastic', driveSize: '10' }), '12'), ['#4-20 × 1/2″', 'Pan · T10 · Plastic']);
  assert.deepEqual(detailOf(U({ threadForm: 'plastic' }), '6'), ['#4-20 × 1/2″']); // size only
});
test('BN-R107 when the detail line is cut, material goes first, then the drive, and Plastic stays', () => {
  const long = U({ threadForm: 'plastic', driveSize: '10', head: 'low-socket', material: 'stainless-a4', finish: 'black-oxide' });
  const at = (w) => prepare(fonts, { ...long, size: '9' }, [{ key: '9', height: 9, width: w, measured: false, mark: 'auto' }], 'B', set).L.text[1].text;
  assert.equal(at(36), 'Low socket · T10 · Plastic · A4 Black');
  assert.equal(at(24), 'Low socket · T10 · Plastic');
  assert.equal(at(16), 'Low socket · Plastic');
});
test('BN-A74 CSV and paste: plastic imports as Plastic, no column as Machine, Export writes it', () => {
  const head = c.CSV_COLUMNS.join(',');
  assert.ok(head.includes('drive_size,thread_form,type'));
  const row = ',screw,unified,#4,20,1/2,in,Pan,Torx,,plastic,,,,9,auto,,,1,,,';
  const a = c.readCsv(`${head}\n${row}\n`).labels[0];
  assert.equal(a.threadForm, 'plastic');
  const b = c.readCsv('kind,thread,pitch_or_tpi,length,length_unit,head,drive\nscrew,#4,20,1/2,in,Pan,Torx\n').labels[0];
  assert.equal(b.threadForm, null);
  const out = c.toCsv([a, b]).split('\n');
  const col = c.CSV_COLUMNS.indexOf('thread_form');
  assert.deepEqual([out[1].split(',')[col], out[2].split(',')[col]], ['plastic', '']);
  const p = c.parseLine('#4-20 x 1/2 pan torx txp');
  assert.equal(p.fields.threadForm, 'plastic'); assert.equal(p.held, false);
  assert.equal(c.parseLine('M3x10 nylon pan PH').fields.threadForm, null); // plastic stays Nylon's word
  assert.equal(c.parseLine('M3x10 nylon pan PH').fields.material, 'nylon');
});
test('BN-R107 Thread form is searchable, in the data file, and merges by field', () => {
  const l = U({ threadForm: 'plastic' });
  for (const w of ['txp', 'plastite', 'pt', 'delta pt', 'thread forming', 'forming']) assert.ok(c.matches(l, w), w);
  assert.ok(!c.matches(l, 'plastic')); // plastic finds Nylon, not Thread form
  const doc = { ...c.emptyDoc(), labels: [l] };
  assert.equal(c.readData(c.writeData(doc)).doc.labels[0].threadForm, 'plastic');
  assert.equal(c.readData(JSON.stringify({ format: 'bin-ctrl', version: 1, labels: [{ ...l, threadForm: undefined }] })).doc.labels[0].threadForm, null);
  // base without the field, local Machine: no change; remote set Plastic: it merges in
  const base = { ...doc, labels: [Object.fromEntries(Object.entries(l).filter(([k]) => k !== 'threadForm'))] };
  const local = { ...doc, labels: [{ ...l, threadForm: null }] };
  assert.equal(c.diffDocs(base, local).total, 0);
  const remote = { ...doc, labels: [{ ...l, threadForm: 'plastic' }] };
  const m = c.mergeDocs(base, local, remote);
  assert.equal(m.conflicts.length, 0); assert.equal(m.doc.labels[0].threadForm, 'plastic');
  const local2 = { ...doc, labels: [{ ...l, threadForm: 'plastic', note: 'x' }] }, base2 = { ...doc, labels: [{ ...l, threadForm: null }] };
  assert.equal(c.mergeDocs(base2, local2, base2).doc.labels[0].threadForm, 'plastic');
});
