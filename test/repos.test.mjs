// Two repos: labels and parts (BN-R140 to BN-R149, BN-A85 to BN-A89), against the shared fake GitHub.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../site/core.js';
import * as inv from '../site/inventory.js';
import { RECORD_PATH, LABELS_PATH, USES_PATH, moveParts } from '../site/github.js';
import { syncOnce, syncUses } from '../site/sync.js';
import { fakeGitHub } from './fake-github.mjs';

const L = 'me/bin-ctrl_RECORD', P = 'me/Hardware-RECORD';
const M = (size, len, more = {}) => c.makeLabel({ kind: 'screw', thread: { system: 'metric', size, pitch: null }, length: { value: len, unit: 'mm' }, head: 'socket', drive: 'hex', ...more });
const docOf = (...ls) => { const d = c.emptyDoc(); d.labels.push(...ls); return d; };
const joined = (F, lr = L, pr = P) => c.joinFiles(F.files(lr).get(LABELS_PATH)?.text ?? null, (F.files(pr).get(RECORD_PATH) || F.files(lr).get(RECORD_PATH))?.text ?? null).doc;
// An x0.0.7 repo: one hardware-record.json version 2 with the labels inside, a uses log and a proposal
function x007(F, d) {
  F.put(L, 'README.md', '# Bin Ctrl record\n\n[Bin Ctrl](https://woodwerd.github.io/bin-ctrl/)\n');
  F.put(L, RECORD_PATH, c.writeData(d));
  F.put(L, 'bin-ctrl.json', JSON.stringify({ format: 'bin-ctrl', version: 1, labels: [] }));
  F.put(L, USES_PATH, inv.usesToCsv([inv.makeUse({ part: d.labels[0].id, event: 'stock', stock: 'few' }, '2026-12-24T10:00:00Z')]));
  F.put(L, 'proposals/order-4417.json', JSON.stringify({ format: 1, id: 'order-4417', status: 'Waiting', changes: [] }, null, 2) + '\n');
}

test('BN-A85 moving: every part, use row and proposal reaches the parts repo; the old files leave only after the check', async () => {
  const F = fakeGitHub({ repos: [L, P] });
  const d = docOf(M('M3', '8', { status: 'printed', stock: 'few' }), M('M3', '10', { colour: 'hex', copies: 2 }), M('M4', '12', { nolabel: true, stock: 'order' }));
  x007(F, d);
  const before = joined(F);
  const st = F.store(L, P);
  const r = await st.readRecord();
  assert.equal(r.needsMove, true, 'the labels repo holds parts, so Bin Ctrl offers to move them');
  assert.equal(r.pIn, 'labels'); assert.equal(st.last.needsMove, true, 'the app reads it from the store after a sync');
  const m = await moveParts({ labelsGh: F.gh(L), partsGh: F.gh(P), labelsRepo: L, partsRepo: P });
  assert.deepEqual([m.status, m.parts, m.uses, m.proposals], ['moved', 3, 1, 1]);
  const pf = F.files(P), lf = F.files(L);
  assert.deepEqual(c.readData(pf.get(RECORD_PATH).text).doc.labels.map((p) => p.id), d.labels.map((p) => p.id), 'ids kept');
  assert.ok(!JSON.parse(pf.get(RECORD_PATH).text).parts.some((p) => 'label' in p), 'nothing about labels in the parts repo');
  assert.equal(inv.readUsesCsv(pf.get(USES_PATH).text).length, 1);
  assert.ok(pf.has('proposals/order-4417.json') && pf.has('README.md'));
  assert.ok(lf.has(LABELS_PATH) && !lf.has(RECORD_PATH) && !lf.has(USES_PATH) && !lf.has('proposals/order-4417.json') && !lf.has('bin-ctrl.json'));
  const last = F.commits(L).at(-1);
  assert.match(last.message, /parts moved to me\/Hardware-RECORD/);
  assert.ok(F.commits(L).at(-2).files.has(RECORD_PATH), 'the old copy stays in the labels repo\'s history');
  assert.match(lf.get('README.md').text, /Hardware-RECORD/);
  // Every label still prints the same
  const after = joined(F);
  const look = (x) => x.labels.map((l) => [l.id, l.thread?.size, l.length?.value, l.size, l.colour, l.copies, l.status, l.nolabel, l.stock]);
  assert.deepEqual(look(after), look(before));
  // From now on the store reads the parts from the parts repo, and a sync changes nothing
  const st2 = F.store(L, P), r2 = await st2.readRecord();
  assert.deepEqual([r2.pIn, r2.needsMove, r2.stray, st2.last.needsMove], ['parts', false, false, false]);
  const s = await syncOnce({ gh: st2, repo: L, local: r2.record, base: r2.record, sha: r2.sha });
  assert.equal(s.wrote, false);
  const u = await syncUses({ gh: st2.partsClient(), local: [inv.makeUse({ part: d.labels[1].id, event: 'stock', stock: 'order' })] });
  assert.equal(u.wrote, true); assert.equal(inv.readUsesCsv(pf.get(USES_PATH).text).length, 2, 'the uses log grows in the parts repo');
});

