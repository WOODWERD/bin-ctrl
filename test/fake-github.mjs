// A fake api.github.com for tests: any number of repos, each with files and a commit history.
// Contents read and write with shas, folder listings, and the git data API that commitFiles uses
// (ref, commit, tree, new tree, new commit, move the ref). Nothing here touches the network.
import { toB64, fromB64, client, recordStore } from '../site/github.js';

export function fakeGitHub({ repos = ['me/bins'], canWrite = {}, private: priv = true } = {}) {
  let n = 0;
  const R = new Map(repos.map((r) => [r, { files: new Map(), head: null, commits: [] }]));
  const seen = [];
  const res = (status, json) => ({ status, json: async () => json });
  const can = (repo) => canWrite[repo] !== false;
  const commit = (repo, message) => { const r = R.get(repo); r.head = 'c' + (++n); r.commits.push({ sha: r.head, message, files: new Map(r.files) }); };
  const fetchFn = async (url, opts = {}) => {
    const method = opts.method || 'GET';
    seen.push({ url, method, auth: opts.headers?.Authorization, body: opts.body || '' });
    const m0 = url.match(/^https:\/\/api\.github\.com\/repos\/([^/]+\/[^/]+)(.*)$/);
    if (!m0 || !R.has(m0[1])) return res(404, {});
    const repo = m0[1], r = R.get(repo), path = m0[2].replace(/\?.*$/, '');
    if (path === '') return res(200, { private: priv, full_name: repo, default_branch: 'main', permissions: { push: can(repo) } });
    let m = path.match(/^\/contents\/(.+)$/);
    if (m) {
      if (method === 'GET') {
        const f = r.files.get(m[1]);
        if (f) return res(200, { content: toB64(f.text), sha: f.sha, encoding: 'base64' });
        const kids = [...r.files.keys()].filter((k) => k.startsWith(m[1] + '/'));
        return kids.length ? res(200, kids.map((k) => ({ type: 'file', name: k.split('/').pop(), path: k }))) : res(404, {});
      }
      if (!can(repo)) return res(403, {});
      const body = JSON.parse(opts.body), f = r.files.get(m[1]);
      if (f && body.sha !== f.sha) return res(409, { message: 'sha does not match' });
      if (!f && body.sha) return res(409, {});
      const sha = 'b' + (++n); r.files.set(m[1], { text: fromB64(body.content), sha, message: body.message });
      commit(repo, body.message);
      return res(f ? 200 : 201, { content: { sha } });
    }
    if (path === '/git/ref/heads/main') return r.head ? res(200, { object: { sha: r.head } }) : res(409, { message: 'Git Repository is empty.' });
    if ((m = path.match(/^\/git\/commits\/(.+)$/))) return res(200, { sha: m[1], tree: { sha: 't-' + m[1] } });
    if ((m = path.match(/^\/git\/trees\/t-(.+)$/))) {
      const c = r.commits.find((x) => x.sha === m[1]);
      return res(200, { tree: [...(c?.files || new Map())].map(([p, f]) => ({ path: p, type: 'blob', sha: f.sha })) });
    }
    if (!can(repo) && method !== 'GET') return res(403, {});
    if (path === '/git/trees' && method === 'POST') {
      const body = JSON.parse(opts.body), id = 'nt' + (++n);
      r.pending ||= new Map(); r.pending.set(id, body.tree);
      const out = body.tree.filter((x) => x.sha !== null).map((x) => ({ path: x.path, type: 'blob', sha: 'b' + (++n), text: x.content }));
      r.pendingOut ||= new Map(); r.pendingOut.set(id, out);
      return res(201, { sha: id, tree: out.map(({ path, type, sha }) => ({ path, type, sha })) });
    }
    if (path === '/git/commits' && method === 'POST') {
      const body = JSON.parse(opts.body), id = 'nc' + (++n);
      r.newCommits ||= new Map(); r.newCommits.set(id, body);
      return res(201, { sha: id });
    }
    if (path === '/git/refs/heads/main' && method === 'PATCH') {
      const body = JSON.parse(opts.body), nc = r.newCommits.get(body.sha);
      if (nc.parents[0] !== r.head) return res(422, { message: 'Update is not a fast forward' });
      for (const x of r.pending.get(nc.tree)) if (x.sha === null) r.files.delete(x.path);
      for (const x of r.pendingOut.get(nc.tree)) r.files.set(x.path, { text: x.text, sha: x.sha, message: nc.message });
      commit(repo, nc.message);
      return res(200, { object: { sha: r.head } });
    }
    return res(404, {});
  };
  const files = (repo = repos[0]) => R.get(repo).files;
  const put = (repo, path, text) => { R.get(repo).files.set(path, { text, sha: 'b' + (++n) }); commit(repo, `put ${path}`); };
  const gh = (repo = repos[0]) => client(repo, 'github_pat_SECRET', fetchFn);
  const store = (labelsRepo = repos[0], partsRepo = null, ro = {}) => recordStore({ labelsGh: gh(labelsRepo), partsGh: partsRepo ? gh(partsRepo) : null, labelsRepo, partsRepo, ro });
  const commits = (repo = repos[0]) => R.get(repo).commits;
  return { R, seen, files, put, gh, store, commits, fetchFn };
}
