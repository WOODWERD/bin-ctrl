// Bin Ctrl page. Rules live in core.js and the label renderer; this file draws them and handles input.
// Two views (hardware record Gate B, BN-S20 to S28): Labels (Labels, Print) and Inventory (Inventory, To order,
// Review), with GitHub and Settings shared.
import * as c from './core.js';
import * as inv from './inventory.js';
import { loadDoc, saveDoc, loadSettings, saveSettings, loadSync, saveSync, loadConn, saveConn, loadUses, saveUses, loadProposals, saveProposals } from './store.js';
import { client, repoError, recordStore, moveParts } from './github.js';
import { syncOnce, syncUses, waiting as waitingDoc } from './sync.js';
import { loadFonts } from './label/fonts.js';
import { prepare, labelFile } from './label/render.js';
import { loadMarks, isDraft } from './label/marks.js';
import { WERA_PROFILE, WERA_HEX_KEY, BAR_LADDER, INCH_FOR_RUNG, inchName, COLOUR_CHOICES, BAR_CHOICES, groundFor, barFor } from './label/colour.js';
import { SAMPLES } from './label/samples.js';
import { testSheet, TEST_NAME, TEST_STEPS } from './label/testsheet.js';
import { packSheets, sheetSvg, sheetName, PRINT_TXT, SHEET } from './export/sheet.js';
import { buildPdf, pdfName, pdfLayout, PAGES } from './export/pdf.js';
import * as d11 from './export/d11.js';
import { svgToCanvas, canvasToPng } from './export/png.js';

const $ = (id) => document.getElementById(id);
// h('div', {class: 'x', onclick: fn}, 'text', child): every string goes in as text, never as markup
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e[k] = v;
    else if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v; // only for SVG this file makes itself
    else if (k === 'value') e.value = v;
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid instanceof Node ? kid : String(kid));
  return e;
}
const SEARCH_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
const nOf = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const phone = () => matchMedia('(max-width:767px)').matches;
const clone = (x) => structuredClone(x);

const S = {
  doc: loadDoc(), set: loadSettings(), fonts: null,
  open: null, sel: new Set(), q: '', f: { kind: '', size: '', status: '' }, fold: {}, scroll: {},
  view: '', paste: '', lengths: { fields: null, picked: new Set(), typed: '' }, focus: null,
  undo: null, saving: false, saveFailed: false, note: '',
  printIds: null, busy: '', offerMark: null, exportErr: '', pdfPage: null,
  d11: { client: null, info: null, printing: false, done: 0, total: 0, stop: false, error: '' },
  gh: loadConn(), sync: loadSync(), syncState: 'off', syncErr: null, conflict: null, choice: null, ghNote: '', connecting: false, ro: false,
  uses: loadUses(), props: loadProposals(),
  inv: { open: null, q: '', f: { stock: '', bin: '', kind: '', source: '' }, review: null, ask: null, busy: false, err: '', copied: '', later: new Set() },
};
// The All tools line for Inventory opens Bin Ctrl at #inventory (BN-R138)
if (location.hash === '#inventory') S.set.view = 'inv';
const invView = () => S.set.view === 'inv';
// Changes waiting for GitHub: the record's, and uses rows not yet logged there
const waiting = (base, d) => waitingDoc(base, d) + inv.pendingUses(S.uses);
if (S.gh) S.syncState = 'busy';
S.ro = !!S.sync?.readOnly;
// BN-R145: each repo has its own token rights. S.ro: the labels repo is look-only; S.roP: the parts. One repo: the same.
S.roP = S.gh?.parts ? !!S.sync?.readOnlyParts : S.ro;
const roAny = () => S.ro || S.roP, roAll = () => S.ro && S.roP;
const doc = () => S.doc;
const byId = (id) => doc().labels.find((l) => l.id === id);
const labelled = () => doc().labels.filter((l) => !l.nolabel); // the Labels view shows parts with a bin label (BN-R113)
const taken = () => new Set(doc().labels.map((l) => l.id));
const ROUTE_OF = { liene: 'B', pdf: 'PDF', d11: 'D11' };

// ---------- the label, prepared and checked (cached by its fields) ----------
const cache = new Map();
function look(l, route = ROUTE_OF[S.set.route] || 'B') {
  const key = route + JSON.stringify([l.kind, l.thread, l.length, l.head, l.drive, l.driveSize, l.threadForm, l.type, l.material, l.finish, l.size, l.mark, l.colour, l.bar, l.copies, S.set.colourRule, S.set.sizeBar, doc().sizes, !!S.marks]);
  let v = cache.get(key);
  if (!v) {
    if (cache.size > 4000) cache.clear();
    const p = prepare(S.fonts, l, doc().sizes, route, { ...S.set, marks: S.marks });
    const marks = p.setting === 'off' || l.mark === 'off' ? 'none' : p.setting;
    const list = c.checks(l, { sizes: doc().sizes, layoutNotes: p.L.notes, text: p.L.text, fonts: S.fonts, ratio: p.colour?.ratio ?? null, marks, missingMarks: S.marks ? p.missing : null });
    v = { p, checks: list, held: list.some((x) => x.hold), svg: null };
    cache.set(key, v);
  }
  return v;
}
const thumb = (l, route) => { const v = look(l, route); return (v.svg ||= labelFile(v.p)); };
const lineText = (l) => look(l).p.L.text.map((t) => t.text).filter(Boolean);

// ---------- saving (BN-R05) ----------
let timer = 0;
function commit() {
  S.saving = true; leds();
  clearTimeout(timer);
  timer = setTimeout(flush, 150);
}
function flush() {
  S.saveFailed = !saveDoc(doc());
  S.saving = false; leds();
  later();
}
function leds() {
  const L = labelled(), held = S.fonts ? L.filter((l) => look(l).held).length : 0;
  const set = (id, cls, text, title) => { const e = $(id); e.className = 'led ' + cls; e.querySelector('span').textContent = text; if (title) e.title = title; };
  set('ledLabels', S.saveFailed ? 'on-fault' : S.saving ? 'on-busy' : L.length ? 'on-ok' : '', S.saveFailed ? 'Not saved' : `Labels${L.length ? ' · ' + L.length : ''}`);
  set('ledChecks', !L.length ? '' : held ? 'on-fault' : 'on-ok', held ? `Checks · ${held} held` : 'Checks');
  set('ledPrint', S.busy || S.d11.printing ? 'on-busy' : printable().length ? 'on-ok' : '', S.busy ? 'Saving' : S.d11.printing ? 'Printing' : 'Print');
  const n = S.sync && S.gh ? waiting(S.sync.base, doc()) : 0;
  const [cls, text] = !S.gh ? ['', 'Sync off'] : {
    busy: ['on-busy', 'Syncing'], ok: ['on-ok', roAll() ? 'Synced · look only' : roAny() ? 'Synced · partly look only' : 'Synced'], conflict: ['on-busy', 'Sync · needs you'],
    offline: ['on-busy', `Offline · ${n} waiting`], error: ['on-fault', n ? `Sync · ${n} waiting` : 'Sync · needs you'], off: ['', 'Sync off'],
  }[S.syncState] || ['', 'Sync off'];
  set('ledSync', cls, text, S.gh ? `GitHub: ${S.gh.repo}${S.gh.parts ? ` and ${S.gh.parts.repo}` : ''}${S.syncErr?.side ? ` · ${S.syncErr.side === 'parts' ? 'Parts' : 'Labels'} needs attention` : ''}` : 'Not connected to GitHub');
  const w = waitingProps().length, o = inv.counts(doc().labels).order, on = inv.started(doc().labels, S.uses) || S.set.invStarted;
  set('ledInv', w || o ? 'on-busy' : on ? 'on-ok' : '', w ? `Inventory · ${w} waiting` : o ? `Inventory · ${o} to order` : 'Inventory', w ? 'Changes from the hardware skill are waiting to review' : 'What you have, and what to order');
}
const waitingProps = () => (S.props || []).filter((p) => inv.isWaiting(p) && !p.newer && !p.unreadable);

// ---------- Undo (BN-R04) ----------
function offerUndo(text, before) {
  S.undo = { text, before };
  $('undoText').textContent = text; $('undo').hidden = false;
}
function clearUndo() { S.undo = null; $('undo').hidden = true; }
$('undoBtn').onclick = () => { if (!S.undo) return; S.doc = S.undo.before; clearUndo(); cache.clear(); commit(); render(); };
// Every change goes through here. undo: the words for the Undo toast.
// need: what the change writes. 'label' only labels.json, 'part' only the parts, 'both' (the default) either.
function change(fn, undo, need = 'both') {
  if (need === 'label' ? S.ro : need === 'part' ? S.roP : roAny()) { render(); return; }
  const before = clone(doc());
  clearUndo();
  fn();
  if (undo) offerUndo(undo, before);
  commit(); render();
}
const touch = (l) => { l.changed = c.now(); };
// A part Inventory tracks keeps its place when its label is deleted
const tracked = (l) => !l.orphan && (!!l.stock || S.uses.some((u) => u.part === l.id));

// ---------- GitHub (BN-R80 to BN-R93), Tool Ctrl's flow; two repos (BN-R140 to BN-R149) ----------
// S.gh: { repo, token } is the labels repo, as before; S.gh.parts: { repo, token } once a parts repo is connected.
let syncTimer = 0, syncing = false, again = false, storeKey = '', storeObj = null;
function store() {
  const P = S.gh.parts, k = JSON.stringify([S.gh.repo, S.gh.token, P?.repo, P?.token, S.ro, S.roP]);
  if (k !== storeKey) {
    storeKey = k;
    storeObj = recordStore({ labelsGh: client(S.gh.repo, S.gh.token), partsGh: P ? client(P.repo, P.token) : null, labelsRepo: S.gh.repo, partsRepo: P?.repo || null, ro: { labels: S.ro, parts: S.roP } });
  }
  return storeObj;
}
// Which connection an error belongs to, so its card says so (BN-R144)
const sideOf = (err) => (S.gh?.parts && err?.text?.includes(S.gh.parts.repo) ? 'parts' : 'labels');
function later(ms = 4000) { if (!S.gh || roAll() || S.conflict || S.choice || S.move?.busy) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, ms); }
async function syncNow() {
  if (!S.gh || S.conflict || S.choice || S.move?.busy) return;
  if (syncing) { again = true; return; }
  if (!navigator.onLine) { S.syncState = 'offline'; leds(); render(); return; }
  syncing = true; S.syncState = 'busy'; leds();
  const snap = clone(doc()), st = store();
  const res = await syncOnce({ gh: st, repo: S.gh.repo, local: snap, base: S.sync?.base || null, sha: S.sync?.sha || null, readOnly: roAll() });
  if (res.status === 'synced') { const L = st.last || {}; S.sync = { ...S.sync, pIn: L.pIn, needsMove: !!L.needsMove, stray: !!L.stray }; await syncSide(); }
  syncing = false;
  applySync(res, snap);
  if (again) { again = false; later(500); }
}
// The uses log and the skill's proposals ride along with each sync, from wherever the parts are (BN-R118, BN-R131, BN-R141)
async function syncSide() {
  const api = store().partsClient();
  const u = await syncUses({ gh: api, local: S.uses, readOnly: S.roP });
  if (u.status === 'synced') { const sent = new Set(u.uses.filter((x) => !x.pending).map((x) => x.id)); S.uses = inv.mergeUses(S.uses.map((x) => (sent.has(x.id) ? { ...x, pending: false } : x)), u.uses.filter((x) => !x.pending)); saveUses(S.uses); }
  const pr = await api.readProposals();
  if (!pr.error) { S.props = pr.proposals; saveProposals(S.props); }
}
function applySync(res, snap) {
  if (res.status === 'error') { S.syncState = res.error.kind === 'offline' ? 'offline' : 'error'; S.syncErr = { ...res.error, side: sideOf(res.error) }; leds(); render(); return; }
  if (res.status === 'conflict') { S.conflict = res; S.syncState = 'conflict'; leds(); render(); return; }
  let next = res.record;
  if (snap && !c.same(snap, doc()) && !roAll()) next = c.mergeDocs(snap, doc(), res.record).doc; // edits made while it ran stay
  if (!c.same(next, doc())) { S.doc = next; cache.clear(); saveDoc(doc()); }
  S.sync = { ...S.sync, base: res.base, sha: res.sha, lastSync: new Date().toISOString(), lastMsg: res.message || S.sync?.lastMsg || '' };
  S.syncState = 'ok'; S.syncErr = null;
  saveSync(S.sync);
  leds(); render();
}
// side: 'labels' (the first repo, which holds both until a parts repo is connected) or 'parts'
async function connect(repo, token, side = 'labels') {
  repo = repo.trim(); token = token.trim();
  if (side === 'parts' && !token) token = S.gh?.token || ''; // one token may cover both repos (BN-R144)
  S.ghNote = repoError(repo) || (!token ? 'Paste the token from GitHub.' : side === 'parts' && repo === S.gh?.repo ? 'That\'s the labels repo. Choose another repo for the parts, or leave both in one.' : '');
  if (S.ghNote) { S.ghSide = side; render(); return; }
  S.connecting = side; S.ghSide = side; render();
  const api = client(repo, token);
  const chk = await api.check();
  const stop = (msg) => { S.connecting = false; S.ghNote = msg; render(); };
  if (chk.error) return stop(chk.error.text);
  const ro = !chk.canWrite; // BN-R89, BN-R145: a read-only token makes that side look-only
  if (side === 'parts') {
    S.gh = { ...S.gh, parts: { repo, token } }; saveConn(S.gh); S.roP = ro;
    S.sync = { ...S.sync, privateParts: chk.private, readOnlyParts: ro, sha: null }; S.syncErr = null; S.connecting = false; S.ghNote = '';
    saveSync(S.sync);
    return syncNow();
  }
  if (S.gh && S.gh.repo === repo && S.sync?.base) { // a new token for the same repo carries on
    S.gh = { ...S.gh, repo, token }; saveConn(S.gh); S.ro = ro; if (!S.gh.parts) S.roP = ro;
    S.sync = { ...S.sync, private: chk.private, readOnly: ro }; S.syncErr = null; S.connecting = false; S.ghNote = '';
    return syncNow();
  }
  S.gh = { repo, token }; S.ro = ro; S.roP = ro;
  const st = store();
  const rem = await st.readRecord({ local: doc() });
  if (rem.error) { S.gh = null; return stop(rem.error.text); }
  if (rem.missing && ro) { S.gh = null; return stop(`There are no labels in ${repo} yet, and this token can only read. Connect a device with a write token first.`); }
  saveConn(S.gh);
  S.sync = { private: chk.private, base: null, sha: null, readOnly: ro }; S.connecting = false; S.ghNote = '';
  if (rem.missing) return syncNow();
  // BN-R85: both have labels, so ask which to keep
  if (!ro && doc().labels.length && !c.same(doc(), rem.record)) { S.choice = { remote: rem.record, sha: rem.sha }; render(); return; }
  applySync({ status: 'synced', record: rem.record, base: rem.record, sha: rem.sha }, null);
}
async function d11Connect(any, viaSerial = false) { const D = S.d11; D.error = ''; const r = await d11.connect({ any, viaSerial }); D.detail = r.detail || ''; if (r.error) D.error = r.error === 'cancelled' ? '' : r.text; else { D.client = r.client; D.info = r.info; } render(); }
function disconnect(side = 'labels') {
  clearTimeout(syncTimer);
  if (side === 'parts' && S.gh?.parts) { // the parts go back to living with the labels (BN-R143)
    const { parts, ...rest } = S.gh; S.gh = rest; saveConn(S.gh); S.roP = S.ro;
    S.sync = { ...S.sync, sha: null, privateParts: undefined, readOnlyParts: undefined, needsMove: false, stray: false }; S.move = null; S.syncErr = null; saveSync(S.sync);
    syncNow(); return;
  }
  S.gh = null; S.sync = null; S.syncState = 'off'; S.syncErr = null; S.conflict = null; S.choice = null; S.ro = false; S.roP = false; S.props = []; S.move = null; saveProposals(null);
  saveConn(null); saveSync(null); leds(); render();
}
// BN-R146: move the parts, their history and the proposals to the parts repo, with Drew's yes
async function moveNow(keep = null) {
  if (!S.gh?.parts || roAny()) return;
  S.move = { busy: true }; render();
  if (waiting(S.sync?.base, doc())) { S.move = null; await syncNow(); if (waiting(S.sync?.base, doc())) { S.move = { err: 'Some changes haven\'t reached GitHub yet. Sync, then move.' }; render(); return; } S.move = { busy: true }; render(); }
  const r = await moveParts({ labelsGh: client(S.gh.repo, S.gh.token), partsGh: client(S.gh.parts.repo, S.gh.parts.token), labelsRepo: S.gh.repo, partsRepo: S.gh.parts.repo, keep });
  if (r.status === 'both') { S.move = { both: r }; render(); return; }
  if (r.status === 'error') { S.move = { err: r.error.text }; render(); return; }
  S.move = { done: `Moved ${nOf(r.parts, 'part')}${r.uses ? `, ${nOf(r.uses, 'history row')}` : ''}${r.proposals ? ` and ${nOf(r.proposals, 'proposal')}` : ''} to ${S.gh.parts.repo}. The labels stay in ${S.gh.repo}.` };
  S.sync = { ...S.sync, sha: null, needsMove: false, stray: false }; saveSync(S.sync);
  storeKey = ''; await syncNow();
}
addEventListener('online', () => { if (S.gh) syncNow(); });
addEventListener('offline', () => { if (S.gh) { S.syncState = 'offline'; leds(); render(); } });
async function resolve(i, keep) {
  const cf = S.conflict;
  c.resolveConflict(cf.merged, cf.conflicts[i], keep);
  cf.conflicts.splice(i, 1);
  if (cf.conflicts.length) { render(); return; }
  S.conflict = null; S.syncState = 'busy'; leds();
  S.doc = cf.merged; cache.clear(); saveDoc(doc());
  S.sync = { ...S.sync, base: cf.remote, sha: cf.remoteSha };
  syncNow();
}

