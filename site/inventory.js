// The hardware record's inventory rules, spec hardware-record x0.0.6 (BN-R110 to BN-R138). Pure: no DOM, runs in Node.
// Stock levels, the uses log (uses.csv), To order, and proposals from the hardware skill.
import { STOCK, nameOf, labelName, makeLabel, readLabel, parseLine, now, today, KINDS, HEADS, DRIVES, TYPES, MATERIALS, FINISHES, parseCsv } from './core.js';

export const stockName = (k) => (k ? nameOf(STOCK, k) : 'Not tracked');
export const isStock = (k) => k == null || STOCK.some((s) => s.key === k);

// What a part is, in words, for lists and tables: "Screw · Socket cap · Hex 2.5 · Stainless A2 (304)"
export function partWhat(l) {
  const bits = [nameOf(KINDS, l.kind), l.head && nameOf(HEADS, l.head), l.drive && `${nameOf(DRIVES, l.drive)}${l.driveSize ? ' ' + l.driveSize : ''}`,
    l.type && nameOf(TYPES[l.kind] || [], l.type), l.threadForm === 'plastic' && 'Plastic', l.material && nameOf(MATERIALS, l.material), l.finish && nameOf(FINISHES, l.finish)];
  return bits.filter(Boolean).join(' · ');
}
export const partName = (l) => labelName(l) || nameOf(KINDS, l.kind);

// ---------- the uses log (BN-R118) ----------
// One row per change, only ever added. id makes a row merge once across devices; from is the level before,
// so Undo puts back exactly what was there; qty is what a design took.
export const USES_COLUMNS = ['id', 'date', 'part_id', 'event', 'from', 'stock', 'qty', 'why', 'ref', 'note'];
export const EVENTS = ['taken', 'arrived', 'stock', 'undo'];
export const WHYS = ['design', 'project', 'order', 'hand'];
const rand = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0');
export function makeUse({ part, event, from = null, stock = null, qty = null, why = 'hand', ref = '', note = '' }, at = now()) {
  return { id: 'u_' + rand() + rand().slice(0, 2), date: at, part, event, from: from || null, stock: stock || null, qty: qty == null || qty === '' ? null : +qty, why, ref: String(ref || ''), note: String(note || ''), pending: true };
}
const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function usesToCsv(uses) {
  return [USES_COLUMNS, ...uses.map((u) => [u.id, u.date, u.part, u.event, u.from || '', u.stock || '', u.qty ?? '', u.why, u.ref, u.note])].map((r) => r.map(cell).join(',')).join('\n') + '\n';
}
const lvl = (v) => (STOCK.some((s) => s.key === v) ? v : null);
export function readUsesCsv(text) {
  const rows = parseCsv(String(text || '').replace(/^\uFEFF/, ''));
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()]))).filter((o) => o.id && o.part_id && EVENTS.includes(o.event))
    .map((o) => ({ id: o.id, date: o.date, part: o.part_id, event: o.event, from: lvl(o.from), stock: lvl(o.stock), qty: o.qty === '' ? null : +o.qty, why: WHYS.includes(o.why) ? o.why : 'hand', ref: o.ref || '', note: o.note || '' }));
}
// Rows from both sides, each once, oldest first. Rows already synced lose pending.
export function mergeUses(local, remote) {
  const seen = new Map();
  for (const u of remote || []) seen.set(u.id, { ...u, pending: false });
  for (const u of local || []) if (!seen.has(u.id)) seen.set(u.id, { ...u });
  return [...seen.values()].sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.id.localeCompare(b.id));
}
export const pendingUses = (uses) => (uses || []).filter((u) => u.pending).length;