test('BN-R146 a parts repo that already has a different record asks which to keep, with both counts', async () => {
  const F = fakeGitHub({ repos: [L, P] });
  x007(F, docOf(M('M3', '8'), M('M3', '10')));
  F.put(P, RECORD_PATH, c.writeParts(docOf(M('M5', '20'))));
  const ask = await moveParts({ labelsGh: F.gh(L), partsGh: F.gh(P), labelsRepo: L, partsRepo: P });
  assert.deepEqual([ask.status, ask.here, ask.there], ['both', 2, 1]);
  assert.ok(F.files(L).has(RECORD_PATH), 'nothing removed before the answer');
  const keep = await moveParts({ labelsGh: F.gh(L), partsGh: F.gh(P), labelsRepo: L, partsRepo: P, keep: 'labels' });
  assert.equal(keep.status, 'moved');
  assert.equal(c.readData(F.files(P).get(RECORD_PATH).text).doc.labels.length, 2);
});

test('BN-R146 a move interrupted after the parts are written finishes on the next try', async () => {
  const F = fakeGitHub({ repos: [L, P] });
  x007(F, docOf(M('M3', '8')));
  const gh = F.gh(L), real = gh.commitFiles; let once = true;
  gh.commitFiles = async (...a) => (once ? ((once = false), { stale: true }) : real(...a));
  const first = await moveParts({ labelsGh: gh, partsGh: F.gh(P), labelsRepo: L, partsRepo: P });
  assert.equal(first.status, 'error'); assert.match(first.error.text, /safe in me\/Hardware-RECORD/);
  assert.ok(F.files(L).has(RECORD_PATH));
  const again = await moveParts({ labelsGh: gh, partsGh: F.gh(P), labelsRepo: L, partsRepo: P });
  assert.equal(again.status, 'moved', 'the same parts already there are not a second record');
});

test('BN-A86 one repo: both files live in it and it works as in x0.0.7', async () => {
  const F = fakeGitHub({ repos: [L] }), st = F.store(L);
  const r1 = await syncOnce({ gh: st, repo: L, local: docOf(M('M3', '8')), base: null, sha: null });
  assert.equal(r1.status, 'synced');
  assert.ok(F.files(L).has(LABELS_PATH) && F.files(L).has(RECORD_PATH));
  assert.equal(st.partsClient(), st.partsClient(), 'uses and proposals stay in the one repo');
  const u = await syncUses({ gh: st.partsClient(), local: [inv.makeUse({ part: r1.record.labels[0].id, event: 'stock', stock: 'few' })] });
  assert.equal(u.wrote, true); assert.ok(F.files(L).has(USES_PATH));
});

test('BN-A87 a part from another tool keeps its unknown fields and shows with no bin and no label', async () => {
  const F = fakeGitHub({ repos: [L, P] });
  const mine = M('M3', '8');
  F.put(P, RECORD_PATH, JSON.stringify({ format: 'hardware-record', version: 3, owner: 'Drawer Ctrl', parts: [
    { ...JSON.parse(c.writeParts(docOf(mine))).parts[0] },
    { id: 'drawer-17', kind: 'washer', thread: 'M4', drawer: 'Top left', bought: { from: 'Store', at: '2026-12-01' }, stock: 'plenty' }] }));
  F.put(L, LABELS_PATH, c.writeLabels(docOf(mine)));
  const st = F.store(L, P), r = await st.readRecord();
  const p = r.record.labels.find((x) => x.id === 'drawer-17');
  assert.deepEqual([p.nolabel, p.where, p.kind, p.thread.size], [true, '', 'washer', 'M4']);
  const local = structuredClone(r.record); local.labels.find((x) => x.id === 'drawer-17').stock = 'few';
  const s = await syncOnce({ gh: st, repo: L, local, base: r.record, sha: r.sha });
  assert.equal(s.status, 'synced');
  const file = JSON.parse(F.files(P).get(RECORD_PATH).text), back = file.parts.find((x) => x.id === 'drawer-17');
  assert.deepEqual([back.stock, back.drawer, back.bought.from, file.owner], ['few', 'Top left', 'Store', 'Drawer Ctrl']);
  assert.ok(!JSON.parse(F.files(L).get(LABELS_PATH).text).labels.some((x) => x.part === 'drawer-17'), 'it gets no label');
});