// ---------- files ----------
function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const readFile = (f) => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = fail; r.readAsText(f); });
const scripts = {};
const loadScript = (src) => (scripts[src] ||= new Promise((ok, no) => { const s = h('script', { src }); s.onload = ok; s.onerror = () => no(new Error('Could not load ' + src)); document.head.append(s); }));
const pickFile = (accept, fn) => { const i = h('input', { type: 'file', accept }); i.onchange = () => i.files[0] && fn(i.files[0]); i.click(); };

async function importFile(f) {
  S.note = '';
  if (/\.xlsx?$/i.test(f.name)) { S.note = `${f.name} is an Excel file. Save it as .csv, then import that.`; render(); return; }
  const text = await readFile(f);
  if (/\.json$/i.test(f.name) || text.trim().startsWith('{')) {
    const r = c.readData(text);
    if (r.error) { S.note = r.error; render(); return; }
    if (doc().labels.length && !confirm(`Replace the labels and parts here with this file? It holds ${nOf(r.doc.labels.length, 'part')}. Undo brings these back.`)) return;
    change(() => { S.doc = r.doc; cache.clear(); S.open = null; S.sel.clear(); }, `Imported ${nOf(r.doc.labels.length, 'label')}`);
    if (r.held.length) { S.note = `${nOf(r.held.length, 'row')} had values Bin Ctrl didn't know; those fields were left empty: ${r.held.slice(0, 5).map((x) => `row ${x.row} (${x.why.join(', ')})`).join('; ')}.`; render(); }
    return;
  }
  const r = c.readCsv(text);
  if (r.error) { S.note = r.error; render(); return; }
  const ids = new Set(doc().labels.map((l) => l.id));
  const updated = r.labels.filter((l) => ids.has(l.id)).length, added = r.labels.length - updated; // counted first: the Undo words are made before the change runs
  change(() => {
    for (const l of r.labels) {
      const i = doc().labels.findIndex((x) => x.id === l.id);
      if (i >= 0 && ids.has(l.id)) doc().labels[i] = { ...l, added: doc().labels[i].added }; else doc().labels.push(l);
    }
  }, `Imported ${nOf(added, 'label')}${updated ? `, ${updated} updated` : ''}`);
  if (r.held.length) { S.note = `${nOf(r.held.length, 'row')} had values Bin Ctrl didn't know; those fields were left empty: ${r.held.slice(0, 5).map((x) => `row ${x.row} (${x.why.join(', ')})`).join('; ')}.`; render(); }
}

// ---------- dialogs ----------
const dlg = $('dlg');
function openDialog(title, body, onsave, saveText = 'Save') {
  const err = h('p', { class: 'small', style: 'color:var(--fault);margin:0', role: 'alert' });
  const form = h('form', { method: 'dialog', class: 'stack', onsubmit: (e) => { e.preventDefault(); const msg = onsave(form); if (msg) { err.textContent = msg; return; } dlg.close(); } });
  form.append(h('h2', {}, title), ...[body].flat().filter(Boolean), err,
    h('div', { class: 'row' }, onsave && h('button', { type: 'submit', class: 'key go' }, saveText), h('span', { class: 'sp' }), h('button', { type: 'button', class: 'key', onclick: () => dlg.close() }, onsave ? 'Cancel' : 'Close')));
  dlg.replaceChildren(form); dlg.showModal();
  form.querySelector('input:not([type=checkbox]),select,textarea')?.focus();
}

// ---------- small parts ----------
const area = (n, id, title, desc, state, stateCls, ...body) => h('section', { class: 'tier', id },
  h('div', { class: 'tier-h' }, h('span', { class: 'n' }, n), h('h2', {}, title), h('span', { class: 'tier-d' }, desc), h('span', { class: `tier-s ${stateCls}` }, state)),
  h('div', { class: 'pad' }, ...body));
const draftTag = () => h('span', { class: 'drafttag', title: 'Draft marks from Icon Ctrl, not yet approved. They may change before release.' }, 'Draft marks');
const field = (label, input, cls = '') => h('label', { class: `f ${cls}` }, h('span', {}, label), input);
const seg = (opts, on, pick, label) => h('span', { class: 'segc', role: 'group', 'aria-label': label },
  opts.map(([v, text]) => h('button', { type: 'button', 'aria-pressed': String(v === on), onclick: () => pick(v) }, text)));
// Swatch pickers for the Colour and Thread bar overrides (BN-R103). auto: the swatch Auto would give, or null for white/none.
const COLOUR_OPTS = () => COLOUR_CHOICES.map((k) => k === 'white' ? ['white', 'White', '#FFFFFF'] : [k, `${WERA_PROFILE[k].name} · ${WERA_PROFILE[k].label}`, WERA_PROFILE[k].hex]);
const BAR_OPTS = () => BAR_CHOICES.map((k) => k === 'none' ? ['none', 'None', null] : [k, `${WERA_HEX_KEY[k].name} · M${k}`, WERA_HEX_KEY[k].hex]);
const swatches = (opts, on, pick, label, { compact = false, autoHex = null, mixed = false } = {}) => h('span', { class: `segc swc${compact ? ' compact' : ''}`, role: 'group', 'aria-label': label },
  [[null, 'Auto', autoHex, true], ...opts].map(([v, text, hex, isAuto]) => h('button', { type: 'button', 'aria-pressed': String(!mixed && v === on), 'aria-label': `${label}: ${text}`, title: text, onclick: () => pick(v) },
    h('i', { class: `dot${hex ? '' : ' none'}${hex === '#FFFFFF' ? ' light' : ''}${isAuto ? ' auto' : ''}`, style: hex ? `background:${hex}` : '' }),
    (!compact || v === null || v === 'none') && h('span', {}, compact && v === 'none' ? 'None' : text))));
const select = (name, list, value, onpick, blank = '—') => h('select', { class: 'in', name, onchange: (e) => onpick(e.target.value || null) },
  blank != null && h('option', { value: '' }, blank), list.map((x) => { const o = h('option', { value: x.key }, x.name); if (x.key === value) o.selected = true; return o; }));
const rd = (dt, dd) => h('div', {}, h('dt', {}, dt), h('dd', {}, dd));
const health = (cls, b, text, ...more) => h('div', { class: `health ${cls}` }, h('b', {}, b), h('span', {}, text), ...more);
const svgEl = (s, cls) => h('span', { class: cls, html: s });
const sizeName = (key) => { const s = doc().sizes.find((x) => x.key === String(key)); return s ? `${s.height} mm` : `${key} mm`; };
const lengthText = (l) => (!l.length ? '' : l.length.unit === 'in' ? `${l.length.value}″` : l.length.value);
const kindName = (l) => (l.kind === 'screw' && l.head ? `${c.nameOf(c.HEADS, l.head)} screw` : c.nameOf(c.KINDS, l.kind));

// ---------- the list (BN-R01 to BN-R04) ----------
function visible() {
  const q = S.q.trim();
  return c.sortLabels(labelled(), S.set.sort).filter((l) => (!q || c.matches(l, q)) && (!S.f.kind || l.kind === S.f.kind) && (!S.f.size || l.size === S.f.size)
    && (!S.f.status || (S.f.status === 'held' ? look(l).held : l.status === S.f.status)));
}
const thumbW = () => (phone() ? 140 : 162);
const rowH = (l) => Math.max(48, Math.ceil(thumbW() * (doc().sizes.find((s) => s.key === l.size)?.height || 9) / 36) + 11);
const GHH = () => (matchMedia('(pointer:coarse)').matches ? 44 : 34);

function vlist(key, rows) {
  const box = h('div', { class: 'vlist', role: 'list' });
  const spacer = h('div', { class: 'spacer' });
  box.append(spacer);
  const tops = []; let y = 0;
  for (const r of rows) { tops.push(y); y += r.hgt; }
  spacer.style.height = y + 'px';
  let last = '';
  const paint = () => {
    const top = box.scrollTop, bot = top + (box.clientHeight || 600) + 400;
    let lo = 0, hi = rows.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (tops[m] + rows[m].hgt < top - 200) lo = m + 1; else hi = m; }
    let end = lo; while (end < rows.length && tops[end] < bot) end++;
    const sig = `${lo}:${end}:${Math.round(top)}`;
    if (sig === last) return; last = sig;
    spacer.textContent = '';
    for (let i = lo; i < end; i++) { const n = rows[i].el(); n.classList.add('vrow'); n.style.top = tops[i] + 'px'; n.style.height = rows[i].hgt + 'px'; spacer.append(n); }
    let g = -1; for (let i = Math.min(lo + 40, rows.length - 1); i >= 0; i--) if (rows[i].g && tops[i] <= top) { g = i; break; }
    if (g >= 0 && tops[g] < top) { const n = rows[g].el(); n.classList.add('vrow'); n.style.top = top + 'px'; n.style.zIndex = 2; spacer.append(n); }
    S.scroll[key] = top;
  };
  box.onscroll = () => requestAnimationFrame(paint);
  requestAnimationFrame(() => { box.scrollTop = S.scroll[key] || 0; last = ''; paint(); });
  return box;
}
function labelRow(l) {
  const v = look(l), lines = lineText(l);
  const st = v.held ? ['att', 'Held'] : l.status === 'printed' ? ['ok', 'Printed'] : ['', 'New'];
  const sel = S.sel.has(l.id);
  return h('div', { class: `lrow${S.open === l.id ? ' sel' : ''}${v.held ? ' held' : ''}`, role: 'listitem', tabindex: '0',
    onclick: (e) => { if (e.target.type === 'checkbox') return; openLabel(l.id); },
    onkeydown: (e) => { if (e.key === 'Enter') openLabel(l.id); } },
  h('input', { type: 'checkbox', checked: sel, 'aria-label': `Select ${lines[0] || 'label'}`, onchange: (e) => { if (e.target.checked) S.sel.add(l.id); else S.sel.delete(l.id); render(); } }),
  h('span', { class: 'thumb', html: thumb(l) }),
  h('span', { class: 'sr' }, lines.join(', ')),
  h('span', { class: 'sz' }, `${sizeName(l.size)}${l.copies > 1 ? ` · ×${l.copies}` : ''}`, (l.stock === 'few' || l.stock === 'order') && h('span', { class: `tag ${l.stock}` }, l.stock === 'few' ? 'Few' : 'Order')),
  h('span', { class: `st ${st[0]}` }, st[1]));
}
function openLabel(id) {
  S.open = id; document.body.classList.toggle('open', !!id); render();
  if (phone()) $('labels')?.scrollIntoView();
}
const ghead = (name, count, folded, onclick) => h('button', { type: 'button', class: 'ghead', onclick, 'aria-expanded': String(!folded) },
  h('span', { class: 'tw' }, folded ? '▸' : '▾'), h('span', { class: 'gn' }, name), h('span', { class: 'gc' }, String(count)));
function listView(labels) {
  const rows = [];
  if (S.set.group === 'where') {
    const groups = new Map();
    for (const l of labels) { const g = l.where || 'No place yet'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(l); }
    const names = [...groups.keys()].sort((a, b) => (a === 'No place yet') - (b === 'No place yet') || a.localeCompare(b));
    for (const g of names) {
      const ls = groups.get(g), shut = !!S.fold[g];
      rows.push({ g: true, hgt: GHH(), el: () => ghead(g, ls.length, shut, () => { S.fold[g] = !S.fold[g]; render(); }) });
      if (!shut) for (const l of ls) rows.push({ hgt: rowH(l), el: () => labelRow(l) });
    }
  } else for (const l of labels) rows.push({ hgt: rowH(l), el: () => labelRow(l) });
  return vlist('labels', rows);
}

// ---------- fast entry (BN-R10 to BN-R17) ----------
// Thread form choices (BN-R107): the blank choice is Machine
const FORM_OPTS = [{ key: 'plastic', name: 'Plastic (thread-forming)' }];
function carried() { // New rows take the size, material, finish and Where of the row above, or the last added
  const from = (S.open && byId(S.open)) || [...doc().labels].sort((a, b) => (a.changed || '').localeCompare(b.changed || '')).pop();
  return from ? { size: from.size, material: from.material, finish: from.finish, where: from.where } : {};
}
function addLabel() {
  let l;
  change(() => { l = c.makeLabel({ kind: 'screw', ...carried() }, taken()); doc().labels.push(l); });
  S.focus = 'thread'; openLabel(l.id);
}
function dupOpen(next) {
  const o = S.open && byId(S.open);
  if (!o || roAny()) return;
  let l, end = false;
  change(() => {
    const over = {};
    if (next && o.length) { const n = c.nextLength(o.length); end = n.atEnd; over.length = { value: n.value, unit: n.unit }; }
    l = c.duplicate(o, taken(), over);
    doc().labels.splice(doc().labels.indexOf(o) + 1, 0, l);
  }, next ? 'Added the next length' : 'Duplicated');
  S.note = end ? `${lengthText(o)} is the end of the series, so the copy keeps it.` : '';
  S.focus = 'length'; openLabel(l.id);
}
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'd' || e.altKey) return;
  if (!S.open || dlg.open) return;
  e.preventDefault();
  document.activeElement?.blur?.(); // a field being typed in saves first
  setTimeout(() => dupOpen(e.shiftKey), 0);
});