// A part's history, newest first (BN-R114). Undo is offered on the newest row that changed nothing back yet.
export function history(uses, id) {
  const rows = (uses || []).filter((u) => u.part === id);
  const undone = new Set(rows.filter((u) => u.event === 'undo').map((u) => u.ref));
  const out = rows.map((u) => ({ ...u, undone: undone.has(u.id) })).reverse();
  const top = out.find((u) => u.event !== 'undo' && !u.undone);
  for (const u of out) u.canUndo = u === top;
  return out;
}
const WHY_WORD = { design: 'design', project: 'project', order: 'order', hand: 'by hand' };
export function useWords(u, uses = []) {
  if (u.event === 'undo') { const was = uses.find((x) => x.id === u.ref); return `Undone · ${was ? useWords(was).toLowerCase() : 'a change'}`; }
  const what = { taken: 'Taken', arrived: 'Arrived', stock: 'Stock set' }[u.event];
  return `${what} · ${u.ref || WHY_WORD[u.why] || 'by hand'}`;
}
export const useLevel = (u) => (u.event === 'taken' ? (u.qty ? `−${u.qty}` : 'Taken') : u.stock ? STOCK.find((s) => s.key === u.stock).short : 'None');

// ---------- setting stock (BN-R111, BN-R114) ----------
// Returns the use row written, or null when the level is the same
export function setStock(part, level, { why = 'hand', ref = '', note = '', event = 'stock', at } = {}) {
  level = level || null;
  const from = part.stock || null;
  if (from === level && event === 'stock') return null;
  part.stock = level; part.changed = now();
  return makeUse({ part: part.id, event, from, stock: level, why, ref, note }, at);
}
// Undo adds a reversing row rather than deleting one
export function undoUse(doc, uses, rowId) {
  const u = uses.find((x) => x.id === rowId);
  if (!u || u.event === 'undo' || uses.some((x) => x.event === 'undo' && x.ref === rowId)) return null;
  const part = doc.labels.find((l) => l.id === u.part);
  const now_ = part?.stock ?? null, level = u.event === 'taken' ? now_ : u.from;
  if (part && u.event !== 'taken') { part.stock = level; part.changed = now(); }
  return makeUse({ part: u.part, event: 'undo', from: now_, stock: level, why: u.why, ref: rowId });
}

// ---------- counts and To order (BN-R116) ----------
export function counts(labels) {
  const c = { parts: labels.length, plenty: 0, few: 0, order: 0, none: 0 };
  for (const l of labels) c[l.stock || 'none']++;
  return c;
}
export const started = (labels, uses) => labels.some((l) => l.stock) || (uses || []).length > 0;
export function toOrder(labels) {
  const by = new Map();
  for (const l of labels.filter((x) => x.stock === 'order')) { const s = l.source || 'No source'; if (!by.has(s)) by.set(s, []); by.get(s).push(l); }
  return [...by.entries()].sort(([a], [b]) => (a === 'No source') - (b === 'No source') || a.localeCompare(b)).map(([source, parts]) => ({ source, parts }));
}
// When a part went to Need to order: its newest row that set it there
export function orderSince(uses, id) {
  const h = history(uses, id).find((u) => !u.undone && u.event !== 'taken' && u.stock === 'order');
  return h ? String(h.date).slice(0, 10) : '';
}
// Copy for an order: one line per part, part number first
export const orderText = (parts) => parts.map((l) => [l.partNo, partName(l), partWhat(l)].filter(Boolean).join('  ')).join('\n') + '\n';

// ---------- proposals from the hardware skill (BN-R120 to BN-R131) ----------
// Photo Ctrl's shared format (PH-R90 to PH-R93): proposals/<id>.json with format, id, source, read, status, changes.
// Change kinds: taken { part, qty }, part-new { part: fields or line, qty, stock }, arrived { part, partNo, textRead }.
export const PROPOSAL_FORMAT = 1;
export const proposalReadable = (p) => p && +p.format >= 1 && +p.format <= PROPOSAL_FORMAT && Array.isArray(p.changes);
export const isWaiting = (p) => p && (p.status || 'Waiting') === 'Waiting';
export const sourceName = (s = {}) => s.kind === 'Order' ? `${s.seller || 'Order'} order ${s.number ? '…' + String(s.number).slice(-4) : ''}`.trim()
  : [s.name || 'Design', s.version].filter(Boolean).join(' ');
const ownRef = (p) => `proposal ${p.id}`;
export const alreadyApplied = (uses, p) => (uses || []).some((u) => u.note === ownRef(p));

