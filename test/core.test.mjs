// Bin Ctrl rules, by acceptance criterion (spec x0.0.5, section 10). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../site/core.js';

const M = (size, len, extra = {}) => c.makeLabel({ kind: 'screw', thread: { system: 'metric', size, pitch: null }, length: len ? { value: len, unit: 'mm' } : null, ...extra });

test('BN-A02 Next length three times from M3 × 10 gives 12, 14, 16', () => {
  let l = { value: '10', unit: 'mm' }; const got = [];
  for (let i = 0; i < 3; i++) { l = c.nextLength(l); got.push(l.value); }
  assert.deepEqual(got, ['12', '14', '16']);
  assert.equal(c.nextLength({ value: '11', unit: 'mm' }).value, '12', 'off the series steps to the next one above');
  assert.deepEqual(c.nextLength({ value: '100', unit: 'mm' }), { value: '100', unit: 'mm', atEnd: true }, 'the end of the series copies as is');
  assert.equal(c.nextLength({ value: '1', unit: 'in' }).value, '1-1/4');
  const o = M('M3', '10', { head: 'socket', drive: 'hex', driveSize: '2.5', material: 'stainless-a2', where: 'Case 1' });
  const d = c.duplicate(o, new Set([o.id]), { length: c.nextLength(o.length) });
  assert.notEqual(d.id, o.id); assert.equal(d.status, 'new'); assert.equal(d.where, 'Case 1'); assert.equal(d.length.value, '12');
});

test('BN-A03 Add lengths makes six sorted rows with the same fields', () => {
  const f = { kind: 'screw', thread: { system: 'metric', size: 'M3', pitch: null }, head: 'socket', drive: 'hex', material: 'stainless-a2', size: '9' };
  const made = c.addLengths(f, ['20', '6', '8', '10', '12', '16']);
  assert.equal(made.length, 6);
  assert.deepEqual(made.map((l) => l.length.value), ['6', '8', '10', '12', '16', '20']);
  assert.ok(made.every((l) => l.material === 'stainless-a2' && l.size === '9' && /^bn_/.test(l.id)));
  assert.equal(new Set(made.map((l) => l.id)).size, 6);
});

test('BN-A04 two identical rows raise no hold or note about the repeat', () => {
  const a = M('M3', '10'), b = M('M3', '10');
  const ids = [...c.checks(a, { sizes: c.DEFAULT_SIZES(), marks: 'none' }), ...c.checks(b, { sizes: c.DEFAULT_SIZES(), marks: 'none' })].map((x) => x.text);
  assert.ok(!ids.some((t) => /repeat|duplicate|same/i.test(t)));
});

test('BN-A05 M3x20 SHCS A2', () => {
  const r = c.parseLine('M3x20 SHCS A2');
  assert.equal(r.held, false);
  assert.deepEqual([r.fields.kind, r.fields.thread.size, r.fields.length.value, r.fields.head, r.fields.drive, r.fields.material], ['screw', 'M3', '20', 'socket', 'hex', 'stainless-a2']);
});

test('BN-A06 #8-32 x 1/2 pan PH zinc', () => {
  const r = c.parseLine('#8-32 x 1/2 pan PH zinc');
  assert.equal(r.held, false);
  assert.deepEqual(r.fields.thread, { system: 'unified', size: '#8', tpi: 32 });
  assert.deepEqual(r.fields.length, { value: '1/2', unit: 'in' });
  assert.deepEqual([r.fields.head, r.fields.drive, r.fields.material, r.fields.finish], ['pan', 'cross-ph', 'steel', 'zinc']);
});

test('BN-A07 M3 widget 20: the unknown word goes to Note', () => {
  const r = c.parseLine('M3 widget 20');
  assert.equal(r.held, false); assert.equal(r.fields.note, 'widget');
  assert.equal(r.fields.thread.size, 'M3'); assert.equal(r.fields.length.value, '20');
});

test('Paste holds a line with no thread or no length, and reads every way of writing ×', () => {
  assert.equal(c.parseLine('M4 button black').held, true);
  assert.match(c.parseLine('M4 button black').why, /length/i);
  assert.equal(c.parseLine('socket A2 20').held, true);
  for (const t of ['M3x20', 'M3 X 20', 'M3*20', 'M3 × 20']) assert.equal(c.parseLine(t).fields.length.value, '20', t);
  assert.equal(c.parseLine('M3 nut lock').held, false, 'nuts need no length');
});