// ---------- the open label (BN-S03) ----------
function edit(l, fn, need) { change(() => { fn(l); touch(l); }, undefined, need); }
function detailView(l) {
  if (l.orphan) return orphanView(l);
  const v = look(l), lines = lineText(l), ro = roAny();
  const dis = ro ? { disabled: true } : {}, ldis = S.ro ? { disabled: true } : {}; // part fields need both repos; label fields only the labels repo
  const sz = doc().sizes.find((s) => s.key === l.size) || doc().sizes[0];
  const thr = h('input', { class: 'in m', name: 'thread', value: l.thread ? (l.thread.system ? c.threadText(l.thread).replace(' × ', 'x') : l.thread.raw) : '', placeholder: 'M3 or #8-32', autocomplete: 'off', spellcheck: 'false', ...dis,
    onchange: (e) => edit(l, (x) => { const r = c.parseThread(e.target.value); x.thread = r.error ? { system: null, raw: r.raw } : r.thread; if (x.length && x.thread?.system) x.length = c.parseLength(x.length.value, x.thread, x.length.unit); }) });
  const len = h('input', { class: 'in m', name: 'length', value: l.length?.value || '', placeholder: l.thread?.system === 'unified' ? '1/2' : '20', autocomplete: 'off', spellcheck: 'false', ...dis,
    onchange: (e) => edit(l, (x) => { x.length = c.parseLength(e.target.value, x.thread, x.length?.unit || null); }) });
  const unit = select('unit', [{ key: 'mm', name: 'mm' }, { key: 'in', name: 'in' }], l.length?.unit || (l.thread?.system === 'unified' ? 'in' : 'mm'), (u) => edit(l, (x) => { if (x.length) x.length = c.parseLength(x.length.value, x.thread, u || 'mm'); }), null);
  unit.style.width = '72px'; unit.setAttribute('aria-label', 'Length unit');
  const fields = [
    field('Kind', select('kind', c.KINDS, l.kind, (k) => edit(l, (x) => { x.kind = k || 'screw'; if (x.kind === 'bolt') { x.head = 'hex'; x.drive = null; } if (!['screw', 'bolt'].includes(x.kind)) x.head = null; if (x.kind !== 'screw') x.threadForm = null; if (!['screw', 'set'].includes(x.kind)) { x.drive = null; x.driveSize = ''; } if (!c.TYPES[x.kind]) x.type = null; if (['nut', 'washer'].includes(x.kind)) x.length = null; }), null)),
    field('Thread', thr),
    !['nut', 'washer'].includes(l.kind) && field('Length', h('span', { class: 'pair' }, len, l.length ? unit : null)),
    l.kind === 'screw' && field('Head', select('head', c.HEADS, l.head, (k) => edit(l, (x) => { x.head = k; }))),
    l.kind === 'bolt' && field('Head', h('input', { class: 'in', value: 'Hex', disabled: true })),
    ['screw', 'set'].includes(l.kind) && field('Drive', h('span', { class: 'pair' }, select('drive', c.DRIVES, l.drive, (k) => edit(l, (x) => { x.drive = k; })),
      h('input', { class: 'in m', name: 'driveSize', value: l.driveSize || '', placeholder: 'size', style: 'width:64px', ...dis, onchange: (e) => edit(l, (x) => { x.driveSize = e.target.value.trim(); }) }))),
    l.kind === 'screw' && field('Thread form', select('threadForm', FORM_OPTS, l.threadForm, (k) => edit(l, (x) => { x.threadForm = k; }), 'Machine')),
    c.TYPES[l.kind] && field(l.kind === 'set' ? 'Point' : l.kind === 'standoff' ? 'Ends' : 'Type', select('type', c.TYPES[l.kind], l.type, (k) => edit(l, (x) => { x.type = k; }))),
    field('Material', select('material', c.MATERIALS, l.material, (k) => edit(l, (x) => { x.material = k; }))),
    field('Finish', select('finish', c.FINISHES, l.finish, (k) => edit(l, (x) => { x.finish = k; }))),
    field('Label height, mm', seg(doc().sizes.map((s) => [s.key, String(s.height)]), l.size, (k) => edit(l, (x) => { x.size = k; }, 'label'), 'Label height')),
    field('Copies', h('input', { class: 'in m', name: 'copies', type: 'number', min: '1', max: '999', value: String(l.copies), ...ldis, onchange: (e) => edit(l, (x) => { x.copies = Math.max(1, parseInt(e.target.value, 10) || 1); }, 'label') })),
    field('Where', h('input', { class: 'in', name: 'where', value: l.where, list: 'wheres', autocomplete: 'off', ...dis, onchange: (e) => edit(l, (x) => { x.where = e.target.value.trim(); }) }), 'w2'),
    !S.ro && field('Colour', swatches(COLOUR_OPTS(), l.colour || null, (k) => edit(l, (x) => { x.colour = k; }, 'label'), 'Colour', { autoHex: groundFor(l, S.set.colourRule)?.hex || '#FFFFFF' }), 'w3'),
    !S.ro && field('Thread bar', swatches(BAR_OPTS(), l.bar || null, (k) => edit(l, (x) => { x.bar = k; }, 'label'), 'Thread bar', { autoHex: S.set.sizeBar !== false ? barFor(l)?.hex || null : null }), 'w3'),
    field('Note', h('input', { class: 'in', name: 'note', value: l.note, placeholder: 'Only in Bin Ctrl, never printed', ...dis, onchange: (e) => edit(l, (x) => { x.note = e.target.value; }) }), 'w3'),
  ];
  const col = v.p.colour, bar = v.p.bar;
  return h('div', { class: 'panel detailcol' },
    h('button', { type: 'button', class: 'backl phone-only', style: 'background:none;border:0;padding:0;cursor:pointer;text-align:left', onclick: () => openLabel(null) }, '← Labels'),
    h('div', { class: 'sub' }, h('h3', {}, lines[0] || 'New label'), h('span', { class: 'small' }, `${l.where || 'No place yet'} · ${l.status === 'printed' ? 'Printed' : 'New'}`), h('span', { class: 'sp', style: 'flex:1' }),
      !ro && h('span', { class: 'small keys' }, h('span', { class: 'kbd' }, '⌘D'), 'Duplicate ', h('span', { class: 'kbd' }, '⌘⇧D'), 'Next length')),
    v.p.drawn.some(isDraft) && h('p', { class: 'small', style: 'margin:0' }, draftTag(), ' This label shows draft marks from Icon Ctrl, not yet approved.'),
    h('div', { class: 'proof' }, svgEl(thumb(l), 'big'),
      h('div', { class: 'true' }, svgEl(labelFile(v.p, { width: `${sz.width}mm`, height: `${sz.height}mm` })), h('span', {}, `True size, ${sz.width} × ${sz.height} mm`))),
    h('div', { class: 'fg' }, fields),
    h('datalist', { id: 'wheres' }, [...new Set(doc().labels.map((x) => x.where).filter(Boolean))].map((w) => h('option', { value: w }))),
    h('div', { class: 'row', style: 'gap:21px' },
      h('span', { class: 'rd2' }, h('i', { style: `background:${v.p.ground}` }), col ? [col.name, h('span', {}, ` · ${col.chosen ? 'your choice' : l.kind === 'screw' ? 'drive type, Wera profile' : 'Wera profile'}`)] : ['White', h('span', {}, v.p.chosen ? ' · your choice' : S.set.colourRule === 'white' ? ' · colour is off in Settings' : ' · no drive colour')]),
      bar && h('span', { class: 'rd2' }, h('i', { class: 'bar', style: `background:${bar.hex}` }), `${bar.name} bar`, h('span', {}, bar.chosen ? ' · your choice' : ` · thread ${bar.why}`)), !bar && l.bar === 'none' && h('span', { class: 'rd2' }, 'No bar', h('span', {}, ' · your choice'))),
    v.checks.length > 0 && h('div', { class: 'checks' }, v.checks.map((x) => health(x.hold ? 'bad' : x.id === 'BN-K07' || x.id === 'BN-K08' ? '' : 'warn', x.hold ? 'Held' : 'Note', x.text))),
    S.note && health('', 'Note', S.note),
    !ro && h('div', { class: 'row' },
      h('button', { type: 'button', class: 'key', onclick: () => dupOpen(false) }, 'Duplicate'),
      h('button', { type: 'button', class: 'key', onclick: () => dupOpen(true), disabled: !l.length }, 'Next length'),
      h('button', { type: 'button', class: 'key', onclick: () => edit(l, (x) => { x.status = x.status === 'printed' ? 'new' : 'printed'; }, 'label') }, l.status === 'printed' ? 'Mark new' : 'Mark printed'),
      h('span', { class: 'sp' }),
      h('button', { type: 'button', class: 'key stop', onclick: () => { const name = lines[0] || 'label'; const keep = tracked(l); change(() => { if (keep) { l.nolabel = true; touch(l); } else doc().labels.splice(doc().labels.indexOf(l), 1); S.sel.delete(l.id); }, keep ? `Removed the label for ${name}. The part stays in Inventory.` : `Deleted ${name}`); openLabel(null); } }, 'Delete')));
}

// BN-R148, BN-K23: a label whose part is gone from the parts record. Delete it, or point it at a part that has no label.
function orphanView(l) {
  const free = c.sortLabels(doc().labels.filter((x) => x.nolabel && !x.orphan), 'size');
  const pick = h('select', { class: 'in', name: 'part', disabled: S.ro }, h('option', { value: '' }, free.length ? 'Choose a part' : 'No part without a label'), free.map((x) => h('option', { value: x.id }, `${inv.partName(x)} · ${inv.partWhat(x)}${x.where ? ` · ${x.where}` : ''}`)));
  return h('div', { class: 'panel detailcol' },
    h('button', { type: 'button', class: 'backl phone-only', style: 'background:none;border:0;padding:0;cursor:pointer;text-align:left', onclick: () => openLabel(null) }, '← Labels'),
    h('div', { class: 'sub' }, h('h3', {}, 'A label with no part'), h('span', { class: 'small' }, `${l.size} mm · ${nOf(l.copies, 'copy', 'copies')} · ${l.status === 'printed' ? 'Printed' : 'New'}`)),
    health('bad', 'Held', 'This label\'s part isn\'t in the parts record anymore. Delete the label or choose a part.'),
    !S.ro && h('div', { class: 'fg' }, field('Part', pick, 'w3')),
    !S.ro && h('div', { class: 'row' },
      h('button', { type: 'button', class: 'key go', onclick: () => { const p = byId(pick.value); if (!p) return; change(() => { for (const k of c.LABEL_KEYS) p[k] = structuredClone(l[k]); p.nolabel = false; touch(p); doc().labels.splice(doc().labels.indexOf(l), 1); }, `The label now belongs to ${inv.partName(p)}`, 'label'); openLabel(p.id); } }, 'Use this part'),
      h('span', { class: 'sp' }),
      h('button', { type: 'button', class: 'key stop', onclick: () => { change(() => { doc().labels.splice(doc().labels.indexOf(l), 1); S.sel.delete(l.id); }, 'Deleted the label', 'label'); openLabel(null); } }, 'Delete')));
}

// ---------- Labels area ----------
function labelsArea() {
  const all = labelled();
  if (S.view === 'lengths') return area(1, 'labels', 'Labels', 'Add lengths', `${S.lengths.picked.size} to add`, 'busy', ...lengthsView());
  if (S.view === 'paste') return area(1, 'labels', 'Labels', 'Paste a list', '', 'busy', ...pasteView());
  const tools = h('div', { class: 'tools listonly' },
    !roAny() && h('button', { type: 'button', class: 'key go', onclick: addLabel }, 'Add label'),
    !roAny() && h('button', { type: 'button', class: 'key', onclick: () => { S.view = 'lengths'; S.lengths = { fields: { kind: 'screw', thread: null, head: null, drive: null, driveSize: '', threadForm: null, type: null, size: '9', ...carried() }, picked: new Set(), typed: '' }; render(); } }, 'Add lengths'),
    !roAny() && h('button', { type: 'button', class: 'key', onclick: () => { S.view = 'paste'; render(); } }, 'Paste a list'),
    h('span', { class: 'sp' }),
    h('a', { class: 'key', href: 'bin-ctrl-template.csv', download: 'bin-ctrl-template.csv', title: 'A spreadsheet with the columns Bin Ctrl reads and a few example rows' }, 'Download template'),
    !roAny() && h('button', { type: 'button', class: 'key', onclick: () => pickFile('.json,.csv,text/csv,application/json', importFile) }, 'Import'));
  if (!all.length) {
    return area(1, 'labels', 'Labels', 'What each bin holds', 'No labels yet', 'idle',
      h('div', { class: 'empty' }, h('b', {}, 'No labels yet'),
        h('span', {}, 'Add one, add a run of lengths at once, or paste the list you already have. Or download the template, fill it in a spreadsheet and import it.'),
        tools),
      S.note && health('warn', 'Import', S.note));
  }
  const shown = visible(), copies = shown.reduce((t, l) => t + (+l.copies || 1), 0);
  const pickSel = (name, opts, value, fn) => h('select', { class: 'pick', 'aria-label': name, onchange: (e) => fn(e.target.value) }, opts.map(([v, t]) => { const o = h('option', { value: v }, t); if (v === value) o.selected = true; return o; }));
  const fbar = h('div', { class: 'fbar listonly' },
    h('label', { class: 'search' }, h('span', { html: SEARCH_IC, style: 'display:inline-flex' }),
      h('input', { value: S.q, placeholder: 'Search labels', 'aria-label': 'Search labels', id: 'q', autocomplete: 'off', spellcheck: 'false', oninput: (e) => { S.q = e.target.value; S.focus = 'q'; render(); } })),
    pickSel('Kind', [['', 'Kind: all'], ...c.KINDS.map((k) => [k.key, k.name])], S.f.kind, (v) => { S.f.kind = v; render(); }),
    pickSel('Label height', [['', 'Height: all'], ...doc().sizes.map((s) => [s.key, `${s.height} mm tall`])], S.f.size, (v) => { S.f.size = v; render(); }),
    pickSel('Status', [['', 'Status: all'], ['new', 'New'], ['printed', 'Printed'], ['held', 'Held']], S.f.status, (v) => { S.f.status = v; render(); }),
    pickSel('Group', [['where', 'Group: by where'], ['none', 'Group: none']], S.set.group, (v) => { S.set.group = v; saveSettings(S.set); render(); }),
    pickSel('Sort', [['size', 'Sort: by thread'], ['where', 'Sort: by where'], ['added', 'Sort: by added'], ['status', 'Sort: by status']], S.set.sort, (v) => { S.set.sort = v; saveSettings(S.set); render(); }));
  const chips = [];
  const chip = (t, clear) => h('span', { class: 'chip' }, t, h('button', { type: 'button', 'aria-label': `Remove ${t}`, onclick: () => { clear(); render(); } }, '×'));
  if (S.q) chips.push(chip(`Search: ${S.q}`, () => { S.q = ''; }));
  if (S.f.kind) chips.push(chip(`Kind: ${c.nameOf(c.KINDS, S.f.kind)}`, () => { S.f.kind = ''; }));
  if (S.f.size) chips.push(chip(`Height: ${sizeName(S.f.size)}`, () => { S.f.size = ''; }));
  if (S.f.status) chips.push(chip(`Status: ${S.f.status[0].toUpperCase() + S.f.status.slice(1)}`, () => { S.f.status = ''; }));
  const sel = [...S.sel].filter(byId);
  const allShown = shown.length > 0 && shown.every((l) => S.sel.has(l.id));
  const selAll = h('button', { type: 'button', class: 'key small', onclick: () => { if (allShown) for (const l of shown) S.sel.delete(l.id); else for (const l of shown) S.sel.add(l.id); render(); } }, allShown ? 'Select none' : `Select all ${shown.length}`);
  const bulk = (key, k, text) => change(() => { c.setOnLabels(doc().labels, new Set(sel), key, k); }, `${nOf(sel.length, 'label')} set to ${text}`, 'label');
  // Label height for every selected label at once; the button shows a height when they all share it
  const heights = new Set(sel.map((id) => byId(id).size));
  const setHeight = !S.ro && sel.length > 1 && h('span', { class: 'pair', title: 'Label height for the selected labels' }, h('span', { class: 'small' }, 'Height'),
    seg(doc().sizes.map((s) => [s.key, `${s.height}`]), heights.size === 1 ? [...heights][0] : null,
      (k) => bulk('size', k, `${sizeName(k)} tall`), 'Label height for the selected labels'));
  const count = h('div', { class: 'fbar listonly' }, chips, selAll, h('span', { class: 'count' }, h('b', {}, String(shown.length)), ` of ${nOf(all.length, 'label')} · ${nOf(copies, 'copy', 'copies')}`));
  const shared = (key) => { const v = new Set(sel.map((id) => byId(id)[key] || null)); return v.size === 1 ? { on: [...v][0] } : { mixed: true }; };
  const setColour = !S.ro && sel.length > 1 && h('span', { class: 'pair' }, h('span', { class: 'small' }, 'Colour'),
    swatches(COLOUR_OPTS(), shared('colour').on, (k) => bulk('colour', k, k ? `${(COLOUR_OPTS().find((o) => o[0] === k) || [])[1]} colour` : 'Auto colour'), 'Colour for the selected labels', { compact: true, mixed: shared('colour').mixed }));
  const setBar = !S.ro && sel.length > 1 && h('span', { class: 'pair' }, h('span', { class: 'small' }, 'Bar'),
    swatches(BAR_OPTS(), shared('bar').on, (k) => bulk('bar', k, k === 'none' ? 'no thread bar' : k ? `a ${(BAR_OPTS().find((o) => o[0] === k) || [])[1]} bar` : 'Auto thread bar'), 'Thread bar for the selected labels', { compact: true, mixed: shared('bar').mixed }));
  const selbar = sel.length > 0 && h('div', { class: 'selbar listonly' }, h('b', {}, `${sel.length} selected`), setHeight, setColour, setBar,
    h('button', { type: 'button', class: 'key go', onclick: () => { S.printIds = new Set(sel); render(); $('print')?.scrollIntoView({ behavior: 'smooth' }); } }, 'Print selected'),
    // BN-R04: mark a set printed (or new) in one step; only the button that changes something shows
    !S.ro && sel.some((id) => byId(id).status !== 'printed') && h('button', { type: 'button', class: 'key', onclick: () => change(() => { c.setOnLabels(doc().labels, new Set(sel), 'status', 'printed'); }, `Marked ${nOf(sel.length, 'label')} printed`, 'label') }, 'Mark printed'),
    !S.ro && sel.some((id) => byId(id).status === 'printed') && h('button', { type: 'button', class: 'key', onclick: () => change(() => { c.setOnLabels(doc().labels, new Set(sel), 'status', 'new'); }, `Marked ${nOf(sel.length, 'label')} new`, 'label') }, 'Mark new'),
    !roAny() && h('button', { type: 'button', class: 'key', onclick: () => changeDialog(sel) }, 'Change'),
    !roAny() && h('button', { type: 'button', class: 'key', onclick: () => change(() => { const t = taken(); for (const id of sel) { const l = c.duplicate(byId(id), t); t.add(l.id); doc().labels.push(l); } }, `Duplicated ${nOf(sel.length, 'label')}`) }, 'Duplicate'),
    !roAny() && h('button', { type: 'button', class: 'key', onclick: () => change(() => { doc().labels = doc().labels.filter((l) => { if (!S.sel.has(l.id)) return true; if (tracked(l)) { l.nolabel = true; touch(l); return true; } return false; }); if (S.sel.has(S.open)) S.open = null; S.sel.clear(); }, `Deleted ${nOf(sel.length, 'label')}`) }, 'Delete'),
    h('span', { class: 'sp', style: 'flex:1' }),
    h('button', { type: 'button', class: 'key', onclick: () => { S.sel.clear(); render(); } }, 'Select none'));
  const open = S.open && byId(S.open);
  return area(1, 'labels', 'Labels', 'What each bin holds', nOf(all.length, 'label'), 'ok', tools, S.note && !open && health('warn', 'Note', S.note), fbar, count, selbar,
    h('div', { class: 'split' }, h('div', { class: 'listcol' }, shown.length ? listView(shown) : h('div', { class: 'empty' }, h('b', {}, 'No labels match'), h('span', {}, 'Clear the search or a filter to see the rest.'))),
      open ? detailView(open) : h('div', { class: 'panel detailcol' }, h('p', { class: 'small', style: 'margin:0' }, 'Open a label to see it at full size and change it. ⌘D duplicates it; ⌘⇧D adds the next length.'))));
}
function changeDialog(ids) {
  const opt = (list) => [h('option', { value: '' }, 'Keep as is'), ...list.map((x) => h('option', { value: x.key }, x.name))];
  openDialog(`Change ${nOf(ids.length, 'label')}`, [
    h('p', { class: 'small', style: 'margin:0' }, 'Only the fields you set change. One Undo takes it all back.'),
    h('div', { class: 'fg' },
      field('Label height', h('select', { class: 'in', name: 'size' }, opt(doc().sizes.map((s) => ({ key: s.key, name: `${s.height} mm` }))))),
      field('Material', h('select', { class: 'in', name: 'material' }, opt(c.MATERIALS))),
      field('Finish', h('select', { class: 'in', name: 'finish' }, opt(c.FINISHES))),
      field('Status', h('select', { class: 'in', name: 'status' }, opt([{ key: 'new', name: 'New' }, { key: 'printed', name: 'Printed' }]))),
      field('Copies', h('input', { class: 'in m', name: 'copies', type: 'number', min: '1', placeholder: 'Keep' })),
      field('Where', h('input', { class: 'in', name: 'where', placeholder: 'Keep as is', list: 'wheres' }), 'w2'))],
  (f) => {
    const set = {}; for (const k of ['size', 'material', 'finish', 'status']) if (f[k].value) set[k] = f[k].value;
    if (f.copies.value) set.copies = Math.max(1, parseInt(f.copies.value, 10) || 1);
    if (f.where.value.trim()) set.where = f.where.value.trim();
    if (!Object.keys(set).length) return 'Set at least one field, or Cancel.';
    change(() => { for (const id of ids) { const l = byId(id); Object.assign(l, set); touch(l); } }, `Changed ${nOf(ids.length, 'label')}`);
  }, 'Change');
}

