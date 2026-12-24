// The hardware record (hardware-record x0.0.6): stock, the uses log, To order, proposals and the move from x0.0.5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../site/core.js';
import * as inv from '../site/inventory.js';
import { client, toB64, fromB64, RECORD_PATH, OLD_RECORD_PATH, USES_PATH, LABELS_PATH, APP_URL } from '../site/github.js';
import { fakeGitHub as fake } from './fake-github.mjs';
import { syncOnce, syncUses } from '../site/sync.js';

const M = (size, len, more = {}) => c.makeLabel({ kind: 'screw', thread: { system: 'metric', size, pitch: null }, length: { value: len, unit: 'mm' }, head: 'socket', drive: 'hex', ...more });
const docOf = (...ls) => { const d = c.emptyDoc(); d.labels.push(...ls); return d; };

function fakeGitHub() {
  const files = new Map(); let n = 0; const seen = [];
  const res = (status, json) => ({ status, json: async () => json });
  const fetchFn = async (url, opts = {}) => {
    seen.push({ url, method: opts.method || 'GET', body: opts.body || '' });
    const path = url.replace(/^https:\/\/api\.github\.com\/repos\/me\/bins/, '');
    if (path === '') return res(200, { private: true, full_name: 'me/bins', permissions: { push: true } });
    const m = path.match(/^\/contents\/(.+)$/);
    if (!m) return res(404, {});
    if ((opts.method || 'GET') === 'GET') {
      const f = files.get(m[1]);
      if (f) return res(200, { content: toB64(f.text), sha: f.sha, encoding: 'base64' });
      const kids = [...files.keys()].filter((k) => k.startsWith(m[1] + '/'));
      return kids.length ? res(200, kids.map((k) => ({ type: 'file', name: k.split('/').pop(), path: k }))) : res(404, {});
    }
    const body = JSON.parse(opts.body), f = files.get(m[1]);
    if (f && body.sha !== f.sha) return res(409, { message: 'sha does not match' });
    if (!f && body.sha) return res(409, {});
    const sha = 'sha' + (++n); files.set(m[1], { text: fromB64(body.content), sha, message: body.message });
    return res(f ? 200 : 201, { content: { sha } });
  };
  const put = (path, text) => files.set(path, { text, sha: 'sha' + (++n) });
  return { files, seen, put, gh: client('me/bins', 'github_pat_SECRET', fetchFn) };
}

test('BN-A82 a record with no stock set reads and writes as before: label settings inside each part', () => {
  const d = docOf(M('M3', '8'));
  const file = JSON.parse(c.writeData(d));
  assert.equal(file.format, 'hardware-record'); assert.equal(file.version, 2);
  assert.deepEqual(Object.keys(file.parts[0].label).sort(), ['bar', 'colour', 'copies', 'mark', 'size', 'status']);
  assert.equal(file.parts[0].stock, null);
  assert.deepEqual(c.readData(c.writeData(d)).doc, d);
  assert.equal(c.commitMessage(d, docOf(...d.labels, M('M3', '10'))), 'Bin Ctrl: 1 label added');
});

test('BN-A84 a version 1 bin-ctrl.json becomes parts, ids kept, stock empty, nothing lost', () => {
  const l = M('M3', '8', { where: 'Case 1', copies: 2, status: 'printed', note: 'McMaster 91290A113' });
  const v1 = JSON.stringify({ format: 'bin-ctrl', version: 1, sizes: c.DEFAULT_SIZES(), tests: [], labels: [l] });
  const r = c.readData(v1);
  assert.equal(r.doc.labels[0].id, l.id);
  assert.equal(r.doc.labels[0].stock, null); assert.equal(r.doc.labels[0].nolabel, false);
  for (const k of ['where', 'copies', 'status', 'note', 'size']) assert.equal(r.doc.labels[0][k], l[k]);
  assert.equal(JSON.parse(c.writeData(r.doc)).parts[0].id, l.id);
});

test('BN-R113 a part with no bin label keeps label: null, and CSV carries stock, source, part no. and label', () => {
  const p = M('M5', '12', { nolabel: true, stock: 'few', source: 'McMaster-Carr', partNo: '91290A228' });
  const back = c.readData(c.writeData(docOf(p))).doc.labels[0];
  assert.equal(JSON.parse(c.writeData(docOf(p))).parts[0].label, null);
  assert.deepEqual([back.nolabel, back.stock, back.source, back.partNo], [true, 'few', 'McMaster-Carr', '91290A228']);
  const csv = c.toCsv([p]);
  assert.match(csv, /,Few,McMaster-Carr,91290A228,no\n$/);
  const r = c.readCsv(csv).labels[0];
  assert.deepEqual([r.nolabel, r.stock, r.partNo], [true, 'few', '91290A228']);
  assert.equal(c.readCsv('kind,thread,length,stock\nscrew,M3,8,Need to order\n').labels[0].stock, 'order');
  assert.ok(c.matches(p, '91290A228') && c.matches(p, 'few'));
});