test('Typed threads and lengths (SPEC section 8)', () => {
  for (const t of ['m3', 'M 3', 'M03']) assert.equal(c.parseThread(t).thread.size, 'M3', t);
  assert.match(c.parseThread('3mm').error, /Did you mean M3\?/);
  assert.match(c.parseThread('M2,5').error, /Try M2\.5/);
  for (const t of ['8-32', '#8 32', '8/32']) assert.deepEqual(c.parseThread(t).thread, { system: 'unified', size: '#8', tpi: 32 }, t);
  assert.equal(c.parseThread('M8', '1').thread.pitch, '1');
  assert.equal(c.parseThread('M8', '1.25').thread.pitch, null, 'a coarse pitch is stored as null');
  assert.equal(c.parseLine('M8x1x20').fields.thread.pitch, '1');
  assert.equal(c.parseLine('M8x1.25x20').fields.thread.pitch, null);
  for (const t of ['1 1/4', '1.25', '1-1/4']) assert.equal(c.parseLength(t, null, 'in').value, '1-1/4', t);
  assert.equal(c.parseLength('1/2', null).unit, 'in');
});

test('BN-A08 By size: M2.5, M3, M10', () => {
  const ls = [M('M10', '20'), M('M2.5', '8'), M('M3', '6')];
  assert.deepEqual(c.sortLabels(ls, 'size').map((l) => l.thread.size), ['M2.5', 'M3', 'M10']);
  const mixed = [c.makeLabel({ kind: 'screw', thread: { system: 'unified', size: '#4', tpi: 40 }, length: { value: '1/4', unit: 'in' } }), M('M3', '30'), M('M3', '8'), c.makeLabel({ kind: 'nut', thread: { system: 'metric', size: 'M2', pitch: null } })];
  assert.deepEqual(c.sortLabels(mixed, 'size').map((l) => `${l.kind} ${l.thread.size} ${l.length?.value || ''}`.trim()), ['screw M3 8', 'screw M3 30', 'nut M2', 'screw #4 1/4']);
});

test('BN-K01 to K08 hold and note', () => {
  const sizes = c.DEFAULT_SIZES();
  const ids = (l, o = {}) => c.checks(l, { sizes, ...o }).map((x) => `${x.id}${x.hold ? '!' : ''}`);
  assert.ok(ids(M('M3', null)).includes('BN-K01!'));
  assert.ok(ids(c.makeLabel({ kind: 'screw', thread: { system: null, raw: 'M2,5' }, length: { value: '8', unit: 'mm' } })).includes('BN-K02!'));
  assert.ok(ids(M('M3', '10', { copies: 120 })).includes('BN-K03!'));
  assert.ok(ids(M('M3', '10', { length: { value: '1/2', unit: 'in' } })).includes('BN-K05'));
  const fine = c.checks(M('M8', '20', { thread: { system: 'metric', size: 'M8', pitch: '1' } }), { sizes });
  assert.ok(fine.some((x) => x.id === 'BN-K06' && x.text === 'Fine pitch shown on the label: M8 × 1.'));
  assert.ok(c.checks(M('M3', '10', { size: '6' }), { sizes }).some((x) => x.text === "6 × 36 isn't measured yet."));
  assert.ok(c.checks(M('M3', '10', { head: 'socket' }), { sizes }).some((x) => x.text === 'No socket mark yet. It prints without one.'));
  assert.ok(!ids(M('M3', '10'), { marks: 'none' }).includes('BN-K08'));
  assert.deepEqual(c.checks(M('M3', '10'), { sizes: sizes.map((s) => ({ ...s, measured: '2026-12-21' })), marks: 'none' }), []);
});

test('BN-A60 the exported JSON reads back the same', () => {
  const doc = c.emptyDoc();
  doc.labels.push(M('M3', '20', { head: 'socket', drive: 'hex', driveSize: '2.5', material: 'stainless-a2', where: 'Case 1', note: 'blue lid', copies: 2, status: 'printed' }),
    c.makeLabel({ kind: 'nut', thread: { system: 'unified', size: '1/4', tpi: 20 }, type: 'lock', size: '12' }));
  doc.sizes[1].measured = '2026-12-21'; doc.tests.push({ id: 'test-9', size: '9', pass: true });
  const back = c.readData(c.writeData(doc));
  assert.equal(back.error, undefined);
  assert.deepEqual(back.doc, doc);
  assert.equal(c.readData(JSON.stringify({ format: 'bin-ctrl', version: 2, labels: [] })).error, 'This file is from a newer Bin Ctrl.');
  assert.ok(!c.writeData(doc).includes('token'));
});