// Add lengths (BN-R13, BN-S04)
function lengthsView() {
  const L = S.lengths, F = L.fields;
  const unit = F.thread?.system === 'unified' ? 'in' : 'mm';
  const set = (fn) => { fn(F); render(); };
  const typed = c.splitLengths(L.typed);
  const all = [...new Set([...c.SERIES[unit].filter((x) => L.picked.has(x)), ...typed])];
  const ready = F.thread?.system && all.length;
  return [h('button', { type: 'button', class: 'backl', style: 'background:none;border:0;padding:0;cursor:pointer;align-self:flex-start', onclick: () => { S.view = ''; render(); } }, '← Labels'),
    h('div', { class: 'fg' },
      field('Kind', select('kind', c.KINDS.filter((k) => c.NEEDS_LENGTH.has(k.key)), F.kind, (k) => set((x) => { x.kind = k || 'screw'; if (x.kind === 'bolt') x.head = 'hex'; if (x.kind !== 'screw') x.threadForm = null; }), null)),
      field('Thread', h('input', { class: 'in m', name: 'thread', value: F.thread ? c.threadText(F.thread) : '', placeholder: 'M3 or #8-32', onchange: (e) => set((x) => { const r = c.parseThread(e.target.value); x.thread = r.thread || null; S.note = r.error || ''; }) })),
      F.kind === 'screw' && field('Head', select('head', c.HEADS, F.head, (k) => set((x) => { x.head = k; }))),
      ['screw', 'set'].includes(F.kind) && field('Drive', h('span', { class: 'pair' }, select('drive', c.DRIVES, F.drive, (k) => set((x) => { x.drive = k; })), h('input', { class: 'in m', value: F.driveSize || '', placeholder: 'size', style: 'width:64px', onchange: (e) => set((x) => { x.driveSize = e.target.value.trim(); }) }))),
      F.kind === 'screw' && field('Thread form', select('threadForm', FORM_OPTS, F.threadForm, (k) => set((x) => { x.threadForm = k; }), 'Machine')),
      c.TYPES[F.kind] && field(F.kind === 'set' ? 'Point' : 'Type', select('type', c.TYPES[F.kind], F.type, (k) => set((x) => { x.type = k; }))),
      field('Material', select('material', c.MATERIALS, F.material, (k) => set((x) => { x.material = k; }))),
      field('Finish', select('finish', c.FINISHES, F.finish, (k) => set((x) => { x.finish = k; }))),
      field('Where', h('input', { class: 'in', value: F.where || '', onchange: (e) => set((x) => { x.where = e.target.value.trim(); }) })),
      field('Label height, mm', seg(doc().sizes.map((s) => [s.key, String(s.height)]), F.size, (k) => set((x) => { x.size = k; }), 'Label height'))),
    S.note && health('bad', 'Thread', S.note),
    field(`Lengths, ${unit === 'in' ? 'inch' : 'metric'} series`, h('div', { class: 'lenpick' }, c.SERIES[unit].map((x) => h('button', { type: 'button', 'aria-pressed': String(L.picked.has(x)), onclick: () => { if (L.picked.has(x)) L.picked.delete(x); else L.picked.add(x); render(); } }, x)))),
    field('Or type a list', h('input', { class: 'in m', value: L.typed, placeholder: unit === 'in' ? '1/4, 3/8, 1/2' : '6, 8, 10, 12', onchange: (e) => { L.typed = e.target.value; render(); } })),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'key go', disabled: !ready, onclick: () => {
      let made;
      change(() => { made = c.addLengths({ ...F, copies: 1, status: 'new' }, all, taken()); doc().labels.push(...made); }, `Added ${nOf(all.length, 'label')}`);
      S.sel = new Set(made.map((l) => l.id)); S.view = ''; S.note = ''; render();
    } }, ready ? `Add ${nOf(all.length, 'label')}` : 'Add labels'),
    h('span', { class: 'small' }, F.thread?.system ? 'They\'re added sorted and selected, so one Undo takes them back.' : 'Type a thread first.'))];
}

// Paste a list (BN-R15, BN-S05)
function pasteView() {
  const lines = S.paste.split(/\r?\n/).map((t) => t.trim()).filter(Boolean);
  const read = lines.map((t) => ({ t, ...c.parseLine(t) }));
  const ready = read.filter((r) => !r.held);
  const said = (f) => [kindName(f), c.threadText(f.thread) + (f.length ? ` × ${f.length.unit === 'in' ? f.length.value + '″' : f.length.value}` : ''),
    f.drive && `${c.DRIVES.find((d) => d.key === f.drive).short}${f.driveSize ? (f.drive === 'torx' ? '' : ' ') + f.driveSize : ''}`,
    f.threadForm && 'Plastic', f.type && c.nameOf(c.TYPES[f.kind] || [], f.type), f.material && c.MATERIALS.find((m) => m.key === f.material).short, f.finish && c.nameOf(c.FINISHES, f.finish), f.note && `Note: ${f.note}`].filter(Boolean).join(' · ');
  const ta = h('textarea', { class: 'in m', name: 'paste', placeholder: 'M3x20 socket hex A2\n#8-32 x 1/2 pan PH\nM3 nut lock', oninput: (e) => { S.paste = e.target.value; S.focus = 'paste'; render(); } });
  ta.value = S.paste;
  return [h('button', { type: 'button', class: 'backl', style: 'background:none;border:0;padding:0;cursor:pointer;align-self:flex-start', onclick: () => { S.view = ''; render(); } }, '← Labels'),
    h('div', { class: 'split' }, field('One label per line', ta),
      read.length ? h('table', { class: 'ptab' }, h('tr', {}, h('th', {}, 'Line'), h('th', {}, 'Read as'), h('th', {}, '')),
        read.map((r) => h('tr', {}, h('td', { class: 'm' }, r.t), h('td', {}, said(r.fields)), h('td', { class: r.held ? 'why' : '' }, r.held ? `Held: ${r.why.replace(/\.$/, '')}` : 'Ready'))))
        : h('p', { class: 'small', style: 'margin:0' }, 'Paste the list you already have, one bin per line. x, X, * and × all mean by. Words Bin Ctrl doesn\'t know go to the note.')),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'key go', disabled: !ready.length, onclick: () => {
      const base = carried(); let made = [];
      change(() => { const t = taken(); made = ready.map((r) => { const l = c.makeLabel({ size: base.size || '9', where: base.where || '', ...r.fields }, t); t.add(l.id); return l; }); doc().labels.push(...made); }, `Added ${nOf(made.length || ready.length, 'label')}`);
      S.paste = read.filter((r) => r.held).map((r) => r.t).join('\n'); S.sel = new Set(made.map((l) => l.id));
      if (!S.paste) S.view = '';
      render();
    } }, `Add ${ready.length} that ${ready.length === 1 ? 'is' : 'are'} ready`),
    read.length > ready.length && h('span', { class: 'small' }, `The held ${read.length - ready.length === 1 ? 'line stays' : 'lines stay'} here until fixed.`))];
}