test('BN-A80 a design takes 6, Drew picks Few: one taken row, one stock row; Undo puts Plenty back', () => {
  const part = M('M3', '10', { stock: 'plenty' }), d = docOf(part), uses = [];
  const p = { format: 1, id: 'design-pegboard-hook-x0.2', source: { kind: 'Design', name: 'Pegboard hook', version: 'x0.2' }, status: 'Waiting', changes: [{ type: 'taken', part: part.id, qty: 6 }] };
  const a = inv.acceptProposal(d, uses, p, '2026-12-24');
  assert.equal(a.proposal.status, 'Accepted'); assert.deepEqual(a.ask, [{ id: part.id, qty: 6, stock: 'plenty' }]);
  const rows = inv.answerLevels(d, { [part.id]: 'few' }, { why: 'design', ref: 'Pegboard hook x0.2' }); uses.push(...rows);
  assert.deepEqual(uses.map((u) => [u.event, u.stock, u.qty, u.ref]), [['taken', null, 6, 'Pegboard hook x0.2'], ['stock', 'few', null, 'Pegboard hook x0.2']]);
  assert.equal(part.stock, 'few');
  const h = inv.history(uses, part.id);
  assert.equal(h[0].canUndo, true); assert.equal(inv.useLevel(h[1]), '−6');
  uses.push(inv.undoUse(d, uses, h[0].id));
  assert.equal(part.stock, 'plenty');
  assert.equal(uses.length, 3, 'a reversing row, nothing deleted');
  assert.equal(inv.history(uses, part.id).find((u) => u.event === 'stock').undone, true);
  assert.throws(() => inv.acceptProposal(d, uses, p), /Already added/);
});

test('BN-R128 a part a design needs and the record lacks joins at Need to order, with no bin and no label', () => {
  const d = docOf(), uses = [];
  const p = { format: 1, id: 'design-rail', source: { kind: 'Design', name: 'Rail bracket', version: 'x0.3' }, changes: [{ type: 'part-new', part: { line: 'M3x14 socket hex A2' }, qty: 4 }] };
  const plan = inv.planProposal(d, p);
  assert.equal(plan.toBuy.length, 1);
  const a = inv.acceptProposal(d, uses, p);
  const made = d.labels[0];
  assert.deepEqual([made.stock, made.nolabel, made.where, made.thread.size, made.length.value], ['order', true, '', 'M3', '14']);
  assert.deepEqual(a.added, [made.id]);
  assert.deepEqual(inv.toOrder(d.labels).map((g) => [g.source, g.parts.length]), [['No source', 1]]);
});

test('BN-A81 an order sets matched parts to Plenty and adds unknown lines; no address or price is kept', () => {
  const few = M('M3', '12', { stock: 'few', source: 'McMaster-Carr', partNo: '91000A112' }), out = M('M3', '20', { stock: 'order' }), d = docOf(few, out), uses = [];
  const p = { format: 1, id: 'order-mcmaster-4417', source: { kind: 'Order', seller: 'McMaster-Carr', number: '1234-4417', date: '2026-12-23' }, status: 'Waiting',
    changes: [{ type: 'arrived', part: few.id, partNo: '91000A112' }, { type: 'arrived', part: out.id, partNo: '91000A120' }, { type: 'part-new', part: { line: 'M2x6 socket hex A2', source: 'McMaster-Carr', partNo: '90000A222' } }] };
  inv.acceptProposal(d, uses, p);
  assert.deepEqual([few.stock, out.stock], ['plenty', 'plenty']);
  assert.equal(d.labels[2].stock, 'plenty'); assert.equal(d.labels[2].partNo, '90000A222');
  assert.ok(uses.every((u) => u.why === 'order' && u.ref === 'McMaster-Carr order …4417'));
  assert.throws(() => inv.acceptProposal(d, uses, p), /Already added/, 'an order is never applied twice');
});

test('BN-R116 To order groups by source, with part numbers first in the copy', () => {
  const a = M('M3', '20', { stock: 'order', source: 'McMaster-Carr', partNo: '91000A120' }), b = M('M3', '5', { stock: 'order', source: 'Bolt Depot', partNo: 'BD-4410' }), x = M('M4', '8', { stock: 'plenty' });
  const g = inv.toOrder([a, b, x]);
  assert.deepEqual(g.map((y) => y.source), ['Bolt Depot', 'McMaster-Carr']);
  assert.match(inv.orderText(g[1].parts), /^91000A120 {2}M3 × 20 {2}Screw · Socket cap · Hex socket\n$/);
  assert.deepEqual(inv.counts([a, b, x]), { parts: 3, plenty: 1, few: 0, order: 2, none: 0 });
});

