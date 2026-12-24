// Sync against a fake GitHub (BN-A50 to BN-A54). Nothing here touches the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../site/core.js';
import { client, recordStore, RECORD_PATH, LABELS_PATH } from '../site/github.js';
import { fakeGitHub as fake } from './fake-github.mjs';
import { syncOnce } from '../site/sync.js';

// The shared fake GitHub, one repo, read through the record store (labels.json and hardware-record.json)
function fakeGitHub({ canWrite = true, private: priv = true } = {}) {
  const F = fake({ canWrite: { 'me/bins': canWrite }, private: priv });
  const files = F.files('me/bins');
  const poke = (fn) => { // another device edits the record
    const d = remote(files); fn(d);
    F.put('me/bins', RECORD_PATH, c.writeParts(d)); F.put('me/bins', LABELS_PATH, c.writeLabels(d));
  };
  return { files, seen: F.seen, gh: F.store('me/bins'), raw: F.gh('me/bins'), poke, F };
}
const remote = (files) => c.joinFiles(files.get(LABELS_PATH)?.text ?? null, files.get(RECORD_PATH)?.text ?? null).doc;
const M = (size, len) => c.makeLabel({ kind: 'screw', thread: { system: 'metric', size, pitch: null }, length: { value: len, unit: 'mm' } });
const docOf = (...ls) => { const d = c.emptyDoc(); d.labels.push(...ls); return d; };

test('BN-A50 first sync writes the labels and a README; the token only ever goes in a header', async () => {
  const f = fakeGitHub(), local = docOf(M('M3', '8'));
  const r = await syncOnce({ gh: f.gh, repo: 'me/bins', local, base: null, sha: null });
  assert.equal(r.status, 'synced');
  assert.ok(f.files.has(RECORD_PATH) && f.files.has(LABELS_PATH) && f.files.has('README.md'));
  assert.deepEqual(remote(f.files), local);

  for (const s of f.seen) { assert.ok(!s.url.includes('SECRET'), 'token never in a URL'); assert.equal(s.auth, 'Bearer github_pat_SECRET'); }
  assert.ok(f.seen.every((s) => s.url.startsWith('https://api.github.com/repos/me/bins')), 'only the data repo is asked');
  for (const file of f.files.values()) assert.ok(!file.text.includes('SECRET'));
});

test('BN-A51 a change here goes up as one commit that says what changed', async () => {
  const f = fakeGitHub(), local = docOf(M('M3', '8'));
  const r1 = await syncOnce({ gh: f.gh, repo: 'me/bins', local, base: null, sha: null });
  const next = structuredClone(r1.record); next.labels.push(M('M3', '10')); next.labels[0].status = 'printed';
  const r2 = await syncOnce({ gh: f.gh, repo: 'me/bins', local: next, base: r1.base, sha: r1.sha });
  assert.equal(r2.message, 'Bin Ctrl: 1 label added, 1 marked printed');
  assert.equal(f.files.get(LABELS_PATH).message, r2.message);
});

test('BN-A53 two devices change different fields of one label: both kept, no question', async () => {
  const f = fakeGitHub(), a = docOf(M('M3', '8'));
  const r1 = await syncOnce({ gh: f.gh, repo: 'me/bins', local: a, base: null, sha: null });
  const id = a.labels[0].id;
  f.poke((d) => { d.labels[0].where = 'Case 2'; });             // the other device
  const mine = structuredClone(r1.record); mine.labels[0].copies = 3;
  const r2 = await syncOnce({ gh: f.gh, repo: 'me/bins', local: mine, base: r1.base, sha: r1.sha });
  assert.equal(r2.status, 'synced');
  const up = remote(f.files).labels.find((l) => l.id === id);
  assert.deepEqual([up.where, up.copies], ['Case 2', 3]);
});

test('BN-A54 two devices change the same field: both values shown to choose', async () => {
  const f = fakeGitHub(), a = docOf(M('M3', '8'));
  const r1 = await syncOnce({ gh: f.gh, repo: 'me/bins', local: a, base: null, sha: null });
  f.poke((d) => { d.labels[0].copies = 3; });
  const mine = structuredClone(r1.record); mine.labels[0].copies = 2;
  const r2 = await syncOnce({ gh: f.gh, repo: 'me/bins', local: mine, base: r1.base, sha: r1.sha });
  assert.equal(r2.status, 'conflict');
  assert.deepEqual(r2.conflicts.map((x) => [x.field, x.local, x.remote]), [['copies', 2, 3]]);
  c.resolveConflict(r2.merged, r2.conflicts[0], 'local');
  assert.equal(r2.merged.labels[0].copies, 2);
});