// ---------- Print (BN-R50 to BN-R79) ----------
const ROUTE_NAMES = [['liene', 'Liene PixCut S1'], ['pdf', 'PDF for any printer'], ['d11', 'NIIMBOT D11']];
function printable() {
  const ids = S.printIds;
  return c.sortLabels(labelled(), 'size').filter((l) => (ids ? ids.has(l.id) : !S.set.onlyNew || l.status !== 'printed'));
}
function printSet(route) {
  const ls = printable(), ok = [], held = [];
  for (const l of ls) (look(l, route).held ? held : ok).push(l);
  return { ok, held };
}
// Copies repeat a label in place (BN-R54); items carry the label and its size
function items(labels) {
  const out = [];
  for (const l of labels) { const sz = doc().sizes.find((s) => s.key === l.size) || doc().sizes[1]; for (let i = 0; i < Math.min(99, +l.copies || 1); i++) out.push({ l, h: sz.height, w: sz.width }); }
  return out;
}
const tested = () => (doc().tests || []).some((t) => t.pass);
async function exportRun(kind, fn) {
  S.busy = kind; S.exportErr = ''; leds(); render();
  try { await fn(); } catch (e) { S.exportErr = e.message || String(e); }
  S.busy = ''; leds(); render();
}
function markOffer(labels, what) {
  S.offerMark = labels.some((l) => l.status !== 'printed') ? { ids: labels.map((l) => l.id), what } : null;
}
async function saveLiene(labels) {
  const it = items(labels), sheets = packSheets(it), prep = (x) => look(x.l, 'B').p;
  const blobs = [];
  for (let i = 0; i < sheets.length; i++) blobs.push(await canvasToPng(await svgToCanvas(sheetSvg(sheets[i], prep), SHEET.px.w, SHEET.px.h)));
  if (blobs.length === 1) download(sheetName(0, 1), blobs[0]);
  else {
    await loadScript('vendor/jszip.min.js');
    const z = new window.JSZip();
    blobs.forEach((b, i) => z.file(sheetName(i, blobs.length), b));
    z.file('PRINT.txt', PRINT_TXT(blobs.length, c.today()));
    download('BinCtrl_Sheets_B.zip', await z.generateAsync({ type: 'blob' }));
  }
  markOffer(labels, `${nOf(sheets.length, 'sheet')} saved`);
}
async function savePdf(labels, page) {
  await loadScript('vendor/pdf-lib.min.js');
  const bytes = await buildPdf(window.PDFLib, items(labels), (x) => look(x.l, 'PDF').p, page);
  download(pdfName(page), new Blob([bytes], { type: 'application/pdf' }));
  markOffer(labels, 'PDF saved');
}
async function d11Canvases(labels) { const out = []; for (const x of items(labels)) out.push(await d11.d11Canvas(look(x.l, 'D11').p)); return out; }
async function saveD11(labels) {
  const cs = await d11Canvases(labels);
  await loadScript('vendor/jszip.min.js');
  const z = new window.JSZip();
  for (let i = 0; i < cs.length; i++) z.file(d11.d11Name(i, cs.length), await canvasToPng(cs[i]));
  download('BinCtrl_D11.zip', await z.generateAsync({ type: 'blob' }));
  markOffer(labels, `${nOf(cs.length, 'D11 image')} saved`);
}
function printArea() {
  if (S.view === 'test') return area(2, 'print', 'Print', 'Test sheet', tested() ? 'Passed' : 'Not measured', tested() ? 'ok' : 'busy', ...testView());
  const route = S.set.route, R = ROUTE_OF[route];
  const { ok, held } = printSet(R);
  const nItems = items(ok).length;
  const body = [field('Print on', seg(ROUTE_NAMES, route, (v) => { S.set.route = v; saveSettings(S.set); cache.clear(); render(); }, 'Printer'))];
  if (S.printIds) body.push(health('', `Printing ${nOf(S.printIds.size, 'selected label')}`, 'Only the labels you selected.', h('button', { type: 'button', class: 'key', onclick: () => { S.printIds = null; render(); } }, 'Print by status instead')));
  else body.push(h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: S.set.onlyNew, onchange: (e) => { S.set.onlyNew = e.target.checked; saveSettings(S.set); render(); } }), 'Only New labels'));
  if (S.offerMark) body.push(health('ok', S.offerMark.what, `Mark ${nOf(S.offerMark.ids.length, 'label')} Printed, so the next print skips them?`,
    h('button', { type: 'button', class: 'key go', style: 'height:34px;font-size:var(--t-cap)', onclick: () => { const ids = S.offerMark.ids; S.offerMark = null; change(() => { for (const id of ids) { const l = byId(id); if (l) { l.status = 'printed'; touch(l); } } S.printIds = null; }, `Marked ${nOf(ids.length, 'label')} printed`); } }, 'Mark printed'),
    h('button', { type: 'button', class: 'key', onclick: () => { S.offerMark = null; render(); } }, 'Not now')));
  if (S.exportErr) body.push(health('bad', 'Not saved', S.exportErr));
  if (held.length) body.push(h('div', { class: 'stack' }, health('warn', `${nOf(held.length, 'label')} held`, 'They stay out of this print until fixed. Open one to see why.'),
    h('div', { class: 'held-list' }, h('table', { class: 'ptab' }, held.slice(0, 50).map((l) => h('tr', {}, h('td', { class: 'm' }, h('a', { href: '#labels', onclick: (e) => { e.preventDefault(); openLabel(l.id); $('labels').scrollIntoView(); } }, lineText(l)[0] || c.labelName(l) || 'Label')), h('td', { class: 'why' }, look(l, R).checks.find((x) => x.hold)?.text || '')))))));
  if (!ok.length) {
    body.push(h('p', { class: 'small', style: 'margin:0' }, doc().labels.length ? (S.set.onlyNew ? 'Every label is printed. Untick Only New labels, or select labels and choose Print selected.' : 'Nothing to print yet.') : 'Add labels first.'));
    if (route === 'liene') body.push(h('div', { class: 'row' }, h('button', { type: 'button', class: 'key', onclick: () => { S.view = 'test'; render(); } }, 'Test sheet')));
    return area(2, 'print', 'Print', 'Liene, a PDF or the D11', held.length ? `${held.length} held` : 'Nothing to print', held.length ? 'warn' : 'idle', ...body);
  }
  const busy = !!S.busy;
  const drafts = ok.some((l) => look(l, R).p.drawn.some(isDraft));
  if (drafts) body.push(h('p', { class: 'small', style: 'margin:0' }, draftTag(), ' These labels carry draft marks from Icon Ctrl, not yet approved. They may change before release.'));
  if (route === 'liene') {
    const sheets = packSheets(items(ok)), first = sheets[0];
    const prev = sheetSvg(first, (x) => look(x.l, 'B').p, { px: false }).replace(/width="90mm" height="170mm"/, `width="${90 * 2.2}" height="${170 * 2.2}"`);
    const hs = [...new Set(first.cols.map((col) => col.h))];
    body.push(h('div', { class: 'split even' },
      h('div', { class: 'stack' }, h('div', { class: 'sheet', html: prev }),
        h('p', { class: 'small', style: 'margin:0' }, `Sheet 1 of ${sheets.length} · ${hs.map((x) => `${x} mm`).join(', ')}. A column holds one height, so a new height starts a new column. Transparent between stickers.`)),
      h('div', { class: 'stack' },
        h('dl', { class: 'card' }, rd('Labels', h('span', { class: 'mono' }, `${ok.length}${nItems !== ok.length ? `, ${nItems} with copies` : ''}`)), rd('Sheets', h('span', { class: 'mono' }, String(sheets.length))),
          rd('Print with', 'Separate, border −1'), rd('Colour', S.set.colourRule === 'white' ? 'White' : `Wera${S.set.sizeBar ? ', with thread bar' : ''}`)),
        !tested() && health('warn', 'Print one test sheet before a full run.', 'Border −1 is checked at 6 mm by the test sheet, not yet by a print.'),
        h('button', { type: 'button', class: 'key go', disabled: busy, onclick: () => exportRun('liene', () => saveLiene(ok)) }, busy ? 'Saving…' : `Save ${nOf(sheets.length, 'sheet')}`),
        h('p', { class: 'small', style: 'margin:0' }, sheets.length === 1 ? `Saves ${sheetName(0, 1)} at 300 dpi, 1063 × 2008. In Liene Photo: W 90, H 170, Separate, border −1.` : `Saves a ZIP of ${sheets.length} PNGs at 300 dpi with PRINT.txt. In Liene Photo: W 90, H 170, Separate, border −1.`),
        tested() ? health('ok', 'Test sheet passed', testSummary(), h('button', { type: 'button', class: 'key', onclick: () => { S.view = 'test'; render(); } }, 'Test sheet'))
          : h('div', { class: 'row' }, h('button', { type: 'button', class: 'key', onclick: () => { S.view = 'test'; render(); } }, 'Test sheet')))));
  } else if (route === 'pdf') {
    const page = S.set.page;
    const L = pdfLayout(items(ok), page);
    body.push(h('div', { class: 'row' }, seg([['letter', 'Letter'], ['a4', 'A4']], page, (v) => { S.set.page = v; saveSettings(S.set); render(); }, 'Paper'),
      h('span', { class: 'small' }, `${page === 'letter' ? '105 at 12 mm, 140 at 9 mm or 210 at 6 mm' : '110 at 12 mm, 150 at 9 mm or 225 at 6 mm'} per page. Rows of one height run across in bands, with crop marks in the margin.`)),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'key go', disabled: busy, onclick: () => exportRun('pdf', () => savePdf(ok, page)) }, busy ? 'Saving…' : 'Save PDF'),
      h('span', { class: 'small' }, `${pdfName(page)} · ${nOf(L.pages.length, 'page')} · print at 100 %, the 50 mm bar checks it.`)));
  } else body.push(...d11View(ok));
  return area(2, 'print', 'Print', 'Liene, a PDF or the D11', S.d11.printing ? `Printing ${S.d11.done} of ${S.d11.total}` : `${ok.length} ready`, S.d11.printing ? 'busy' : 'ok', ...body);
}
function testSummary() {
  const t = (doc().tests || []).filter((x) => x.pass), sizes = doc().sizes;
  const done = sizes.filter((s) => t.some((x) => x.size === s.key));
  const not = sizes.filter((s) => !done.includes(s));
  return `${done.map((s) => s.height).join(' and ')} mm measured ${t.map((x) => x.date).sort().pop() || ''}.${not.length ? ` ${not.map((s) => s.height).join(' and ')} mm isn't measured yet.` : ''}`;
}
function d11View(ok) {
  const D = S.d11, bt = d11.bluetooth();
  const prev = h('div', { class: 'row d11', id: 'd11prev' });
  requestAnimationFrame(async () => { try { const cv = d11.stickerPreview(await d11.d11Canvas(look(ok[0], 'D11').p)); $('d11prev')?.replaceChildren(cv); } catch { /* preview only */ } });
  return [h('div', { class: 'split even' },
    h('div', { class: 'stack' }, prev, h('p', { class: 'small', style: 'margin:0' }, 'Dot for dot on the 15 × 30 sticker: the label fills the 12 mm print band, centred.')),
    h('div', { class: 'stack' },
      D.client ? h('dl', { class: 'card' }, rd('Printer', `${D.info?.name || 'D11'} · connected`), rd('Battery', h('span', { class: 'mono' }, D.info?.battery != null ? `${D.info.battery} %` : '—')), rd('Roll', h('span', { class: 'mono' }, D.info?.roll ? `15 × 30${D.info.roll.left != null ? `, ${D.info.roll.left} left` : ''}` : '—')))
        : h('p', { class: 'small', style: 'margin:0' }, bt ? 'Bin Ctrl sends the labels to your D11 over Bluetooth, in Chrome or Edge on a computer. Turn the printer on, then connect.' : 'This browser has no Web Bluetooth, so it can\'t talk to the D11. Save D11 images and print them from the NIIMBOT app, or use Chrome or Edge on a computer.'),
      D.client && field('Density', seg(Array.from({ length: (D.info?.densityMax ?? 3) - (D.info?.densityMin ?? 1) + 1 }, (_, i) => String((D.info?.densityMin ?? 1) + i)).map((x) => [x, x]), String(Math.min(S.set.density, D.info?.densityMax ?? 3)), (v) => { S.set.density = +v; saveSettings(S.set); render(); }, 'Density')),
      D.printing ? h('div', { class: 'row' }, h('span', { class: 'bar1' }, h('i', { style: `width:${Math.round(100 * D.done / Math.max(1, D.total))}%` })), h('span', { class: 'mono small' }, `${D.done} of ${D.total}`),
        h('button', { type: 'button', class: 'key stop', onclick: () => { D.stop = true; } }, 'Stop'))
        : D.client ? h('div', { class: 'row' }, h('button', { type: 'button', class: 'key go', onclick: () => printD11(ok) }, `Print ${items(ok).length} on D11`),
          h('button', { type: 'button', class: 'key', onclick: async () => { await d11.disconnect(D.client); D.client = null; D.info = null; render(); } }, 'Disconnect'))
          : bt && h('div', { class: 'stack' },
            h('button', { type: 'button', class: 'key go', onclick: () => d11Connect(false) }, 'Connect printer'),
            h('button', { type: 'button', class: 'key small', title: 'For a printer renamed in the NIIMBOT app: list every nearby Bluetooth device and pick it by its new name', onclick: () => d11Connect(true) }, 'Renamed printer? Show every device'),
            d11.serial() && h('button', { type: 'button', class: 'key small', title: 'For a D11 paired in your computer\'s Bluetooth settings (code 0000): pick its serial port, such as cu.D11-…', onclick: () => d11Connect(false, true) }, 'Paired in Bluetooth settings? Connect as serial port')),
      D.client && !D.printing && health('warn', 'Not yet tried on a real D11', 'Bluetooth printing is new in this version. Select one label and print it first, then check its size and place on the sticker.'),
      D.error && (D.error === d11.NO_ANSWER ? health('bad', 'This printer didn\'t answer as expected', 'Use Save D11 images and the NIIMBOT app. Nothing else changed.' + (D.detail ? ` Details: ${D.detail}` : '')) : health('warn', 'Can\'t print to the D11 from here yet', D.error)),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'key', disabled: !!S.busy, onclick: () => exportRun('d11', () => saveD11(ok)) }, S.busy === 'd11' ? 'Saving…' : 'Save D11 images'),
        h('span', { class: 'small' }, 'A ZIP of 1-bit PNGs for the NIIMBOT app, in list order.')),
      h('p', { class: 'small', style: 'margin:0' }, 'Every label prints at 12 mm on the D11, whatever its label height here. Black only, so no colour and no thread bar.')))];
}
async function printD11(ok) {
  const D = S.d11;
  D.printing = true; D.stop = false; D.done = 0; D.error = '';
  const cs = await d11Canvases(ok); D.total = cs.length; leds(); render();
  const r = await d11.printAll(D.client, cs, { density: S.set.density, onDone: (n) => { D.done = n; render(); }, stopped: () => D.stop });
  D.printing = false;
  if (r.error) D.error = r.error;
  if (r.done) markOffer(ok, `${nOf(r.done, 'label')} sent`);
  leds(); render();
}

// Test sheet and results (BN-R61 to BN-R64, BN-S09, BN-S10)
function testView() {
  const sizes = [...doc().sizes].sort((a, b) => a.height - b.height);
  const T = (key) => (doc().tests || []).find((t) => t.size === key) || { id: `test-${key}`, size: key, route: 'B', w: '', h: '', corners: '', drift: { l: '', r: '', t: '', b: '' }, peeled: '', reads: '', date: '' };
  const num = (name, v) => h('input', { class: 'in m', name, value: v ?? '', inputmode: 'decimal', placeholder: 'mm', style: 'width:72px', disabled: S.ro });
  const yn = (name, v, opts) => h('select', { class: 'in', name, disabled: S.ro }, [['', '—'], ...opts].map(([k, t]) => { const o = h('option', { value: k }, t); if (k === v) o.selected = true; return o; }));
  const rows = sizes.map((s) => { const t = T(s.key); return h('tr', { 'data-size': s.key },
    h('td', { class: 'm' }, `${s.width} × ${s.height}`), h('td', {}, h('span', { class: 'pair' }, num('w', t.w), num('h', t.h))),
    h('td', {}, h('span', { class: 'pair' }, num('l', t.drift?.l), num('r', t.drift?.r))), h('td', {}, h('span', { class: 'pair' }, num('t', t.drift?.t), num('b', t.drift?.b))),
    h('td', {}, yn('corners', t.corners, [['square', 'Square'], ['rounded', 'Rounded']])), h('td', {}, yn('peeled', t.peeled, [['yes', 'Yes'], ['no', 'No']])), h('td', {}, yn('reads', t.reads, [['yes', 'Yes'], ['no', 'No']])),
    h('td', {}, t.pass ? h('span', { class: 'st ok' }, t.date) : t.date ? h('span', { class: 'st att' }, 'Not yet') : h('span', { class: 'st' }, 'Not yet'))); });
  const table = h('table', { class: 'ptab' }, h('tr', {}, ['Label', 'Measured W × H', 'Frame to cut, left · right', 'Top · bottom', 'Corners', 'Peeled clean', 'Reads at arm\'s length', 'Passed'].map((x) => h('th', {}, x))), rows);
  return [h('button', { type: 'button', class: 'backl', style: 'background:none;border:0;padding:0;cursor:pointer;align-self:flex-start', onclick: () => { S.view = ''; render(); } }, '← Print'),
    h('p', { class: 'small', style: 'margin:0' }, 'One sheet with every size, smaller type at 6 mm, and a measuring frame on one column of each. Print it on the Liene with Separate and border −1, then measure with calipers.'),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'key go', disabled: !!S.busy, onclick: () => exportRun('test', async () => { download(TEST_NAME, await canvasToPng(await svgToCanvas(testSheet(S.fonts, SAMPLES, doc().sizes), SHEET.px.w, SHEET.px.h))); }) }, S.busy === 'test' ? 'Saving…' : 'Save test sheet'),
      h('button', { type: 'button', class: 'key', onclick: () => openDialog('Print steps', [h('pre', { class: 'small', style: 'white-space:pre-wrap;margin:0;font-family:"JetBrains Mono",monospace' }, TEST_STEPS(doc().sizes, c.today())),
        h('button', { type: 'button', class: 'key', onclick: () => download('BinCtrl_Test_B.txt', TEST_STEPS(doc().sizes, c.today()), 'text/plain') }, 'Save as text')], null) }, 'Print steps')),
    S.exportErr && health('bad', 'Not saved', S.exportErr),
    h('div', { class: 'panel' }, h('h3', {}, 'Results'),
      h('p', { class: 'small', style: 'margin:0' }, 'A size passes when it measures within 0.3 of its size, the drift between opposite frame gaps is under 0.75, and every sticker peels clean. Measured sizes lose their Not measured note.'),
      h('div', { style: 'overflow-x:auto' }, table),
      !S.ro && h('div', { class: 'row' }, h('button', { type: 'button', class: 'key go', onclick: () => {
        change(() => {
          const tests = [];
          for (const tr of table.querySelectorAll('tr[data-size]')) {
            const g = (n) => tr.querySelector(`[name=${n}]`).value.trim();
            const s = doc().sizes.find((x) => x.key === tr.dataset.size);
            const t = { id: `test-${s.key}`, size: s.key, route: 'B', w: g('w'), h: g('h'), corners: g('corners'), drift: { l: g('l'), r: g('r'), t: g('t'), b: g('b') }, peeled: g('peeled'), reads: g('reads') };
            if (![t.w, t.h, t.drift.l, t.drift.r, t.drift.t, t.drift.b, t.peeled, t.reads, t.corners].some(Boolean)) continue;
            t.date = c.today(); t.pass = c.testPasses(t, s);
            s.measured = t.pass ? t.date : false;
            tests.push(t);
          }
          doc().tests = tests;
        }, 'Saved test results', 'label');
        cache.clear(); render();
      } }, 'Save results')))];
}