test('BN-R118 the uses log round-trips as CSV and merges each row once', () => {
  const u1 = inv.makeUse({ part: 'bn_aaaaaa', event: 'stock', stock: 'few', why: 'hand', ref: 'a, "quoted" ref' }, '2026-12-20T10:00:00Z');
  const u2 = inv.makeUse({ part: 'bn_aaaaaa', event: 'taken', qty: 6, why: 'design', ref: 'Hook x0.2' }, '2026-12-21T10:00:00Z');
  const back = inv.readUsesCsv(inv.usesToCsv([u1, u2]));
  assert.deepEqual(back.map((u) => [u.id, u.stock, u.qty, u.ref]), [[u1.id, 'few', null, 'a, "quoted" ref'], [u2.id, null, 6, 'Hook x0.2']]);
  const m = inv.mergeUses([u2, inv.makeUse({ part: 'bn_b', event: 'stock', stock: 'order' }, '2026-12-22T00:00:00Z')], back);
  assert.equal(m.length, 3); assert.equal(m.filter((u) => u.pending).length, 1);
});

test('BN-A84 sync moves an x0.0.5 repo to labels.json and hardware-record.json once and writes the uses log', async () => {
  const F = fake(), l = M('M3', '8'), files = F.files('me/bins');
  const v1 = { format: 'bin-ctrl', version: 1, sizes: c.DEFAULT_SIZES(), tests: [], labels: [l] };
  F.put('me/bins', OLD_RECORD_PATH, JSON.stringify(v1)); F.put('me/bins', 'README.md', `# Bin Ctrl labels\n\nWritten by [Bin Ctrl](${APP_URL}).\n`);
  const gh = F.store('me/bins');
  const base = c.readData(JSON.stringify(v1)).doc, local = structuredClone(base); local.labels[0].stock = 'few';
  const r = await syncOnce({ gh, repo: 'me/bins', local, base, sha: 'old' });
  assert.equal(r.status, 'synced');
  assert.equal(c.readData(files.get(RECORD_PATH).text).doc.labels[0].stock, 'few');
  assert.equal(JSON.parse(files.get(LABELS_PATH).text).labels[0].part, l.id);
  assert.match(files.get('README.md').text, /labels\.json/);
  const r2 = await syncOnce({ gh, repo: 'me/bins', local: r.record, base: r.base, sha: r.sha });
  assert.equal(r2.wrote, false, 'read from the new names after the move');
  const u = [inv.makeUse({ part: l.id, event: 'stock', stock: 'few' })];
  const s1 = await syncUses({ gh: gh.partsClient(), local: u });
  assert.equal(s1.wrote, true); assert.equal(s1.uses[0].pending, false);
  assert.equal(inv.readUsesCsv(files.get(USES_PATH).text).length, 1);
  assert.equal((await syncUses({ gh: gh.partsClient(), local: s1.uses })).wrote, false);
  for (const s of F.seen) assert.ok(!s.url.includes('SECRET') && !s.body.includes('SECRET'));
});

test('BN-R131 proposals are read with their sha and their status written back into the file', async () => {
  const f = fakeGitHub();
  f.put('proposals/design-hook.json', JSON.stringify({ format: 1, id: 'design-hook', source: { kind: 'Design', name: 'Hook' }, status: 'Waiting', changes: [] }));
  f.put('proposals/newer.json', JSON.stringify({ format: 9, id: 'newer', changes: [] }));
  const r = await f.gh.readProposals();
  assert.equal(r.proposals.length, 2);
  const p = r.proposals.find((x) => x.id === 'design-hook');
  assert.equal(r.proposals.find((x) => x.id === 'newer').newer, true);
  const w = await f.gh.writeProposal({ ...inv.declineProposal(p, '2026-12-24'), path: p.path, sha: p.sha }, 'Bin Ctrl: declined Hook');
  assert.ok(w.sha);
  const back = JSON.parse(f.files.get('proposals/design-hook.json').text);
  assert.deepEqual([back.status, back.reviewed, 'sha' in back, 'path' in back], ['Declined', '2026-12-24', false, false]);
  assert.deepEqual((await client('me/bins', 'x', async () => ({ status: 404, json: async () => ({}) })).readProposals()).proposals, []);
});

test('A stock change alone gets its own commit words; merge keeps stock set on one device and Where on another', () => {
  const a = M('M3', '8'), base = docOf(a);
  const mine = structuredClone(base); mine.labels[0].stock = 'order';
  assert.equal(c.commitMessage(base, mine), 'Bin Ctrl: stock set on 1 part');
  const theirs = structuredClone(base); theirs.labels[0].where = 'Case 2';
  const m = c.mergeDocs(base, mine, theirs);
  assert.deepEqual([m.doc.labels[0].stock, m.doc.labels[0].where, m.conflicts.length], ['order', 'Case 2', 0]);
  const old = structuredClone(base); for (const k of ['stock', 'source', 'partNo', 'nolabel']) delete old.labels[0][k];
  assert.equal(c.diffDocs(old, base).total, 0, 'a copy saved before stock existed is not a change');
});