test('A label added on each device: both kept; one deleted here stays deleted', async () => {
  const f = fakeGitHub(), a = docOf(M('M3', '8'), M('M3', '10'));
  const r1 = await syncOnce({ gh: f.gh, repo: 'me/bins', local: a, base: null, sha: null });
  f.poke((d) => { d.labels.push(M('M4', '8')); });
  const mine = structuredClone(r1.record); mine.labels.splice(1, 1); mine.labels.push(M('M5', '8'));
  const r2 = await syncOnce({ gh: f.gh, repo: 'me/bins', local: mine, base: r1.base, sha: r1.sha });
  assert.equal(r2.status, 'synced');
  assert.deepEqual(r2.record.labels.map((l) => `${l.thread.size}×${l.length.value}`).sort(), ['M3×8', 'M4×8', 'M5×8']);
});

test('BN-R89 a read-only token reads and never writes', async () => {
  const w = fakeGitHub(); await syncOnce({ gh: w.gh, repo: 'me/bins', local: docOf(M('M3', '8')), base: null, sha: null });
  const chk = await w.raw.check(); assert.equal(chk.canWrite, true);
  const before = w.seen.filter((s) => s.method !== 'GET').length;
  const r = await syncOnce({ gh: w.gh, repo: 'me/bins', local: docOf(M('M9', '9')), base: null, sha: null, readOnly: true });
  assert.equal(r.status, 'synced'); assert.equal(r.record.labels[0].thread.size, 'M3');
  assert.equal(w.seen.filter((s) => s.method !== 'GET').length, before);
});

test('BN-S14 a refused token is explained in plain words', async () => {
  const gh = recordStore({ labelsGh: client('me/bins', 'x', async () => ({ status: 401, json: async () => ({}) })), labelsRepo: 'me/bins' });
  const r = await syncOnce({ gh, repo: 'me/bins', local: c.emptyDoc(), base: null, sha: null });
  assert.equal(r.status, 'error'); assert.equal(r.error.kind, 'auth'); assert.match(r.error.text, /expired or been revoked/);
  const off = recordStore({ labelsGh: client('me/bins', 'x', async () => { throw new TypeError('offline'); }), labelsRepo: 'me/bins' });
  assert.equal((await syncOnce({ gh: off, repo: 'me/bins', local: c.emptyDoc(), base: null, sha: null })).error.kind, 'offline');
});

test('BN-R107 a copy synced before Thread form existed is not a change, and nothing is written', async () => {
  const f = fakeGitHub(), local = docOf(M('M3', '8'));
  const r1 = await syncOnce({ gh: f.gh, repo: 'me/bins', local, base: null, sha: null });
  const old = structuredClone(r1.base); for (const l of old.labels) delete l.threadForm;
  const before = f.seen.length;
  const r2 = await syncOnce({ gh: f.gh, repo: 'me/bins', local, base: old, sha: r1.sha });
  assert.equal(r2.status, 'synced'); assert.equal(r2.wrote, false);
  assert.ok(f.seen.slice(before).every((s) => s.method === 'GET'));
});

test('BN-R87 a change to a part and its label in one repo is one commit', async () => {
  const f = fakeGitHub(); f.F.put('me/bins', 'README.md', '# Mine\n');
  const r1 = await syncOnce({ gh: f.gh, repo: 'me/bins', local: docOf(M('M3', '8')), base: null, sha: null });
  assert.equal(f.F.commits('me/bins').filter((x) => /first/.test(x.message)).length, 1, 'both files in one commit');
  assert.equal(f.files.get('README.md').text, '# Mine\n', 'a README of your own is left alone');
  const next = structuredClone(r1.record); next.labels[0].where = 'Case 2'; next.labels[0].copies = 2;
  const n = f.F.commits('me/bins').length;
  const r2 = await syncOnce({ gh: f.gh, repo: 'me/bins', local: next, base: r1.base, sha: r1.sha });
  assert.equal(r2.status, 'synced'); assert.equal(f.F.commits('me/bins').length, n + 1);
  const only = structuredClone(r2.record); only.labels[0].status = 'printed';
  await syncOnce({ gh: f.gh, repo: 'me/bins', local: only, base: r2.base, sha: r2.sha });
  assert.equal(f.files.get(RECORD_PATH).message, r2.message, 'a label-only change leaves the parts file alone');
});