// ---------- GitHub area (Tool Ctrl's wording, for labels) ----------
function githubArea(n = 3) {
  const st = !S.gh ? ['Not connected', 'idle'] : { ok: ['Synced', 'ok'], busy: ['Syncing', 'busy'], conflict: [`${S.conflict?.conflicts.length || 1} to choose`, 'warn'], offline: ['Offline', 'warn'], error: [S.syncErr?.kind === 'auth' ? 'Token refused' : "Can't sync", 'bad'], off: ['Connected', 'ok'] }[S.syncState] || ['Connected', 'ok'];
  const body = [];
  if (!S.gh || (S.syncErr?.kind === 'auth' && S.syncErr.side !== 'parts')) {
    const auth = !!S.gh;
    body.push(h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); connect(auth ? S.gh.repo : e.target.repo.value, e.target.token.value); } },
      !auth && h('p', { class: 'small', style: 'margin:0' }, 'Keep your labels and parts in a private repo of your own, to sync them between devices and keep a history of every change. Make the repo private on GitHub, then a fine-grained token for that repo. Once connected, the parts can have a second repo of their own.'),
      !auth && h('p', { class: 'small', style: 'margin:0' }, 'New to GitHub? Follow ', h('a', { href: 'https://woodwerd.github.io/github.html', target: '_blank', rel: 'noopener noreferrer' }, 'Set up GitHub'), ', step by step.'),
      auth ? health('bad', 'GitHub refused the token', `${S.syncErr.text.replace(/^GitHub refused the token\. /, '')} ${(() => { const n = waiting(S.sync?.base, doc()); return n ? `${nOf(n, 'change')} ${n === 1 ? 'is' : 'are'} waiting on this device; nothing is lost.` : ''; })()}`)
        : h('div', { class: 'fg' }, field('Repo · owner/name', h('input', { class: 'in m', name: 'repo', autocomplete: 'off', spellcheck: 'false', placeholder: 'you/bin-ctrl-data', value: loadConn()?.repo || '' }), 'w2')),
      field('Token · Contents read and write, this repo only', h('input', { class: `in m${auth ? ' bad' : ''}`, name: 'token', type: 'password', autocomplete: 'off', spellcheck: 'false' })),
      S.ghNote && S.ghSide !== 'parts' && health('bad', 'Not connected', S.ghNote),
      h('div', { class: 'row' }, h('button', { type: 'submit', class: auth ? 'key go' : 'key go', disabled: !!S.connecting }, S.connecting && S.connecting !== 'parts' ? 'Connecting…' : auth ? 'Save token and sync' : 'Connect'),
        h('a', { class: 'key', href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener noreferrer' }, 'Make a token on GitHub ↗'),
        h('a', { class: 'key', href: 'guide.html#github' }, 'How to set it up'),
        auth && h('button', { type: 'button', class: 'key stop', onclick: disconnect }, 'Disconnect')),
      health('', 'The token stays here', 'It is kept on this device only. It never goes in a link, an export, a backup or the repo.')));
  }
  if (S.choice) {
    const r = doc(), rr = S.choice.remote;
    body.push(h('div', { class: 'panel' }, h('h3', {}, `${S.gh.repo} already holds labels`),
      h('p', { class: 'small', style: 'margin:0' }, `GitHub has ${nOf(rr.labels.length, 'label')}. This device has ${nOf(r.labels.length, 'label')}. Which one should both keep?`),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'key go', onclick: () => { const ch = S.choice; S.choice = null; applySync({ status: 'synced', record: ch.remote, base: ch.remote, sha: ch.sha }, null); } }, 'Use GitHub\'s labels'),
        h('button', { type: 'button', class: 'key', onclick: async () => {
          if (!confirm('Replace the labels on GitHub with this device\'s? GitHub keeps the old ones in its history.')) return;
          const ch = S.choice; S.choice = null;
          const w = await store().writeRecord(doc(), ch.sha, 'Bin Ctrl: replaced from this device');
          if (w.error) { S.syncErr = w.error; S.syncState = 'error'; render(); return; }
          applySync({ status: 'synced', record: doc(), base: doc(), sha: w.sha, message: 'Bin Ctrl: replaced from this device' }, null);
        } }, 'Use this device\'s'),
        h('button', { type: 'button', class: 'key', onclick: disconnect }, 'Cancel'))));
  }
  if (S.conflict) {
    const cf = S.conflict;
    body.push(h('div', { class: 'stack' },
      health('warn', `${nOf(cf.conflicts.length, 'change')} made on two devices`, 'The same field changed here and on another device since the last sync. Choose which to keep; everything else is already merged.'),
      cf.conflicts.map((x, i) => h('div', { class: 'panel' },
        h('div', { class: 'sub' }, h('h3', { class: 'mono' }, `Both changed ${x.label}`), h('span', { class: 'small' }, x.field)),
        h('div', { class: 'row', style: 'align-items:stretch;gap:21px' },
          h('div', { class: 'stack', style: 'flex:1 1 200px;gap:8px' }, h('span', { class: 'micro' }, 'This device'), h('span', { class: 'mono', style: 'font-size:var(--t-cap);overflow-wrap:anywhere' }, show(x.local)),
            h('button', { type: 'button', class: 'key', onclick: () => resolve(i, 'local') }, 'Keep this device\'s')),
          h('div', { class: 'stack', style: 'flex:1 1 200px;gap:8px' }, h('span', { class: 'micro' }, 'GitHub'), h('span', { class: 'mono', style: 'font-size:var(--t-cap);overflow-wrap:anywhere' }, show(x.remote)),
            h('button', { type: 'button', class: 'key', onclick: () => resolve(i, 'remote') }, 'Keep GitHub\'s')))))));
  }
  if (S.gh && !S.choice) {
    const n = waiting(S.sync?.base, doc()), P = S.gh.parts, L = S.gh.repo;
    const errL = S.syncErr && S.syncErr.side !== 'parts' && S.syncErr.kind !== 'auth', errP = S.syncErr && S.syncErr.side === 'parts';
    const dev = (ro) => (ro ? 'Look only · the token reads' : phone() ? 'Phone' : 'Computer or iPad');
    const syncBtn = () => h('button', { type: 'button', class: 'key', disabled: S.syncState === 'busy', onclick: syncNow }, 'Sync now');
    // Labels: the first repo. Until a parts repo is connected it holds the parts too (BN-R143).
    body.push(h('div', { class: 'panel' }, h('div', { class: 'sub' }, h('h3', {}, 'Labels'), h('span', { class: 'small' }, P ? 'labels.json' : 'Labels and parts, in one repo')),
      S.sync?.private === false && health('warn', 'This repo is public', 'Anyone can see your labels and where you keep them. Make it private on GitHub.'),
      errL && health(S.syncErr.kind === 'offline' ? 'warn' : 'bad', S.syncErr.kind === 'offline' ? 'Offline' : 'Not synced', S.syncErr.text),
      h('dl', { class: 'read' }, rd('Repo', h('span', { class: 'mono' }, L)), rd('Visibility', S.sync?.private === false ? 'Public' : S.sync?.private ? 'Private' : 'Checking'),
        rd('Last sync', h('span', { class: 'mono' }, S.sync?.lastSync ? new Date(S.sync.lastSync).toLocaleString() : 'Not yet')), rd('Last commit', h('span', { class: 'mono' }, S.sync?.lastMsg || '—')),
        rd('Waiting', h('span', { class: 'mono' }, roAll() ? 'Look only' : String(n))), rd('This device', dev(S.ro))),
      h('div', { class: 'row' }, syncBtn(), h('span', { class: 'sp' }),
        h('button', { type: 'button', class: 'key stop', onclick: () => { if (confirm(`Disconnect from GitHub on this device? ${P ? 'Both tokens are' : 'The token is'} deleted from this device. The labels${P ? ' and parts' : ''} stay here and on GitHub.`)) disconnect(); } }, 'Disconnect'))));
    // Parts: a repo of their own, so other tools can use them (BN-R140, BN-R144)
    if (P && !(errP && S.syncErr.kind === 'auth')) {
      body.push(h('div', { class: 'panel' }, h('div', { class: 'sub' }, h('h3', {}, 'Parts'), h('span', { class: 'small' }, 'hardware-record.json, uses.csv, proposals')),
        S.sync?.privateParts === false && health('warn', 'This repo is public', 'Anyone can see your parts, their stock and where you keep them. Make it private on GitHub.'),
        errP && health(S.syncErr.kind === 'offline' ? 'warn' : 'bad', S.syncErr.kind === 'offline' ? 'Offline' : 'Not synced', S.syncErr.text),
        h('dl', { class: 'read' }, rd('Repo', h('span', { class: 'mono' }, P.repo)), rd('Visibility', S.sync?.privateParts === false ? 'Public' : S.sync?.privateParts ? 'Private' : 'Checking'),
          rd('Holds', S.sync?.pIn === 'labels' ? `Nothing yet · the parts are still in ${L}` : 'The parts, their history and proposals'),
          rd('Token', P.token === S.gh.token ? 'The same as Labels' : 'Its own'), rd('This device', dev(S.roP))),
        h('div', { class: 'row' }, syncBtn(), h('span', { class: 'sp' }),
          h('button', { type: 'button', class: 'key stop', onclick: () => { if (confirm(`Disconnect ${P.repo} on this device? Its token is deleted here. Bin Ctrl then keeps the parts in ${L} again, as one repo. ${P.repo} keeps what it has.`)) disconnect('parts'); } }, 'Disconnect'))));
    } else if (!roAll()) {
      const auth = !!P;
      body.push(h('form', { class: 'panel', onsubmit: (e) => { e.preventDefault(); connect(auth ? P.repo : e.target.prepo.value, e.target.ptoken.value, 'parts'); } },
        h('div', { class: 'sub' }, h('h3', {}, 'Parts'), h('span', { class: 'small' }, auth ? 'Token refused' : 'Optional · a repo of their own')),
        auth ? health('bad', 'GitHub refused the parts token', S.syncErr.text)
          : h('p', { class: 'small', style: 'margin:0' }, `Keep the parts, their stock and history in a second private repo, apart from the labels, so other tools can use them. Until then they stay in ${L}. Bin Ctrl asks before it moves anything.`),
        !auth && h('div', { class: 'fg' }, field('Parts repo · owner/name', h('input', { class: 'in m', name: 'prepo', autocomplete: 'off', spellcheck: 'false', placeholder: 'you/Hardware-RECORD' }), 'w2')),
        field(auth ? 'Token · Contents read and write' : 'Token · leave empty if the labels token covers both repos', h('input', { class: `in m${auth ? ' bad' : ''}`, name: 'ptoken', type: 'password', autocomplete: 'off', spellcheck: 'false' })),
        S.ghNote && S.ghSide === 'parts' && health('bad', 'Not connected', S.ghNote),
        h('div', { class: 'row' }, h('button', { type: 'submit', class: 'key', disabled: !!S.connecting }, S.connecting === 'parts' ? 'Connecting…' : auth ? 'Save token and sync' : 'Connect parts repo'),
          auth && h('button', { type: 'button', class: 'key stop', onclick: () => disconnect('parts') }, 'Disconnect'))));
    }
    // Moving the parts across (BN-R146)
    const M = S.move, here = doc().labels.filter((l) => !l.orphan).length;
    if (P && (M || S.sync?.needsMove || S.sync?.stray)) {
      const keepBtns = M?.both && [
        h('button', { type: 'button', class: 'key go', onclick: () => moveNow('labels') }, `Keep ${L}'s`),
        h('button', { type: 'button', class: 'key', onclick: () => { if (confirm(`Keep the ${nOf(M.both.there, 'part')} in ${P.repo}? The parts in ${L} leave it, and stay in its history. Labels whose part isn't in ${P.repo} are held until you choose a part.`)) moveNow('parts'); } }, `Keep ${P.repo}'s`),
        h('button', { type: 'button', class: 'key', onclick: () => { S.move = null; render(); } }, 'Not now')];
      body.push(h('div', { class: 'panel' }, h('h3', {}, 'Move the parts'),
        M?.busy ? h('p', { class: 'small', style: 'margin:0' }, `Moving to ${P.repo}, then checking every part arrived…`)
        : M?.done ? health('ok', 'Moved', M.done)
        : M?.both ? [h('p', { class: 'small', style: 'margin:0' }, `${P.repo} already has ${nOf(M.both.there, 'part')}. ${L} has ${nOf(M.both.here, 'part')}. Which should both keep?`), h('div', { class: 'row' }, keepBtns)]
        : [M?.err && health('bad', 'Not moved', M.err),
          h('p', { class: 'small', style: 'margin:0' }, S.sync?.stray && !S.sync?.needsMove ? `${L} still holds a copy of the parts. ${P.repo} has them now.` : `Move ${nOf(here, 'part')} and their history to ${P.repo}? The labels stay in ${L}.`),
          h('p', { class: 'small', style: 'margin:0' }, `Bin Ctrl writes ${P.repo} first and reads it back to check every part, history row and proposal is there. Only then does it remove them from ${L}, in one commit, so the old copy stays in that repo's history.`),
          roAny() ? health('warn', 'Look only', 'Moving needs a token that can write both repos.')
            : h('div', { class: 'row' }, h('button', { type: 'button', class: 'key go', onclick: () => moveNow() }, S.sync?.stray && !S.sync?.needsMove ? 'Finish the move' : 'Move parts'),
              M?.err && h('button', { type: 'button', class: 'key', onclick: () => { S.move = null; render(); } }, 'Dismiss'))]));
    }
    body.push(h('p', { class: 'small', style: 'margin:0' }, `History lives in the ${P ? 'repos\'' : 'repo\'s'} commits on GitHub, one per sync${P ? ' in each repo that changed' : ''}.`));
  }
  return area(n, 'github', 'GitHub', 'Your own repo, optional', st[0], st[1], ...body);
}
const show = (v) => (v == null || v === '' ? '(empty)' : typeof v === 'object' ? (v.system ? c.threadText(v) : v.value ? `${v.value} ${v.unit}` : JSON.stringify(v)) : String(v));

// ---------- Settings (BN-S07) ----------
const DRIVE_SW = [['Hex', WERA_PROFILE.hex], ['6-lobe', WERA_PROFILE.torx], ['Cross PH', WERA_PROFILE['cross-ph']], ['Cross PZ', WERA_PROFILE['cross-pz']], ['Slot', WERA_PROFILE.slot], ['Nuts, washers and others', null]];
const KEY_SW = BAR_LADDER.filter((k) => WERA_HEX_KEY[k]).map((k) => [INCH_FOR_RUNG[k] ? `M${k} · ${inchName(INCH_FOR_RUNG[k])}` : `M${k}`, WERA_HEX_KEY[k].hex]);
function settingsArea(n = 4) {
  const hex = (x) => (typeof x === 'string' ? x : x?.hex || null);
  const marks = doc().sizes.find((s) => s.height >= 9)?.mark || 'auto';
  const shows = (s) => (s.height < 8 ? 'Thread only' : s.height < 11 ? 'Thread and detail' : 'Thread, detail and material');
  return area(n, 'settings', 'Settings', 'Label heights, colour and your data', 'Saved here', 'idle',
    h('div', { class: 'split even' },
      h('div', { class: 'stack' }, h('div', { class: 'panel' }, h('h3', {}, 'Colour'),
        field('Ground colour', seg([['wera', 'Wera'], ['white', 'White']], S.set.colourRule, (v) => { S.set.colourRule = v; saveSettings(S.set); cache.clear(); render(); }, 'Ground colour')),
        h('p', { class: 'small', style: 'margin:0' }, 'Screws take the colour of their drive, as Wera colours its bits. Everything else stays white.'),
        h('div', { class: 'sw' }, DRIVE_SW.map(([n, col]) => h('span', {}, h('i', hex(col) ? { style: `background:${hex(col)}` } : { class: 'none' }), n))),
        h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: S.set.sizeBar, onchange: (e) => { S.set.sizeBar = e.target.checked; saveSettings(S.set); cache.clear(); render(); } }), 'Thread bar at the start of each label'),
        h('div', { class: 'sw' }, KEY_SW.map(([n, col]) => h('span', {}, h('i', { style: `background:${col};border-radius:2px;width:8px` }), n))),
        h('p', { class: 'small', style: 'margin:0' }, 'The bar follows the thread number, in Wera\'s hex-key colours. Inch threads take the colour of the nearest metric size, so #10 is orange with M5. Colour prints on the Liene and the PDF; the D11 stays black. Colour is kept on this device.'))),
      h('div', { class: 'stack' },
        h('div', { class: 'panel' }, h('h3', {}, 'Label heights'),
          h('table', { class: 'ptab' }, h('tr', {}, h('th', {}, 'Label, mm'), h('th', {}, 'Shows'), h('th', {}, 'Measured')),
            doc().sizes.map((s) => h('tr', {}, h('td', { class: 'm' }, `${s.width} × ${s.height}`), h('td', {}, shows(s)), h('td', {}, s.measured ? h('span', { class: 'st ok' }, String(s.measured)) : h('span', { class: 'st' }, 'Not yet'))))),
          field('Marks at 9 and 12 mm', seg([['auto', 'Head and drive'], ['off', 'None']], marks === 'icon' ? 'auto' : marks, (v) => change(() => { for (const s of doc().sizes) if (s.height >= 9) s.mark = v; cache.clear(); }, v === 'off' ? 'Marks off' : 'Head and drive marks', 'label'), 'Marks')),
          h('p', { class: 'small', style: 'margin:0' }, [...(Object.keys(S.marks || {}).some(isDraft) ? [draftTag(), ' Draft marks from Icon Ctrl, not yet approved. They may change before release. '] : []), 'Head and drive puts the drive (seen from above) over the side profile of the head at the left of 9 and 12 mm labels; None prints text only. A label with no mark for its part prints text only and says so.'])),
        h('div', { class: 'panel' }, h('h3', {}, 'Your data'),
          h('div', { class: 'row' },
            !roAny() && h('button', { type: 'button', class: 'key', onclick: () => pickFile('.json,.csv,text/csv,application/json', importFile) }, 'Import'),
            h('button', { type: 'button', class: 'key', onclick: () => download(`hardware-record-${c.today()}.json`, c.writeData(doc()), 'application/json') }, 'Export JSON'),
            h('button', { type: 'button', class: 'key', onclick: () => download(`bin-ctrl-${c.today()}.csv`, c.toCsv(c.sortLabels(doc().labels, 'size')), 'text/csv') }, 'Export CSV'),
            S.uses.length > 0 && h('button', { type: 'button', class: 'key', onclick: () => download(`uses-${c.today()}.csv`, inv.usesToCsv(S.uses), 'text/csv') }, 'Export uses log'),
            h('span', { class: 'sp' }),
            !roAny() && h('button', { type: 'button', class: 'key stop', onclick: () => { if (!doc().labels.length || confirm(`Delete all ${nOf(doc().labels.length, 'label')} on this device? Undo brings them back until the next change.`)) change(() => { S.doc = c.emptyDoc(); S.open = null; S.sel.clear(); cache.clear(); }, 'Started fresh'); } }, 'Start fresh')),
          S.note && health('warn', 'Import', S.note),
          h('p', { class: 'small', style: 'margin:0' }, 'Changes save in this browser as you make them. The export holds no token.')))));
}

