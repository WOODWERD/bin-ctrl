// Sync against a fake GitHub (BN-A50 to BN-A54). Nothing here touches the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../site/core.js';
import { client, toB64, fromB64, RECORD_PATH } from '../site/github.js';
import { syncOnce } from '../site/sync.js';

// A fake api.github.com for one repo: contents read and write with shas, and a record of every request
function fakeGitHub({ canWrite = true, private: priv = true } = {}) {
  const files = new Map(); let n = 0; const seen = [];
  const res = (status, json) => ({ status, json: async () => json });
  const fetchFn = async (url, opts = {}) => {
    seen.push({ url, method: opts.method || 'GET', auth: opts.headers?.Authorization });
    const path = url.replace(/^https:\/\/api\.github\.com\/repos\/me\/bins/, '');
    if (path === '') return res(200, { private: priv, full_name: 'me/bins', permissions: { push: canWrite } });
    const m = path.match(/^\/contents\/(.+)$/);
    if (!m) return res(404, {});
    if ((opts.method || 'GET') === 'GET') { const f = files.get(m[1]); return f ? res(200, { content: toB64(f.text), sha: f.sha, encoding: 'base64' }) : res(404, {}); }
    if (!canWrite) return res(403, {});
    const body = JSON.parse(opts.body), f = files.get(m[1]);
    if (f && body.sha !== f.sha) return res(409, { message: 'sha does not match' });
    if (!f && body.sha) return res(409, {});
    const sha = 'sha' + (++n); files.set(m[1], { text: fromB64(body.content), sha, message: body.message });
    return res(f ? 200 : 201, { content: { sha } });
  };
  return { files, seen, gh: client('me/bins', 'github_pat_SECRET', fetchFn), poke(fn) { const f = files.get(RECORD_PATH); const d = c.readData(f.text).doc; fn(d); const sha = 'sha' + (++n); files.set(RECORD_PATH, { text: c.writeData(d), sha }); } };
}
const M = (size, len) => c.makeLabel({ kind: 'screw', thread: { system: 'metric', size, pitch: null }, length: { value: len, unit: 'mm' } });
const docOf = (...ls) => { const d = c.emptyDoc(); d.labels.push(...ls); return d; };

test('BN-A50 first sync writes the labels and a README; the token only ever goes in a header', async () => {
  const f = fakeGitHub(), local = docOf(M('M3', '8'));
  const r = await syncOnce({ gh: f.gh, repo: 'me/bins', local, base: null, sha: null });
  assert.equal(r.status, 'synced');
  assert.ok(f.files.has('bin-ctrl.json') && f.files.has('README.md'));
  assert.deepEqual(c.readData(f.files.get('bin-ctrl.json').text).doc, local);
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
  assert.equal(f.files.get('bin-ctrl.json').message, r2.message);
});

test('BN-A53 two devices change different fields of one label: both kept, no question', async () => {
  const f = fakeGitHub(), a = docOf(M('M3', '8'));
  const r1 = await syncOnce({ gh: f.gh, repo: 'me/bins', local: a, base: null, sha: null });
  const id = a.labels[0].id;
  f.poke((d) => { d.labels[0].where = 'Case 2'; });             // the other device
  const mine = structuredClone(r1.record); mine.labels[0].copies = 3;
  const r2 = await syncOnce({ gh: f.gh, repo: 'me/bins', local: mine, base: r1.base, sha: r1.sha });
  assert.equal(r2.status, 'synced');
  const up = c.readData(f.files.get('bin-ctrl.json').text).doc.labels.find((l) => l.id === id);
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
  const chk = await w.gh.check(); assert.equal(chk.canWrite, true);
  const before = w.seen.filter((s) => s.method === 'PUT').length;
  const r = await syncOnce({ gh: w.gh, repo: 'me/bins', local: docOf(M('M9', '9')), base: null, sha: null, readOnly: true });
  assert.equal(r.status, 'synced'); assert.equal(r.record.labels[0].thread.size, 'M3');
  assert.equal(w.seen.filter((s) => s.method === 'PUT').length, before);
});

test('BN-S14 a refused token is explained in plain words', async () => {
  const gh = client('me/bins', 'x', async () => ({ status: 401, json: async () => ({}) }));
  const r = await syncOnce({ gh, repo: 'me/bins', local: c.emptyDoc(), base: null, sha: null });
  assert.equal(r.status, 'error'); assert.equal(r.error.kind, 'auth'); assert.match(r.error.text, /expired or been revoked/);
  const off = client('me/bins', 'x', async () => { throw new TypeError('offline'); });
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
