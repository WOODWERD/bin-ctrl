// The person's own GitHub data repo (BN-R80 to BN-R93), copied from Tool Ctrl's github.js.
// Talks only to api.github.com, only for that repo. The token goes in a header, never in an address,
// and never into the labels, an export or the repo (BN-R82).
import { readData, writeData } from './core.js';
import { readUsesCsv, usesToCsv, proposalReadable } from './inventory.js';

// The hardware record (Call A). A repo from x0.0.5 holds bin-ctrl.json; it's read once and moved (BN-A84).
export const RECORD_PATH = 'hardware-record.json';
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
      return { private: !!r.json.private, canWrite: !!r.json.permissions?.push, name: r.json.full_name || repo };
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
    writeRecord(doc, sha, message) { return this.write(RECORD_PATH, writeData(doc), sha, message); }
  };
}

export const readme = (repo) => `# Hardware record

This private repo holds the hardware record for [Bin Ctrl](${APP_URL}): every part you keep, whether there's plenty, a few, or it needs ordering, where it lives, and the label Bin Ctrl prints for its bin.

- \`${RECORD_PATH}\` is written by Bin Ctrl. Edit it there, not by hand, unless you know the format. It opens in Bin Ctrl's Import too.
- \`${USES_PATH}\` is the uses log: one row per stock change, only ever added.
- \`${PROPOSALS_DIR}/\` holds changes your own Claude's hardware skill suggests, waiting for Accept or Decline in Bin Ctrl's Inventory.
- An older \`${OLD_RECORD_PATH}\` is from Bin Ctrl x0.0.5 and is no longer read once \`${RECORD_PATH}\` exists.
- Each sync is one commit, so the history of every change is in this repo's commits.
- Keep this repo private. It says what you have and where you keep it.

Repo: ${repo}
`;