// ---------- Inventory (hardware record, BN-R110 to BN-R138, boards BN-S20 to S28) ----------
const STOCK3 = [['plenty', 'Plenty'], ['few', 'Few'], ['order', 'Order']];
function viewsBar() {
  const go = (v) => { S.set.view = v; saveSettings(S.set); history.replaceState(null, '', v === 'inv' ? '#inventory' : location.pathname + location.search); window.scrollTo(0, 0); render(); };
  return h('div', { class: 'views', role: 'group', 'aria-label': 'View' },
    h('button', { type: 'button', 'aria-pressed': String(!invView()), onclick: () => go('labels') }, h('b', {}, 'Labels'), h('span', {}, 'What to print for each bin')),
    h('button', { type: 'button', 'aria-pressed': String(invView()), onclick: () => go('inv') }, h('b', {}, 'Inventory'), h('span', {}, 'What you have, and what to order')));
}
function saveUsesNow() { saveUses(S.uses); later(); }
// One tap sets a level by hand; every change writes one row (BN-R114)
function setLevel(l, k) {
  if (S.roP) return;
  const row = inv.setStock(l, k);
  if (!row) return;
  S.uses.push(row); saveUsesNow();
  commit(); render();
}
const stockSeg = (l, big = false) => h('span', { class: `stk${big ? ' big' : ''}`, role: 'group', 'aria-label': `Stock for ${inv.partName(l)}` },
  (big ? [...STOCK3.slice(0, 2), ['order', 'Need to order'], [null, 'Not tracked']] : STOCK3).map(([k, t]) => h('button', { type: 'button', class: `s-${k || 'none'}`, 'aria-pressed': String((l.stock || null) === k), disabled: S.roP,
    onclick: (e) => { e.stopPropagation(); setLevel(l, k); } }, t)));
const nolabelBox = (l) => h('span', { class: 'nolab' }, h('b', {}, inv.partName(l)), h('span', {}, inv.partWhat(l)), h('i', {}, 'No label'));
function openPart(id) { S.inv.open = id; document.body.classList.toggle('open', !!id); render(); if (phone() && id) $('inventory')?.scrollIntoView(); }

function invShown() {
  const q = S.inv.q.trim(), F = S.inv.f;
  return c.sortLabels(doc().labels, 'where').filter((l) => !l.orphan && (!q || c.matches(l, q)) && (!F.stock || (F.stock === 'none' ? !l.stock : l.stock === F.stock))
    && (!F.bin || (F.bin === 'in' ? !!l.where : !l.where)) && (!F.kind || l.kind === F.kind) && (!F.source || (l.source || '') === (F.source === '-' ? '' : F.source)));
}
function partRow(l) {
  return h('div', { class: `irow${S.inv.open === l.id ? ' sel' : ''}`, role: 'listitem', tabindex: '0', onclick: () => openPart(l.id), onkeydown: (e) => { if (e.key === 'Enter') openPart(l.id); } },
    h('span', { class: 'thumb' }, l.nolabel ? nolabelBox(l) : svgEl(thumb(l), '')),
    h('span', { class: 'src' }, h('span', {}, l.source || '—'), h('span', { class: 'mono' }, l.partNo || '')),
    stockSeg(l));
}
function invList(parts) {
  const out = [];
  if (S.set.invGroup === 'where') {
    const groups = new Map();
    for (const l of parts) { const g = l.where || 'No bin'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(l); }
    const names = [...groups.keys()].sort((a, b) => (a === 'No bin') - (b === 'No bin') || a.localeCompare(b));
    for (const g of names) { const shut = !!S.fold['inv:' + g]; out.push(ghead(g, groups.get(g).length, shut, () => { S.fold['inv:' + g] = !shut; render(); })); if (!shut) out.push(...groups.get(g).map(partRow)); }
  } else out.push(...parts.map(partRow));
  return h('div', { class: 'list ilist', role: 'list' }, out);
}
function partDetail(l) {
  const ro = S.roP, dis = ro ? { disabled: true } : {};
  const sources = [...new Set(doc().labels.map((x) => x.source).filter(Boolean))];
  const hist = inv.history(S.uses, l.id);
  const editP = (fn) => change(() => { fn(l); touch(l); }, undefined, 'part');
  return h('div', { class: 'panel detailcol' },
    h('button', { type: 'button', class: 'backl phone-only', style: 'background:none;border:0;padding:0;cursor:pointer;text-align:left', onclick: () => openPart(null) }, '← Inventory'),
    h('div', { class: 'sub' }, h('h3', {}, inv.partName(l)), h('span', { class: 'small' }, `${l.where || 'No bin'} · ${inv.partWhat(l)}`)),
    !l.nolabel && h('div', { class: 'proof' }, svgEl(thumb(l), 'big')),
    field('Stock', stockSeg(l, true)),
    l.stock === 'few' && health('', 'Note', 'Few left.'),
    l.stock === 'order' && health('warn', 'Note', l.nolabel ? 'Need to order.' : 'Need to order. The label still prints.'),
    h('div', { class: 'fg' },
      field('Source', h('input', { class: 'in', name: 'source', value: l.source, list: 'sources', placeholder: 'McMaster-Carr', autocomplete: 'off', ...dis, onchange: (e) => editP((x) => { x.source = e.target.value.trim(); }) })),
      field('Part no.', h('input', { class: 'in m', name: 'partNo', value: l.partNo, autocomplete: 'off', spellcheck: 'false', ...dis, onchange: (e) => editP((x) => { x.partNo = e.target.value.trim(); }) })),
      field('Where', h('input', { class: 'in', name: 'where', value: l.where, list: 'wheres', placeholder: 'No bin', autocomplete: 'off', ...dis, onchange: (e) => editP((x) => { x.where = e.target.value.trim(); }) }))),
    h('datalist', { id: 'sources' }, sources.map((w) => h('option', { value: w }))),
    h('datalist', { id: 'wheres' }, [...new Set(doc().labels.map((x) => x.where).filter(Boolean))].map((w) => h('option', { value: w }))),
    h('div', { class: 'row' },
      l.nolabel ? !ro && h('button', { type: 'button', class: 'key', onclick: () => { change(() => { l.nolabel = false; touch(l); }, `Gave ${inv.partName(l)} a label`); S.set.view = 'labels'; saveSettings(S.set); history.replaceState(null, '', location.pathname); openLabel(l.id); } }, 'Give it a label')
        : h('button', { type: 'button', class: 'key', onclick: () => { S.set.view = 'labels'; saveSettings(S.set); history.replaceState(null, '', location.pathname); openLabel(l.id); } }, 'Open its label'),
      h('span', { class: 'small' }, l.nolabel ? 'A part with no bin label prints nothing. Kind, thread, length and the rest are set on its label.' : 'Kind, thread, length and the rest are edited on the label, in Labels.'),
      h('span', { class: 'sp' }),
      !ro && h('button', { type: 'button', class: 'key stop', onclick: () => { const name = inv.partName(l); if (!l.nolabel && !confirm(`Delete ${name} and its label? Undo brings them back until the next change.`)) return; change(() => { doc().labels.splice(doc().labels.indexOf(l), 1); }, `Deleted ${name}${l.nolabel ? '' : ' and its label'}`); openPart(null); } }, 'Delete part')),
    h('div', { class: 'panel inner' }, h('h3', {}, 'History'),
      hist.length ? h('ol', { class: 'hist hrows' }, hist.map((u) => h('li', { class: u.undone ? 'undone' : '' },
        h('span', {}, String(u.date).slice(0, 10)), h('span', { class: 'lv' }, inv.useLevel(u)), h('span', { class: 'why' }, inv.useWords(u, S.uses), u.undone ? ' · undone' : ''),
        u.canUndo && !ro ? h('button', { type: 'button', class: 'key sm', onclick: () => { const row = inv.undoUse(doc(), S.uses, u.id); if (!row) return; S.uses.push(row); saveUsesNow(); commit(); render(); } }, 'Undo') : h('span', {}))))
        : h('p', { class: 'small', style: 'margin:0' }, 'No changes yet. Setting a level writes one row here.'),
      h('p', { class: 'small', style: 'margin:0' }, 'Undo adds a reversing row. Nothing in the history is ever deleted.')));
}
// Add part, Paste a list: lines in the paste grammar, made as parts with no bin label
function addPartsDialog(many) {
  const sources = [...new Set(doc().labels.map((x) => x.source).filter(Boolean))];
  openDialog(many ? 'Paste a list of parts' : 'Add part', [
    h('p', { class: 'small', style: 'margin:0' }, many ? 'One part per line, written as for labels: M3x14 socket hex A2. Each becomes a part with no bin label.' : 'Write it as for a label: M3x14 socket hex A2. It joins with no bin label; give it one later if it gets a bin.'),
    many ? h('textarea', { class: 'in m', name: 'lines', placeholder: 'M3x14 socket hex A2\n#6-19 x 1/2 pan torx txp zinc' }) : h('input', { class: 'in m', name: 'lines', placeholder: 'M3x14 socket hex A2', autocomplete: 'off', spellcheck: 'false' }),
    h('div', { class: 'fg' },
      field('Stock', h('select', { class: 'in', name: 'stock' }, [['', 'Not tracked'], ['plenty', 'Plenty'], ['few', 'Few'], ['order', 'Need to order']].map(([v, t]) => h('option', { value: v }, t)))),
      field('Source', h('input', { class: 'in', name: 'source', list: 'dsources', autocomplete: 'off' })),
      !many && field('Part no.', h('input', { class: 'in m', name: 'partNo', autocomplete: 'off' }))),
    h('datalist', { id: 'dsources' }, sources.map((w) => h('option', { value: w })))],
  (f) => {
    const lines = f.lines.value.split(/\r?\n/).map((t) => t.trim()).filter(Boolean);
    if (!lines.length) return 'Write a part first.';
    const read = lines.map((t) => ({ t, ...c.parseLine(t) })), ok = read.filter((r) => !r.held);
    if (!ok.length) return `Not read: ${read[0].t} (${read[0].why.replace(/\.$/, '')}).`;
    const stock = f.stock.value || null, source = f.source.value.trim(), partNo = f.partNo?.value.trim() || '';
    let made = [];
    change(() => { const t = taken(); made = ok.map((r) => { const l = c.makeLabel({ ...r.fields, nolabel: true, source, partNo }, t); t.add(l.id); return l; }); doc().labels.push(...made);
      if (stock) for (const l of made) S.uses.push(inv.setStock(l, stock)); }, `Added ${nOf(made.length || ok.length, 'part')}`, 'part');
    if (stock) saveUsesNow();
    S.inv.err = read.length > ok.length ? `${nOf(read.length - ok.length, 'line')} not read: ${read.filter((r) => r.held).map((r) => r.t).join('; ')}` : '';
    if (made.length === 1) openPart(made[0].id); else render();
  }, 'Add');
}
function invStart() {
  const n = labelled().length;
  return area(1, 'inventory', 'Inventory', 'What you have', 'Not started', 'idle',
    h('div', { class: 'empty' }, h('b', {}, 'Keep track of what you have'),
      h('span', {}, 'Inventory is optional. Mark each part Plenty, Few or Need to order, and Bin Ctrl keeps a To order list for you. There are no counts. Your labels stay as they are, and nothing changes on the Labels page until you set a level.'),
      h('div', { class: 'row' },
        !S.roP && n > 0 && h('button', { type: 'button', class: 'key go', onclick: () => { S.set.invStarted = true; saveSettings(S.set); render(); } }, `Make parts from my ${nOf(n, 'label')}`),
        !S.roP && h('button', { type: 'button', class: n ? 'key' : 'key go', onclick: () => { S.set.invStarted = true; saveSettings(S.set); render(); } }, n ? 'Start' : 'Start empty'),
        h('a', { class: 'key', href: 'bin-ctrl-template.csv', download: 'bin-ctrl-template.csv' }, 'Download the CSV template'),
        !roAny() && h('button', { type: 'button', class: 'key', onclick: () => pickFile('.json,.csv,text/csv,application/json', importFile) }, 'Import')),
      h('span', { class: 'small' }, n ? 'Each label is already a part, with its label inside it and its id kept. Stock starts empty, which means not tracked.' : 'The template\'s stock, source and part_no columns fill Inventory as it imports.')),
    !S.gh && health('', 'Keep it in your own private repo', 'Connect GitHub to keep the record, its history and the hardware skill\'s proposals in a private repo of yours. Without it, everything stays in this browser.', h('a', { class: 'key sm', href: '#github' }, 'Set up GitHub')));
}
function invArea() {
  const all = doc().labels;
  if (!inv.started(all, S.uses) && !S.set.invStarted && !waitingProps().length) return invStart();
  const shown = invShown(), n = inv.counts(all), F = S.inv.f;
  const pickSel = (name, opts, value, fn) => h('select', { class: 'pick', 'aria-label': name, onchange: (e) => fn(e.target.value) }, opts.map(([v, t]) => { const o = h('option', { value: v }, t); if (v === value) o.selected = true; return o; }));
  const sources = [...new Set(all.map((l) => l.source).filter(Boolean))].sort();
  const w = waitingProps();
  const open = S.inv.open && byId(S.inv.open);
  return area(1, 'inventory', 'Inventory', 'What you have', n.order ? `${n.order} to order` : `${nOf(n.parts, 'part')}`, n.order ? 'warn' : 'ok',
    h('div', { class: 'tools listonly' },
      !S.roP && h('button', { type: 'button', class: 'key go', onclick: () => addPartsDialog(false) }, 'Add part'),
      !S.roP && h('button', { type: 'button', class: 'key', onclick: () => addPartsDialog(true) }, 'Paste a list'),
      h('span', { class: 'sp' }),
      !roAny() && h('button', { type: 'button', class: 'key', onclick: () => pickFile('.json,.csv,text/csv,application/json', importFile) }, 'Import')),
    w.length > 0 && health('', `${w.length === 1 ? '1 change' : `${w.length} changes`} from the skill ${w.length === 1 ? 'is' : 'are'} waiting to review.`, w.map((p) => `${inv.sourceName(p.source)}${p.source?.kind === 'Order' ? ' arrived' : ''}`).join('. ') + '.',
      h('a', { class: 'key go sm', href: '#review' }, 'Review')),
    S.inv.err && health('warn', 'Note', S.inv.err),
    S.note && health('warn', 'Import', S.note),
    h('div', { class: 'fbar listonly' },
      h('label', { class: 'search' }, h('span', { html: SEARCH_IC, style: 'display:inline-flex' }),
        h('input', { value: S.inv.q, placeholder: 'Search parts', 'aria-label': 'Search parts', id: 'iq', autocomplete: 'off', spellcheck: 'false', oninput: (e) => { S.inv.q = e.target.value; S.focus = 'iq'; render(); } })),
      pickSel('Stock', [['', 'Stock: all'], ['plenty', 'Plenty'], ['few', 'Few'], ['order', 'Need to order'], ['none', 'Not tracked']], F.stock, (v) => { F.stock = v; render(); }),
      pickSel('Bin', [['', 'Bin: all'], ['in', 'In a bin'], ['none', 'No bin']], F.bin, (v) => { F.bin = v; render(); }),
      pickSel('Kind', [['', 'Kind: all'], ...c.KINDS.map((k) => [k.key, k.name])], F.kind, (v) => { F.kind = v; render(); }),
      pickSel('Source', [['', 'Source: all'], ...sources.map((s) => [s, s]), ['-', 'No source']], F.source, (v) => { F.source = v; render(); }),
      pickSel('Group', [['where', 'Group: by where'], ['none', 'Group: none']], S.set.invGroup, (v) => { S.set.invGroup = v; saveSettings(S.set); render(); })),
    h('div', { class: 'fbar listonly' }, h('span', { class: 'count' }, h('b', {}, String(shown.length)),
      `${shown.length !== n.parts ? ` of ${n.parts}` : ''} ${n.parts === 1 ? 'part' : 'parts'} · ${n.plenty} Plenty · ${n.few} Few · ${n.order} Need to order · ${n.none} not tracked`)),
    h('div', { class: 'split inv' }, h('div', { class: 'listcol' }, shown.length ? invList(shown) : h('div', { class: 'empty' }, h('b', {}, all.length ? 'No parts match' : 'No parts yet'), h('span', {}, all.length ? 'Clear the search or a filter to see the rest.' : 'Add a part, paste a list, or import the CSV template.'))),
      open ? partDetail(open) : h('div', { class: 'panel detailcol' }, h('p', { class: 'small', style: 'margin:0' }, 'Open a part to see its history, set where it came from, and Undo a change.'))));
}