test('BN-A61 a CSV with short forms and no ids reads every row with new ids', () => {
  const csv = 'kind,system,thread,pitch_or_tpi,length,length_unit,head,drive,drive_size,material,finish,size,copies,where\n'
    + 'screw,metric,M3,,20,mm,Socket,Hex,2.5,A2,,9,1,Case 1\n'
    + 'screw,unified,#8,32,1/2,in,pan,PH,2,steel,Zinc,9,2,Case 2\n'
    + 'nut,metric,M3,,,,,,,A4,,12,1,"Drawer 3, left"\n';
  const r = c.readCsv(csv);
  assert.equal(r.labels.length, 3); assert.deepEqual(r.held, []);
  assert.ok(r.labels.every((l) => /^bn_/.test(l.id)));
  assert.deepEqual([r.labels[0].head, r.labels[0].drive, r.labels[0].material], ['socket', 'hex', 'stainless-a2']);
  assert.deepEqual(r.labels[1].thread, { system: 'unified', size: '#8', tpi: 32 });
  assert.equal(r.labels[1].finish, 'zinc'); assert.equal(r.labels[1].copies, 2);
  assert.equal(r.labels[2].where, 'Drawer 3, left');
  const round = c.readCsv(c.toCsv(r.labels));
  assert.deepEqual(round.labels.map((l) => l.id), r.labels.map((l) => l.id), 'exported ids come back');
});

test('BN-R03 search matches full names, short forms and search words', () => {
  const l = M('M3', '20', { head: 'socket', drive: 'hex', material: 'stainless-a2' });
  for (const q of ['M3', 'socket cap', 'shcs', 'A2', 'stainless', 'allen', '20']) assert.ok(c.matches(l, q), q);
  assert.ok(!c.matches(l, 'brass'));
});

test('BN-R88 commit messages say what changed', () => {
  const base = c.emptyDoc(); base.labels.push(M('M3', '8'), M('M3', '10'), M('M3', '12'));
  const cur = structuredClone(base);
  cur.labels.push(M('M4', '8'), M('M4', '10'));
  cur.labels[0].status = 'printed';
  assert.equal(c.commitMessage(base, cur), 'Bin Ctrl: 2 labels added, 1 marked printed');
});

test('The download template reads in full, with new ids', async () => {
  const { readFileSync } = await import('node:fs');
  const r = c.readCsv(readFileSync(new URL('../site/bin-ctrl-template.csv', import.meta.url), 'utf8'));
  assert.equal(r.labels.length, 10); assert.deepEqual(r.held, []);
  const bag = r.labels[9]; assert.deepEqual([bag.nolabel, bag.stock, bag.source], [true, 'order', 'McMaster-Carr'], 'the last row is a part with no bin label');
  assert.ok(r.labels.every((l) => /^bn_/.test(l.id) && l.status === 'new'));
  assert.deepEqual(r.labels[4].thread, { system: 'unified', size: '#8', tpi: 32 });
});

test('Catalogue order lines read into labels', () => {
  const r = (t) => c.parseLine(t);
  let x = r('91292A111 18-8 Stainless Steel Socket Head Screw, M3 x 0.5 mm Thread, 8 mm Long');
  assert.equal(x.held, false); assert.equal(x.fields.kind, 'screw'); assert.equal(x.fields.thread.size, 'M3'); assert.equal(x.fields.length.value, '8');
  assert.equal(x.fields.head, 'socket'); assert.equal(x.fields.drive, 'hex'); assert.equal(x.fields.material, 'stainless-a2'); assert.equal(x.fields.note, 'Part 91292A111');
  x = r('Zinc-Plated Steel Pan Head Phillips Screw, 8-32 Thread, 1/2" Long');
  assert.equal(x.fields.thread.size, '#8'); assert.equal(x.fields.length.value, '1/2'); assert.equal(x.fields.drive, 'cross-ph'); assert.equal(x.fields.finish, 'zinc');
  x = r('Nylon-Insert Locknut, 18-8 Stainless Steel, M4 x 0.7 mm Thread');
  assert.equal(x.fields.kind, 'nut'); assert.equal(x.fields.type, 'lock'); assert.equal(x.fields.length, null);
  x = r('Heat-Set Inserts for Plastic, Brass, M3 x 0.5 mm Thread Size, 5.7 mm Installed Length');
  assert.equal(x.fields.kind, 'insert'); assert.equal(x.fields.material, 'brass'); assert.equal(x.fields.length.value, '5.7');
  x = r('97171A350 Brass Heat-Set Threaded Inserts for Plastic, Flanged Profile, M5 x 0.8mm Size, 9.5mm Installed Length, Packs of 50');
  assert.equal(x.held, false); assert.equal(x.fields.thread.size, 'M5'); assert.equal(x.fields.length.value, '9.5'); assert.equal(x.fields.material, 'brass'); assert.equal(x.fields.note, 'Part 97171A350');
  x = r('Fine-Thread Alloy Steel Socket Head Screw, M6 x 0.75 mm Thread, 25 mm Long, Packs of 1');
  assert.equal(x.fields.thread.pitch, '0.75'); assert.equal(x.fields.length.value, '25'); assert.equal(x.fields.note, '');
  x = r('18-8 Stainless Steel Washer for M3 Screw Size, 3.2 mm ID, 7 mm OD');
  assert.equal(x.fields.kind, 'washer'); assert.equal(x.fields.thread.size, 'M3'); assert.equal(x.fields.note, '');
});