test('BN-A88 labels can write, parts only read: labels change and print, the parts repo is never written', async () => {
  const F = fakeGitHub({ repos: [L, P], canWrite: { [P]: false } });
  const d = docOf(M('M3', '8', { stock: 'few' }));
  F.put(P, RECORD_PATH, c.writeParts(d)); F.put(L, LABELS_PATH, c.writeLabels(d));
  const st = F.store(L, P, { parts: true }), r = await st.readRecord();
  const local = structuredClone(r.record); local.labels[0].status = 'printed';
  const n = F.commits(P).length;
  const s = await syncOnce({ gh: st, repo: L, local, base: r.record, sha: r.sha });
  assert.equal(s.status, 'synced');
  assert.equal(JSON.parse(F.files(L).get(LABELS_PATH).text).labels[0].status, 'printed');
  assert.equal(F.commits(P).length, n);
  assert.ok(F.seen.filter((x) => x.url.includes('Hardware-RECORD')).every((x) => x.method === 'GET'));
});

test('BN-A89 a label whose part was removed is held by BN-K23 and nothing else changes', async () => {
  const F = fakeGitHub({ repos: [L, P] });
  const a = M('M3', '8'), b = M('M3', '10'), d = docOf(a, b);
  F.put(P, RECORD_PATH, c.writeParts(d)); F.put(L, LABELS_PATH, c.writeLabels(d));
  const st = F.store(L, P), r = await st.readRecord();
  F.put(P, RECORD_PATH, c.writeParts(docOf(structuredClone(b)))); // another tool deletes the M3 × 8 part
  const nL = F.commits(L).length, nP = F.commits(P).length;
  const s = await syncOnce({ gh: st, repo: L, local: r.record, base: r.record, sha: r.sha });
  assert.equal(s.status, 'synced'); assert.equal(s.wrote, false);
  assert.deepEqual([F.commits(L).length, F.commits(P).length], [nL, nP]);
  const o = s.record.labels.find((l) => l.id === a.id);
  assert.equal(o.orphan, true);
  assert.deepEqual(c.checks(o).map((x) => [x.id, x.hold]), [['BN-K23', true]]);
  assert.equal(s.record.labels.find((l) => l.id === b.id).orphan, undefined);
  // Deleting the held label writes labels.json only
  const del = structuredClone(s.record); del.labels = del.labels.filter((l) => l.id !== a.id);
  await syncOnce({ gh: st, repo: L, local: del, base: s.base, sha: s.sha });
  assert.equal(JSON.parse(F.files(L).get(LABELS_PATH).text).labels.length, 1);
  assert.equal(F.commits(P).length, nP);
});

test('Version 3 files round-trip, and versions 1 and 2 still read and split', () => {
  const a = M('M3', '8', { status: 'printed', colour: 'hex', stock: 'few', extra: { bin: 'A1' } }), bare = M('M4', '8', { nolabel: true });
  const d = docOf(a, bare);
  const back = c.joinFiles(c.writeLabels(d), c.writeParts(d));
  assert.deepEqual(back.doc, d);
  assert.equal(back.old, false);
  assert.equal(c.joinFiles(null, c.writeData(d)).old, true, 'a version 2 record is read and marked to split');
  assert.deepEqual(c.joinFiles(null, c.writeData(d)).doc, d);
  assert.match(c.readData(c.writeLabels(d)).error, /labels file/);
  assert.equal(c.readData(c.writeParts(d)).doc.labels.every((l) => l.nolabel), true, 'a parts file alone imports as parts with no label');
  assert.match(c.joinFiles('{"format":"bin-ctrl-labels","version":4}', null).error, /newer Bin Ctrl/);
});