// A new part from a proposal: structured fields read leniently, or one line in the paste grammar
function newPart(c, taken) {
  const raw = c.part || {};
  let fields;
  if (typeof raw === 'string' || raw.line) { const r = parseLine(typeof raw === 'string' ? raw : raw.line); fields = r.fields; }
  else fields = readLabel(raw, new Set()).label;
  const { id, added, changed, ...rest } = fields;
  return makeLabel({ ...rest, source: String(raw.source ?? c.source ?? ''), partNo: String(raw.partNo ?? c.partNo ?? ''), where: '', nolabel: true, status: 'new' }, taken);
}
// What Accept would do, for the Review screen
export function planProposal(doc, p) {
  const byId = new Map(doc.labels.map((l) => [l.id, l]));
  const out = { taken: [], toBuy: [], arrived: [], newParts: [], unknown: [] };
  for (const c of p.changes || []) {
    if (c.type === 'taken') { const l = byId.get(c.part); if (l) out.taken.push({ part: l, qty: c.qty ?? null }); else out.unknown.push(c); }
    else if (c.type === 'arrived') { const l = byId.get(c.part); if (l) out.arrived.push({ part: l, line: c.partNo || c.textRead || '', from: l.stock || null }); else out.unknown.push(c); }
    else if (c.type === 'part-new') {
      const preview = newPart(c, new Set());
      const stock = STOCK.some((s) => s.key === c.stock) ? c.stock : p.source?.kind === 'Order' ? 'plenty' : 'order';
      (p.source?.kind === 'Order' ? out.newParts : out.toBuy).push({ part: preview, qty: c.qty ?? null, stock, line: c.partNo || c.textRead || '' });
    } else out.unknown.push(c);
  }
  return out;
}
// Accept (BN-R127, BN-R120): log what a design took, set arrived parts to Plenty, add new parts with no bin.
// Returns the rows written, the new parts' ids, the parts to ask Still Plenty? about, and the proposal with its status.
export function acceptProposal(doc, uses, p, date = today()) {
  if (!proposalReadable(p)) throw new Error('Needs a newer Bin Ctrl');
  if (alreadyApplied(uses, p)) throw new Error('Already added');
  const plan = planProposal(doc, p), why = p.source?.kind === 'Order' ? 'order' : 'design', ref = sourceName(p.source), note = ownRef(p);
  const rows = [], added = [], ask = [];
  const taken = new Set(doc.labels.map((l) => l.id));
  for (const t of plan.taken) { rows.push(makeUse({ part: t.part.id, event: 'taken', qty: t.qty, why, ref, note })); ask.push({ id: t.part.id, qty: t.qty, stock: t.part.stock || null }); }
  for (const a of plan.arrived) { const l = doc.labels.find((x) => x.id === a.part.id); rows.push(setStock(l, 'plenty', { why, ref, note, event: 'arrived' })); }
  for (const c of [...plan.toBuy, ...plan.newParts]) {
    const { id, added: a1, changed: c1, ...fields } = c.part; const made = makeLabel({ ...fields, stock: null }, taken); taken.add(made.id);
    doc.labels.push(made); added.push(made.id);
    rows.push(setStock(made, c.stock, { why, ref, note, event: why === 'order' ? 'arrived' : 'stock' }));
  }
  uses.push(...rows.filter(Boolean));
  return { rows: rows.filter(Boolean), added, ask, proposal: { ...structuredClone(p), status: 'Accepted', reviewed: date, added } };
}
export const declineProposal = (p, date = today()) => ({ ...structuredClone(p), status: 'Declined', reviewed: date });
// The Still Plenty? answers: one stock row per part whose level changed (BN-R127)
export function answerLevels(doc, answers, { why = 'design', ref = '', note = '' } = {}) {
  const rows = [];
  for (const [id, level] of Object.entries(answers)) { const l = doc.labels.find((x) => x.id === id); if (l) { const r = setStock(l, level, { why, ref, note }); if (r) rows.push(r); } }
  return rows;
}
