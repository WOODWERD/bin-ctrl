// The person's own GitHub data repo (BN-R80 to BN-R93), copied from Tool Ctrl's github.js.
// Talks only to api.github.com, only for that repo. The token goes in a header, never in an address,
// and never into the labels, an export or the repo (BN-R82).
import { readData, writeData, writeParts, writeLabels, joinFiles, topOf, PARTS_TOP, LABELS_TOP, same } from './core.js';
import { readUsesCsv, usesToCsv, proposalReadable } from './inventory.js';

// The hardware record (Call A). A repo from x0.0.5 holds bin-ctrl.json; it's read once and moved (BN-A84).
export const RECORD_PATH = 'hardware-record.json';
export const LABELS_PATH = 'labels.json'; // the labels repo's file (BN-R142)
export const OLD_RECORD_PATH = 'bin-ctrl.json';
export const USES_PATH = 'uses.csv';
export const PROPOSALS_DIR = 'proposals';
export const README_PATH = 'README.md';
export const APP_URL = 'https://woodwerd.github.io/bin-ctrl/';
const API = 'https://api.github.com';

export const repoError = (r) => (/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(String(r).trim()) ? '' : 'Enter the repo as owner/name, such as you/bin-ctrl-data.');

export function toB64(text) {
  const bytes = new TextEncoder().encode(text); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(b64) {
  const s = atob(String(b64).replace(/\s/g, ''));
  const bytes = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// What went wrong, in plain words, and what to do (BN-R91, BN-S14)
export function explain(status, repo, what = '') {
  if (status === 0) return { kind: 'offline', text: 'GitHub can\'t be reached. Changes wait on this device and go when the connection is back.' };
  if (status === 401) return { kind: 'auth', text: `GitHub refused the token. It may have expired or been revoked. Make a new one for ${repo} with Contents read and write, and paste it here.` };
  if (status === 403) return { kind: 'rights', text: `The token can't ${what || 'use'} ${repo}. Give it Contents read and write for this repo, or wait if GitHub says too many requests.` };
  if (status === 404) return { kind: 'missing', text: `There is no repo ${repo} that this token can see. Check the name, and that the token covers this repo.` };
  return { kind: 'other', text: `GitHub answered ${status}. Nothing changed on this device; try Sync now in a minute.` };
}

export function client(repo, token, fetchFn = (...a) => fetch(...a)) {
  const call = async (path, opts = {}) => {
    let res;
    try {
      res = await fetchFn(`${API}/repos/${repo}${path}`, { ...opts, cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
    } catch { return { status: 0 }; }
    let json = null; try { json = await res.json(); } catch { /* empty body */ }
    return { status: res.status, json };
  };
  return {
    // BN-R84: does the repo exist, is it private, can this token write?
    async check() {
      const r = await call('');
      if (r.status !== 200) return { error: explain(r.status, repo) };
      return { private: !!r.json.private, canWrite: !!r.json.permissions?.push, name: r.json.full_name || repo, branch: r.json.default_branch || 'main' };
    },
    async read(path = RECORD_PATH) {
      const r = await call(`/contents/${path}`);
      if (r.status === 404) return { missing: true };
      if (r.status !== 200) return { error: explain(r.status, repo, 'read') };
      let b64 = r.json.content;
      if (r.json.encoding === 'none' || !b64) { // files over 1 MB come back by blob
        const b = await call(`/git/blobs/${r.json.sha}`);
        if (b.status !== 200) return { error: explain(b.status, repo, 'read') };
        b64 = b.json.content;
      }
      return { text: fromB64(b64), sha: r.json.sha };
    },
    async readRecord() {
      let f = await this.read(), path = RECORD_PATH;
      if (f.missing) { f = await this.read(OLD_RECORD_PATH); path = OLD_RECORD_PATH; }
      if (f.missing || f.error) return f;
      const d = readData(f.text);
      if (d.error) return { error: { kind: 'unreadable', text: `${path} in ${repo} can't be read: ${d.error} Nothing on this device changed. Fix or remove the file on GitHub, then sync again.` } };
      return path === RECORD_PATH ? { record: d.doc, sha: f.sha } : { record: d.doc, sha: null, old: true };
    },
    // The uses log (BN-R118): rows are only ever added
    async readUses() {
      const f = await this.read(USES_PATH);
      if (f.missing) return { uses: [], sha: null };
      if (f.error) return f;
      return { uses: readUsesCsv(f.text), sha: f.sha };
    },
    writeUses(uses, sha, message) { return this.write(USES_PATH, usesToCsv(uses), sha, message); },
    // Proposals from the hardware skill (BN-R131), each with its sha so its status can be written back
    async readProposals() {
      const r = await call(`/contents/${PROPOSALS_DIR}`);
      if (r.status === 404) return { proposals: [] };
      if (r.status !== 200 || !Array.isArray(r.json)) return { error: explain(r.status, repo, 'read') };
      const files = r.json.filter((x) => x.type === 'file' && /\.json$/i.test(x.name));
      const out = [];
      for (const x of files) {
        const f = await this.read(`${PROPOSALS_DIR}/${x.name}`);
        if (f.error || f.missing) continue;
        let j; try { j = JSON.parse(f.text); } catch { out.push({ path: x.path, sha: f.sha, unreadable: true, id: x.name }); continue; }
        out.push({ ...j, path: x.path || `${PROPOSALS_DIR}/${x.name}`, sha: f.sha, newer: !proposalReadable(j) });
      }
      return { proposals: out };
    },
    writeProposal(p, message) { const { path, sha, newer, unreadable, ...file } = p; return this.write(path, JSON.stringify(file, null, 2) + '\n', sha, message); },
    // BN-R88: GitHub refuses a write based on an old copy (409); the caller merges and tries again
    async write(path, text, sha, message) {
      const r = await call(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: toB64(text), ...(sha ? { sha } : {}) }) });
      if (r.status === 200 || r.status === 201) return { sha: r.json.content.sha };
      if (r.status === 409 || (r.status === 422 && /sha/i.test(r.json?.message || ''))) return { stale: true };
      return { error: explain(r.status, repo, 'write to') };
    },
    writeRecord(doc, sha, message) { return this.write(RECORD_PATH, writeData(doc), sha, message); },
    // Files in a folder, as { path, name } (proposals/)
    async list(dir) {
      const r = await call(`/contents/${dir}`);
      if (r.status === 404) return { files: [] };
      if (r.status !== 200 || !Array.isArray(r.json)) return { error: explain(r.status, repo, 'read') };
      return { files: r.json.filter((x) => x.type === 'file').map((x) => ({ path: x.path || `${dir}/${x.name}`, name: x.name })) };
    },
    // Several files written and removed in one commit, through GitHub's git data API (BN-R146).
    // changes: [{ path, text } | { path, remove: true }]. expect: { path: sha | null } that must still hold, or it's stale.
    // An empty repo has no commit to build on: { empty: true }, and the caller writes file by file.
    async commitFiles(changes, message, expect = {}) {
      const meta = await call('');
      if (meta.status !== 200) return { error: explain(meta.status, repo) };
      const branch = meta.json.default_branch || 'main';
      const ref = await call(`/git/ref/heads/${branch}`);
      if (ref.status === 404 || ref.status === 409) return { empty: true };
      if (ref.status !== 200) return { error: explain(ref.status, repo, 'read') };
      const head = ref.json.object.sha;
      const cm = await call(`/git/commits/${head}`);
      if (cm.status !== 200) return { error: explain(cm.status, repo, 'read') };
      const tr = await call(`/git/trees/${cm.json.tree.sha}?recursive=1`);
      if (tr.status !== 200) return { error: explain(tr.status, repo, 'read') };
      const blobs = new Map((tr.json.tree || []).filter((x) => x.type === 'blob').map((x) => [x.path, x.sha]));
      for (const [path, sha] of Object.entries(expect)) if ((blobs.get(path) || null) !== (sha || null)) return { stale: true };
      const tree = changes.filter((x) => !x.remove || blobs.has(x.path)).map((x) => (x.remove ? { path: x.path, mode: '100644', type: 'blob', sha: null } : { path: x.path, mode: '100644', type: 'blob', content: x.text }));
      if (!tree.length) return { shas: {} };
      const nt = await call('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: cm.json.tree.sha, tree }) });
      if (nt.status !== 201) return { error: explain(nt.status, repo, 'write to') };
      const nc = await call('/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: nt.json.sha, parents: [head] }) });
      if (nc.status !== 201) return { error: explain(nc.status, repo, 'write to') };
      const up = await call(`/git/refs/heads/${branch}`, { method: 'PATCH', body: JSON.stringify({ sha: nc.json.sha, force: false }) });
      if (up.status === 422 || up.status === 409) return { stale: true };
      if (up.status !== 200) return { error: explain(up.status, repo, 'write to') };
      return { shas: Object.fromEntries((nt.json.tree || []).filter((x) => x.type === 'blob').map((x) => [x.path, x.sha])) };
    }
  };
}

export const readme = (repo) => `# Bin Ctrl record

This private repo holds [Bin Ctrl](${APP_URL})'s labels and the hardware record: every part you keep, whether there's plenty, a few, or it needs ordering, where it lives, and the label Bin Ctrl prints for its bin.

- \`${LABELS_PATH}\` holds the labels: each one's part, height, colour, copies and whether it's printed, with the label sizes and test results.
- \`${RECORD_PATH}\` holds the parts, and nothing about labels, so other tools can use it. It opens in Bin Ctrl's Import too.
- Both are written by Bin Ctrl. Edit them there, not by hand, unless you know the format.
- \`${USES_PATH}\` is the uses log: one row per stock change, only ever added.
- \`${PROPOSALS_DIR}/\` holds changes your own Claude's hardware skill suggests, waiting for Accept or Decline in Bin Ctrl's Inventory.
- An older \`${OLD_RECORD_PATH}\` is from Bin Ctrl x0.0.5 and is no longer read once \`${RECORD_PATH}\` exists.
- Each sync is one commit, so the history of every change is in this repo's commits.
- Keep this repo private. It says what you have and where you keep it.

Repo: ${repo}
`;

// The labels repo once the parts have their own repo (BN-R142)
export const labelsReadme = (repo, partsRepo) => `# Bin Ctrl labels

This private repo holds the labels for [Bin Ctrl](${APP_URL}).

- \`${LABELS_PATH}\` is written by Bin Ctrl: each label's part, height, colour, copies and whether it's printed, with the label sizes and test results.
- The parts themselves, their stock and their history are in ${partsRepo ? `\`${partsRepo}\`` : 'the parts repo'}.
- Each sync is one commit, so the history of every change is in this repo's commits.
- Keep this repo private.

Repo: ${repo}
`;
// The parts repo (BN-R141): any tool may read and write it in this format
export const partsReadme = (repo) => `# Hardware record

This private repo holds a hardware record: every part you keep, whether there's plenty, a few, or it needs ordering, and where it lives. [Bin Ctrl](${APP_URL}) writes it, and any tool may read and write it in the same format.

- \`${RECORD_PATH}\` holds the parts. Nothing in it is about labels; Bin Ctrl keeps those in its own repo.
- \`${USES_PATH}\` is the uses log: one row per stock change, only ever added.
- \`${PROPOSALS_DIR}/\` holds changes your own Claude's hardware skill suggests, waiting for Accept or Decline in Bin Ctrl's Inventory.
- Each sync is one commit, so the history of every change is in this repo's commits.
- Keep this repo private. It says what you have and where you keep it.

Repo: ${repo}
`;
// A README Bin Ctrl may replace: missing, or one it wrote (an existing README of the person's own is left alone)
const ours = (f) => f.missing || (!f.error && f.text.includes(APP_URL));

// ---------- the record across one or two repos (BN-R140 to BN-R146) ----------
// Looks like one data file to syncOnce: readRecord() joins labels.json and hardware-record.json, writeRecord()
// writes whichever changed, to whichever repo holds it. partsGh null: one repo holds both (BN-R143).
// ro: { labels, parts } — a read-only side is never written (BN-R145).
export function recordStore({ labelsGh, partsGh = null, labelsRepo, partsRepo = null, ro = {} }) {
  let last = null;
  const split = !!partsGh && partsRepo !== labelsRepo;
  const key = (x) => [x.pIn, x.lSha || '-', x.pSha || '-'].join('|');
  const pGh = () => (split && last?.pIn === 'parts' ? partsGh : labelsGh);
  const pRepo = () => (split && last?.pIn === 'parts' ? partsRepo : labelsRepo);
  return {
    split, get last() { return last; },
    async readRecord({ local } = {}) {
      const lf = await labelsGh.read(LABELS_PATH); if (lf.error) return lf;
      let pf = { missing: true }, pIn = 'labels', needsMove = false, stray = null, v1 = false;
      const here = await labelsGh.read(RECORD_PATH); if (here.error) return here;
      if (split) {
        const there = await partsGh.read(RECORD_PATH); if (there.error) return there;
        if (!there.missing) { pf = there; pIn = 'parts'; if (!here.missing) stray = here; }
        else if (!here.missing) { pf = here; needsMove = true; }
        else pIn = 'parts';
      } else pf = here;
      if (pf.missing && lf.missing) { // an x0.0.5 repo, or nothing yet
        const o = await labelsGh.read(OLD_RECORD_PATH); if (o.error) return o;
        if (o.missing) { last = { pIn, lSha: null, pSha: null, old: true, ltop: {}, ptop: {} }; return { missing: true, pIn }; }
        pf = { text: o.text, sha: null }; v1 = true; pIn = 'labels'; needsMove = split;
      }
      // labels.json with no parts file: the parts are written from this device, never read as gone
      const partsText = pf.missing ? (lf.missing ? null : writeParts(local || { labels: [] })) : pf.text;
      const j = joinFiles(lf.missing ? null : lf.text, partsText);
      const where = j.error?.startsWith('labels.json') ? `${LABELS_PATH} in ${labelsRepo}` : `${v1 ? OLD_RECORD_PATH : RECORD_PATH} in ${pIn === 'parts' ? partsRepo : labelsRepo}`;
      if (j.error) return { error: { kind: 'unreadable', text: `${where} can't be read: ${j.error.replace(/^[a-z.-]+\.json: /, '')} Nothing on this device changed. Fix or remove the file on GitHub, then sync again.` } };
      const ltop = lf.missing ? {} : topOf(lf.text, LABELS_TOP), ptop = pf.missing || v1 ? {} : topOf(pf.text, PARTS_TOP);
      last = { pIn, needsMove, stray: !!stray, lSha: lf.missing ? null : lf.sha, pSha: pf.missing || v1 ? null : pf.sha, old: j.old || v1 || pf.missing || lf.missing && j.doc.labels.some((l) => !l.nolabel),
        lText: writeLabels(j.doc, ltop), pText: writeParts(j.doc, ptop), ltop, ptop };
      return { record: j.doc, sha: key(last), old: last.old, pIn, needsMove, stray: stray ? true : false };
    },
    async writeRecord(doc, sha, message) {
      if (!last) return { stale: true };
      const L = writeLabels(doc, last.ltop), P = writeParts(doc, last.ptop);
      const force = last.old || sha == null;
      const wantL = !ro.labels && (force || L !== last.lText), wantP = !ro.parts && (force || P !== last.pText);
      const gh = pGh(), same1 = gh === labelsGh;
      const madeL = !last.lSha, madeP = !last.pSha;
      if (same1 && wantL && wantP) {
        const r = await labelsGh.commitFiles([{ path: RECORD_PATH, text: P }, { path: LABELS_PATH, text: L }], message, { [RECORD_PATH]: last.pSha, [LABELS_PATH]: last.lSha });
        if (r.stale || r.error) return r;
        if (!r.empty) { last = { ...last, pSha: r.shas[RECORD_PATH], lSha: r.shas[LABELS_PATH], lText: L, pText: P, old: false }; await this.readmes({ madeL, madeP }); return { sha: key(last) }; }
      }
      if (wantP) { const w = await gh.write(RECORD_PATH, P, last.pSha, message); if (w.stale || w.error) return w; last = { ...last, pSha: w.sha, pText: P }; }
      if (wantL) { const w = await labelsGh.write(LABELS_PATH, L, last.lSha, message); if (w.stale || w.error) return w; last = { ...last, lSha: w.sha, lText: L }; }
      last = { ...last, old: false };
      await this.readmes({ madeL: madeL && wantL, madeP: madeP && wantP });
      return { sha: key(last) };
    },
    // A README for a repo Bin Ctrl just started writing, or one of its own that names the old layout
    async readmes({ madeL, madeP }) {
      if (!madeL && !madeP) return;
      const both = !split || last.pIn === 'labels';
      const lr = await labelsGh.read(README_PATH);
      const want = both ? readme(labelsRepo) : labelsReadme(labelsRepo, partsRepo);
      if (ours(lr) && (lr.missing || lr.text !== want)) await labelsGh.write(README_PATH, want, lr.sha || null, 'Bin Ctrl: README');
      if (!both) { const pr = await partsGh.read(README_PATH); if (ours(pr) && pr.missing) await partsGh.write(README_PATH, partsReadme(partsRepo), null, 'Bin Ctrl: README'); }
    },
    // Where the uses log and proposals live: with the parts (BN-R141)
    partsClient: () => pGh(), partsRepoName: () => pRepo()
  };
}

// ---------- moving the parts to their own repo (BN-R146, BN-A85) ----------
// Writes the parts repo first, reads it back to check every part, use row and proposal is there, and only then
// removes them from the labels repo in one commit. When the parts repo already has a different record it returns
// 'both' with the counts, and the caller asks; keep: 'labels' (the labels repo's parts) or 'parts' (the parts repo's). Returns { status: 'moved' | 'both' | 'error', ... }.
export async function moveParts({ labelsGh, partsGh, labelsRepo, partsRepo, keep = null }) {
  const fail = (text) => ({ status: 'error', error: { kind: 'move', text } });
  const err = (r) => ({ status: 'error', error: r.error });
  const lf = await labelsGh.read(LABELS_PATH); if (lf.error) return err(lf);
  let here = await labelsGh.read(RECORD_PATH); if (here.error) return err(here);
  if (here.missing) { const o = await labelsGh.read(OLD_RECORD_PATH); if (o.error) return err(o); if (!o.missing) here = { text: o.text, sha: null, v1: true }; }
  if (here.missing) return fail(`${labelsRepo} holds no parts to move.`);
  const there = await partsGh.read(RECORD_PATH); if (there.error) return err(there);
  const own = joinFiles(lf.missing ? null : lf.text, here.text);
  if (own.error) return fail(`${RECORD_PATH} in ${labelsRepo} can't be read: ${own.error}`);
  let partsText = writeParts(own.doc, here.v1 ? {} : topOf(here.text, PARTS_TOP));
  if (!there.missing) {
    const theirs = readData(there.text);
    if (theirs.error) return fail(`${RECORD_PATH} in ${partsRepo} can't be read: ${theirs.error}`);
    const mine = readData(partsText).doc;
    const alike = same(theirs.doc.labels.map(strip), mine.labels.map(strip));
    if (!alike && !keep) return { status: 'both', here: own.doc.labels.filter((l) => !l.orphan).length, there: theirs.doc.labels.length };
    if (keep === 'parts') partsText = there.text;
  }
  // The labels as they'll be kept, from labels.json or from the old record that still holds them
  const kept = joinFiles(writeLabels(own.doc, lf.missing ? {} : topOf(lf.text, LABELS_TOP)), partsText).doc;
  const labelsText = writeLabels(kept, lf.missing ? {} : topOf(lf.text, LABELS_TOP));
  const n = readData(partsText).doc.labels.length;
  // 1. The parts repo
  if (there.missing || there.text !== partsText) {
    const w = await partsGh.write(RECORD_PATH, partsText, there.missing ? null : there.sha, `Bin Ctrl: ${n} ${n === 1 ? 'part' : 'parts'} moved from ${labelsRepo}`);
    if (w.error) return err(w); if (w.stale) return fail(`${partsRepo} changed while the parts moved. Nothing was removed from ${labelsRepo}. Try again.`);
  }
  const lu = await labelsGh.read(USES_PATH); if (lu.error) return err(lu);
  const pu = await partsGh.read(USES_PATH); if (pu.error) return err(pu);
  let useIds = [];
  if (!lu.missing) {
    const mineU = readUsesCsv(lu.text), theirsU = pu.missing ? [] : readUsesCsv(pu.text);
    const ids = new Set(theirsU.map((u) => u.id)), all = [...theirsU, ...mineU.filter((u) => !ids.has(u.id))];
    useIds = mineU.map((u) => u.id);
    if (all.length !== theirsU.length) { const w = await partsGh.write(USES_PATH, usesToCsv(all), pu.missing ? null : pu.sha, `Bin Ctrl: ${mineU.length} use ${mineU.length === 1 ? 'row' : 'rows'} moved from ${labelsRepo}`); if (w.error) return err(w); if (w.stale) return fail(`${partsRepo} changed while the parts moved. Nothing was removed from ${labelsRepo}. Try again.`); }
  }
  const lp = await labelsGh.list(PROPOSALS_DIR); if (lp.error) return err(lp);
  const props = [];
  for (const x of lp.files) {
    const f = await labelsGh.read(x.path); if (f.error) return err(f); if (f.missing) continue;
    props.push({ path: x.path, text: f.text });
    const t = await partsGh.read(x.path); if (t.error) return err(t);
    if (t.missing || t.text !== f.text) { const w = await partsGh.write(x.path, f.text, t.missing ? null : t.sha, 'Bin Ctrl: proposal moved'); if (w.error) return err(w); }
  }
  const pr = await partsGh.read(README_PATH);
  if (pr.missing) await partsGh.write(README_PATH, partsReadme(partsRepo), null, 'Bin Ctrl: README');
  // 2. Read it all back before anything leaves the labels repo
  const back = await partsGh.read(RECORD_PATH); if (back.error || back.missing) return fail(`${partsRepo} couldn't be read back, so nothing was removed from ${labelsRepo}.`);
  const want = readData(partsText).doc.labels, got = readData(back.text).doc?.labels || [];
  const gotById = new Map(got.map((p) => [p.id, p]));
  if (want.some((p) => !gotById.has(p.id) || !same(strip(p), strip(gotById.get(p.id))))) return fail(`Not every part reached ${partsRepo}, so nothing was removed from ${labelsRepo}. Try again.`);
  if (useIds.length) { const bu = await partsGh.read(USES_PATH); const have = new Set(bu.missing || bu.error ? [] : readUsesCsv(bu.text).map((u) => u.id)); if (useIds.some((id) => !have.has(id))) return fail(`Not every use row reached ${partsRepo}, so nothing was removed from ${labelsRepo}. Try again.`); }
  for (const p of props) { const b = await partsGh.read(p.path); if (b.error || b.missing || b.text !== p.text) return fail(`Not every proposal reached ${partsRepo}, so nothing was removed from ${labelsRepo}. Try again.`); }
  // 3. One commit in the labels repo: labels.json kept, the parts files removed (they stay in its history)
  const lr = await labelsGh.read(README_PATH);
  // The x0.0.5 bin-ctrl.json goes too: an x0.0.7 device that finds no hardware-record.json would read it back in
  const changes = [{ path: LABELS_PATH, text: labelsText }, ...(ours(lr) ? [{ path: README_PATH, text: labelsReadme(labelsRepo, partsRepo) }] : []),
    ...(here.v1 ? [] : [{ path: RECORD_PATH, remove: true }]), { path: OLD_RECORD_PATH, remove: true }, ...(lu.missing ? [] : [{ path: USES_PATH, remove: true }]), ...props.map((p) => ({ path: p.path, remove: true }))];
  const c = await labelsGh.commitFiles(changes, `Bin Ctrl: parts moved to ${partsRepo}; the labels stay here`, { [LABELS_PATH]: lf.missing ? null : lf.sha, ...(here.v1 ? {} : { [RECORD_PATH]: here.sha }) });
  if (c.error) return err(c);
  if (c.stale || c.empty) return fail(`${labelsRepo} changed while the parts moved. The parts are safe in ${partsRepo}; sync, then move again to finish.`);
  return { status: 'moved', parts: n, uses: useIds.length, proposals: props.length };
}
const strip = (p) => { const { changed, ...rest } = p; return rest; };