// To order (BN-R116, BN-S22)
function toOrderArea() {
  const groups = inv.toOrder(doc().labels), n = groups.reduce((t, g) => t + g.parts.length, 0);
  if (!n) return area(2, 'toorder', 'To order', 'Every part at Need to order', 'Nothing', 'idle', h('p', { class: 'small', style: 'margin:0' }, 'Nothing to order. Mark a part Need to order and it shows here, with its part number, ready to copy.'));
  const copy = async (g) => { const t = inv.orderText(g.parts); try { await navigator.clipboard.writeText(t); S.inv.copied = g.source; } catch { openDialog(`To order from ${g.source}`, [h('textarea', { class: 'in m', readonly: true, value: t })], null); } render(); };
  return area(2, 'toorder', 'To order', 'Every part at Need to order', nOf(n, 'part'), 'warn',
    groups.map((g) => h('div', { class: 'panel' },
      h('div', { class: 'sub' }, h('h3', {}, g.source), h('span', { class: 'small' }, nOf(g.parts.length, 'part')), h('span', { class: 'sp', style: 'flex:1' }),
        h('button', { type: 'button', class: 'key sm', onclick: () => copy(g) }, S.inv.copied === g.source ? 'Copied' : g.parts.some((l) => l.partNo) ? 'Copy part numbers' : 'Copy list')),
      h('table', { class: 'ptab' }, h('tr', {}, ['Part', 'Part no.', 'Where', 'Since', ''].map((x) => h('th', {}, x))),
        g.parts.map((l) => h('tr', {}, h('td', {}, h('a', { href: '#inventory', onclick: (e) => { e.preventDefault(); openPart(l.id); $('inventory')?.scrollIntoView(); } }, inv.partName(l)), ' ', h('span', { class: 'soft' }, inv.partWhat(l))),
          h('td', { class: 'm' }, l.partNo || '—'), h('td', {}, l.where || 'No bin'), h('td', { class: 'm' }, inv.orderSince(S.uses, l.id) || '—'),
          h('td', {}, !S.roP && h('button', { type: 'button', class: 'key sm', onclick: () => setLevel(l, 'plenty') }, 'Plenty again'))))))),
    h('p', { class: 'small', style: 'margin:0' }, 'Copy gives one line per part, part number first, ready to paste into an order. Bin Ctrl links to no store and buys nothing. When the order comes, the hardware skill reads the packing list and proposes Plenty, or set it here.'));
}

// Review: changes from the hardware skill (BN-R120 to BN-R131, BN-S23 to S25)
async function writeProp(p, file, msg) {
  S.inv.busy = true; S.inv.err = ''; render();
  const w = await store().partsClient().writeProposal({ ...file, path: p.path, sha: p.sha }, msg);
  S.inv.busy = false;
  if (w.stale) { S.inv.err = 'This proposal changed on GitHub since it was read. Sync now, then look again.'; render(); return false; }
  if (w.error) { S.inv.err = w.error.text; render(); return false; }
  S.props = S.props.map((x) => (x.path === p.path ? { ...file, path: p.path, sha: w.sha } : x)); saveProposals(S.props);
  return true;
}
async function acceptProp(p) {
  if (!S.gh || S.roP || S.inv.busy) return;
  const d = clone(doc()), u = clone(S.uses);
  let out;
  try { out = inv.acceptProposal(d, u, p, c.today()); }
  catch (e) {
    if (e.message !== 'Already added') { S.inv.err = e.message; render(); return; }
    await writeProp(p, { ...inv.declineProposal(p), status: 'Accepted' }, `Bin Ctrl: ${inv.sourceName(p.source)} was already added`); render(); return; // applied before, only its status was missing
  }
  if (!(await writeProp(p, out.proposal, `Bin Ctrl: accepted ${inv.sourceName(p.source)}`))) return;
  change(() => { S.doc = d; cache.clear(); }, undefined, 'part');
  S.uses = u; saveUsesNow();
  S.inv.review = null;
  if (p.source?.kind !== 'Order' && out.ask.length) S.inv.ask = { name: inv.sourceName(p.source), note: `proposal ${p.id}`, rows: out.ask, added: out.added, answers: Object.fromEntries(out.ask.map((a) => [a.id, a.stock])) };
  render();
}
async function declineProp(p) {
  if (!S.gh || S.roP || S.inv.busy) return;
  if (!confirm(`Decline ${inv.sourceName(p.source)}? Nothing changes in the record. The file stays in your repo, marked Declined.`)) return;
  if (await writeProp(p, inv.declineProposal(p, c.today()), `Bin Ctrl: declined ${inv.sourceName(p.source)}`)) { S.inv.review = null; render(); }
}
const partCell = (l, isNew) => h('td', {}, inv.partName(l), ' ', h('span', { class: 'soft' }, inv.partWhat(l)), isNew && h('span', { class: 'tag' }, 'New'));
function askView(A) {
  return h('div', { class: 'panel' },
    h('div', { class: 'sub' }, h('h3', {}, A.name), h('span', { class: 'small' }, 'Accepted · logged as taken')),
    h('p', { class: 'small', style: 'margin:0' }, 'For each part, is there still plenty?'),
    h('table', { class: 'ptab' }, h('tr', {}, ['Part', 'Took', 'Still Plenty?'].map((x) => h('th', {}, x))),
      A.rows.map((r) => { const l = byId(r.id); if (!l) return null;
        return h('tr', {}, partCell(l), h('td', { class: 'm' }, r.qty ?? '—'), h('td', {}, seg([['plenty', 'Plenty'], ['few', 'Few'], ['order', 'Need to order']], A.answers[r.id], (v) => { A.answers[r.id] = v; render(); }, `Still plenty of ${inv.partName(l)}?`))); }),
      A.added.map((id) => { const l = byId(id); return l && h('tr', {}, partCell(l, true), h('td', { class: 'm' }, '—'), h('td', {}, h('span', { class: 'soft' }, 'Need to order, added with no bin'))); })),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'key go', onclick: () => {
      change(() => { const rows = inv.answerLevels(doc(), A.answers, { why: 'design', ref: A.name, note: A.note }); S.uses.push(...rows); }, undefined, 'part');
      saveUsesNow(); S.inv.ask = null; render();
    } }, 'Done'), h('span', { class: 'small' }, 'Each changed answer writes one row in the part\'s history. Leaving them all at Plenty is fine.')));
}
function proposalView(p) {
  if (p.newer || p.unreadable) return h('div', { class: 'panel' }, h('h3', {}, p.id || p.path), h('p', { class: 'small', style: 'margin:0' }, p.unreadable ? 'This file isn\'t JSON Bin Ctrl can read. Fix or remove it in your repo.' : 'Needs a newer Bin Ctrl. It\'s left alone.'));
  const plan = inv.planProposal(doc(), p), order = p.source?.kind === 'Order', can = !!S.gh && !S.roP && !S.inv.busy;
  const nowCell = (l) => h('td', {}, h('span', { class: `st ${{ plenty: 'ok', few: 'att', order: 'bad' }[l.stock] || 'none'}` }, inv.stockName(l.stock)));
  return h('div', { class: 'panel' },
    h('div', { class: 'sub' }, h('h3', {}, inv.sourceName(p.source)), h('span', { class: 'small' }, `${order ? 'Order in · read from the packing list' : 'Design · written by the hardware skill'}${p.read ? ' ' + p.read : ''}`)),
    order ? h('table', { class: 'ptab' }, h('tr', {}, ['Line', 'Matched to', 'Change'].map((x) => h('th', {}, x))),
      plan.arrived.map((a) => h('tr', {}, h('td', { class: 'm' }, a.line || '—'), partCell(a.part), h('td', {}, `${inv.stockName(a.from)} → Plenty`))),
      plan.newParts.map((a) => h('tr', {}, h('td', { class: 'm' }, a.line || '—'), partCell(a.part, true), h('td', {}, 'New part at Plenty, no bin, no label'))))
      : [plan.taken.length > 0 && h('table', { class: 'ptab' }, h('tr', {}, ['Part', 'Takes', 'Now'].map((x) => h('th', {}, x))), plan.taken.map((t) => h('tr', {}, partCell(t.part), h('td', { class: 'm' }, t.qty ?? '—'), nowCell(t.part)))),
        plan.toBuy.length > 0 && h('h3', { style: 'margin-top:8px' }, 'To buy'),
        plan.toBuy.length > 0 && h('table', { class: 'ptab' }, h('tr', {}, ['Part', 'Needs', 'On Accept'].map((x) => h('th', {}, x))), plan.toBuy.map((t) => h('tr', {}, partCell(t.part), h('td', { class: 'm' }, t.qty ?? '—'), h('td', {}, 'New part at Need to order, no bin'))))],
    plan.unknown.length > 0 && health('warn', 'Note', `${nOf(plan.unknown.length, 'change')} name${plan.unknown.length === 1 ? 's' : ''} a part this record doesn't have, and ${plan.unknown.length === 1 ? 'is' : 'are'} skipped.`),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'key go', disabled: !can, onclick: () => acceptProp(p) }, S.inv.busy ? 'Saving…' : 'Accept'),
      h('button', { type: 'button', class: 'key', onclick: () => { S.inv.later.add(p.path); S.inv.review = null; render(); } }, 'Later'),
      h('button', { type: 'button', class: 'key stop', disabled: !can, onclick: () => declineProp(p) }, 'Decline'),
      h('span', { class: 'small' }, order ? 'Only part lines are read. The order number is kept so the same order is never read twice.' : 'Accept logs what it took, then asks Still Plenty? for each part.')));
}
function reviewArea() {
  const list = (S.props || []).filter((p) => inv.isWaiting(p) || p.newer || p.unreadable);
  const w = waitingProps();
  if (S.inv.ask) return area(3, 'review', 'Review', 'Changes from the hardware skill', 'Still Plenty?', 'busy', S.inv.err && health('bad', 'Not saved', S.inv.err), askView(S.inv.ask));
  if (!list.length) return area(3, 'review', 'Review', 'Changes from the hardware skill', 'Nothing waiting', 'idle',
    h('p', { class: 'small', style: 'margin:0' }, S.gh ? 'When the hardware skill reads an order or a design\'s parts list, its proposal waits here for Accept, Later or Decline.' : 'Proposals come from the hardware skill through your own GitHub repo. Connect GitHub to see them.'));
  const order = [...list].sort((a, b) => S.inv.later.has(a.path) - S.inv.later.has(b.path));
  const cur = order.find((p) => p.path === S.inv.review) || order[0];
  return area(3, 'review', 'Review', 'Changes from the hardware skill', `${w.length} waiting`, 'busy',
    S.roP && health('warn', 'Look only', `This token can only read ${S.gh?.parts?.repo || 'the repo'}, so proposals can be seen here but not accepted.`),
    !S.gh && health('warn', 'Not connected', 'These were read from your repo before. Connect GitHub to accept or decline them.'),
    S.inv.err && health('bad', 'Not saved', S.inv.err),
    order.length > 1 && h('div', { class: 'queue' }, order.map((p) => { const pl = p.newer || p.unreadable ? null : inv.planProposal(doc(), p);
      return h('button', { type: 'button', class: `qi${p === cur ? ' on' : ''}`, onclick: () => { S.inv.review = p.path; render(); } }, h('b', {}, inv.sourceName(p.source || {}) || p.id),
        h('span', {}, pl ? (p.source?.kind === 'Order' ? `Order in · ${nOf(pl.arrived.length + pl.newParts.length, 'part')}` : `Design · took ${nOf(pl.taken.length, 'part')}${pl.toBuy.length ? `, ${pl.toBuy.length} to buy` : ''}`) + (p.read ? ` · ${p.read}` : '') : 'Needs a newer Bin Ctrl')); })),
    proposalView(cur));
}

// ---------- page ----------
function strips() {
  const out = [];
  if (roAll()) out.push(health('warn', 'Look only', 'This token can only read, so this device shows the labels without changing them.'));
  else if (S.ro) out.push(health('warn', 'Labels look only', `The labels token can only read ${S.gh.repo}, so labels show here without changing. Stock can still change.`));
  else if (S.roP) out.push(health('warn', 'Parts look only', `The parts token can only read ${S.gh.parts?.repo}, so Inventory shows stock without changing it. Labels still edit and print.`));
  if (S.gh && S.syncState === 'offline') { const n = waiting(S.sync?.base, doc()); out.push(health('', 'Offline', `Everything works. ${n ? `${nOf(n, 'change')} ${n === 1 ? 'is' : 'are'} waiting and go` : 'Changes wait and go'} to GitHub when the connection returns.`)); }
  return out;
}
// What Bin Ctrl is for, at the top of the page. Open until it is closed on this device.
function intro() {
  const d = h('details', { class: 'intro panel listonly', open: S.set.intro !== false },
    h('summary', {}, h('b', {}, 'Labels for small-parts bins'), h('span', { class: 'small' }, ' · How it works')),
    h('p', {}, 'Bin Ctrl makes labels 36 mm wide and 6, 9 or 12 mm tall for bins of screws, nuts, washers and inserts: Gridfinity bins, the small bins in a Festool Systainer organiser, or any bin whose label face is at least 36 mm wide. Measure the label face on your bins first.'),
    h('ol', {},
      h('li', {}, 'Add your labels one at a time, a run of lengths at once, or paste a list. To start from a spreadsheet, ', h('a', { href: 'bin-ctrl-template.csv', download: 'bin-ctrl-template.csv' }, 'download the template'), ', fill in a row per bin and choose Import.'),
      h('li', {}, 'Check each label beside the list. A label that can\'t print well is held, with why, until it\'s fixed.'),
      h('li', {}, 'Print one test sheet and measure it, then print on a Liene PixCut S1, as a PDF on any printer, or on a NIIMBOT D11.')),
    h('p', { class: 'small', style: 'margin:0' }, 'Everything stays in this browser. ', h('a', { href: 'guide.html' }, 'The user guide'), ' has the details.'));
  d.addEventListener('toggle', () => { if ((S.set.intro !== false) !== d.open) { S.set.intro = d.open; saveSettings(S.set); } });
  return d;
}

function render() {
  if (!S.fonts) return;
  const keep = document.activeElement?.name || document.activeElement?.id || null;
  const sel = document.activeElement && 'selectionStart' in document.activeElement ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  const scrollY = window.scrollY;
  $('views').replaceChildren(viewsBar());
  $('strips').replaceChildren(...strips());
  if (invView()) $('app').replaceChildren(invArea(), toOrderArea(), reviewArea(), githubArea(4), settingsArea(5));
  else $('app').replaceChildren(intro(), labelsArea(), printArea(), githubArea(), settingsArea());
  document.body.classList.toggle('open', invView() ? !!(S.inv.open && byId(S.inv.open)) : !!(S.open && byId(S.open)));
  document.body.classList.toggle('ro', roAll());
  // keep the place: the field being typed in, and the scroll
  const want = S.focus || keep; S.focus = null;
  if (want) {
    const el = $('app').querySelector(`.detailcol [name="${want}"], #${CSS.escape(want)}, [name="${want}"]`);
    if (el) { el.focus({ preventScroll: true }); try { if (want === 'length' && !keep) el.select(); else if (sel && want === keep) el.setSelectionRange(...sel); } catch { /* not a text field */ } }
  }
  window.scrollTo(0, scrollY);
  leds();
}
addEventListener('resize', () => { clearTimeout(render.t); render.t = setTimeout(render, 150); });

try {
  S.fonts = await loadFonts('fonts/');
  S.marks = await loadMarks((f) => fetch(f).then((r) => { if (!r.ok) throw new Error(f); return r.text(); }));
} catch {
  $('app').replaceChildren(health('bad', 'The label font didn\'t load', 'Bin Ctrl needs it to draw labels. Reload the page; if it keeps failing, check the connection once so the app can save a copy.'));
}
render();
if (S.gh) syncNow();
