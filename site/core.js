// Bin Ctrl rules, spec x0.0.5 and the hardware record x0.0.6. Pure: no DOM, runs in Node (tests) and the browser.
import { readColourChoice, readBarChoice, colourChoiceName } from './label/colour.js';
import { MARK_NAME } from './label/marks.js';
// Vocabularies, typed forms, the list order, fast entry, the data file, CSV, and the merge for sync.

// ---------- vocabularies (SPEC section 3) ----------
// Each value: key (stored), full name (app), short form (label, in label.js), search words (never printed)
export const KINDS = [
  { key: 'screw', name: 'Screw', words: ['screw', 'screws', 'machine-screw', 'cap-screw'] },
  { key: 'bolt', name: 'Hex bolt', words: ['bolt', 'bolts', 'hex-bolt'] },
  { key: 'set', name: 'Set screw', words: ['set', 'set-screw', 'grub', 'grub-screw'] },
  { key: 'nut', name: 'Nut', words: ['nut', 'nuts'] },
  { key: 'washer', name: 'Washer', words: ['washer', 'washers'] },
  { key: 'insert', name: 'Insert', words: ['insert', 'inserts'] },
  { key: 'standoff', name: 'Standoff', words: ['standoff', 'standoffs', 'spacer'] },
  { key: 'other', name: 'Other', words: ['other'] }
];
export const KIND_ORDER = Object.fromEntries(KINDS.map((k, i) => [k.key, i]));
export const NEEDS_LENGTH = new Set(['screw', 'bolt', 'set', 'insert', 'standoff']);

export const HEADS = [
  { key: 'socket', name: 'Socket cap', short: 'Socket', words: ['socket', 'socket-cap', 'shcs', 'cap-head'] },
  { key: 'low-socket', name: 'Low socket cap', short: 'Low socket', words: ['low-socket', 'low-head', 'lhcs'] },
  { key: 'button', name: 'Button', short: 'Button', words: ['button', 'button-head', 'bhcs'] },
  { key: 'flat', name: 'Flat (countersunk)', short: 'Flat', words: ['flat', 'flat-head', 'countersunk', 'csk', 'fhcs'] },
  { key: 'pan', name: 'Pan', short: 'Pan', words: ['pan', 'pan-head'] },
  { key: 'hex', name: 'Hex', short: 'Hex head', words: ['hex-head'] },
  { key: 'flange', name: 'Hex flange', short: 'Flange', words: ['flange', 'flange-head', 'hex-flange'] }
];
export const DRIVES = [
  { key: 'hex', name: 'Hex socket', short: 'Hex', words: ['hex', 'allen', 'hex-socket', 'inbus'] },
  { key: 'torx', name: '6-lobe', short: 'T', words: ['torx', '6-lobe', 'star', 'hexalobular'] },
  { key: 'cross-ph', name: 'Cross PH', short: 'PH', words: ['ph', 'phillips', 'cross', 'cross-ph'] },
  { key: 'cross-pz', name: 'Cross PZ', short: 'PZ', words: ['pz', 'pozi', 'pozidriv', 'cross-pz'] },
  { key: 'slot', name: 'Slot', short: 'Slot', words: ['slot', 'slotted'] },
  { key: 'square', name: 'Square', short: 'Sq', words: ['square', 'sq', 'robertson'] }
];
export const TYPES = {
  nut: [
    { key: 'hex', name: 'Hex', words: ['hex'] }, { key: 'lock', name: 'Lock, nylon', words: ['lock', 'nyloc', 'nylock', 'lock-nut'] },
    { key: 'flange', name: 'Flange', words: ['flange'] }, { key: 'square', name: 'Square', words: ['square'] },
    { key: 'cap', name: 'Cap', words: ['cap', 'acorn', 'dome'] }, { key: 'wing', name: 'Wing', words: ['wing'] }, { key: 'thin', name: 'Thin (jam)', words: ['thin', 'jam'] }
  ],
  washer: [
    { key: 'flat', name: 'Flat', words: ['flat', 'plain-washer'] }, { key: 'split', name: 'Split lock', words: ['split', 'spring', 'split-lock'] },
    { key: 'fender', name: 'Fender', words: ['fender', 'penny'] }, { key: 'toothed', name: 'Toothed', words: ['toothed', 'tooth', 'star-washer'] }
  ],
  insert: [
    { key: 'heat-set', name: 'Heat-set', words: ['heat-set', 'heatset'] }, { key: 'press', name: 'Press-fit', words: ['press', 'press-fit'] },
    { key: 'rivet-nut', name: 'Rivet nut', words: ['rivet-nut', 'rivnut'] }, { key: 'coil', name: 'Coil', words: ['coil', 'helicoil'] }
  ],
  standoff: [{ key: 'mf', name: 'Male–female', words: ['mf', 'm-f'] }, { key: 'ff', name: 'Female–female', words: ['ff', 'f-f'] }, { key: 'mm', name: 'Male–male', words: ['m-m'] }],
  set: [{ key: 'cup', name: 'Cup', words: ['cup'] }, { key: 'flat', name: 'Flat', words: ['flat'] }, { key: 'cone', name: 'Cone', words: ['cone'] }, { key: 'dog', name: 'Dog', words: ['dog'] }]
};
export const MATERIALS = [
  { key: 'steel', name: 'Steel', short: 'Steel', words: ['steel'] }, { key: '8.8', name: 'Steel 8.8', short: '8.8', words: ['8.8'] },
  { key: '10.9', name: 'Steel 10.9', short: '10.9', words: ['10.9'] }, { key: '12.9', name: 'Steel 12.9', short: '12.9', words: ['12.9'] },
  { key: 'stainless-a2', name: 'Stainless A2 (304)', short: 'A2', words: ['a2', '304', 'stainless', 'ss', 'inox', 'a2-70'] },
  { key: 'stainless-a4', name: 'Stainless A4 (316)', short: 'A4', words: ['a4', '316', 'a4-70', 'marine'] },
  { key: 'brass', name: 'Brass', short: 'Brass', words: ['brass'] }, { key: 'aluminium', name: 'Aluminium', short: 'Al', words: ['aluminium', 'aluminum', 'al', 'alu'] },
  { key: 'titanium', name: 'Titanium', short: 'Ti', words: ['titanium', 'ti'] }, { key: 'nylon', name: 'Nylon', short: 'Nylon', words: ['nylon', 'plastic'] }
];
export const FINISHES = [
  { key: 'zinc', name: 'Zinc', short: 'Zinc', words: ['zinc', 'zinc-plated', 'zp', 'galvanised', 'galvanized'] },
  { key: 'black-oxide', name: 'Black oxide', short: 'Black', words: ['black', 'black-oxide', 'bo'] },
  { key: 'nickel', name: 'Nickel', short: 'Nickel', words: ['nickel'] }
];
export const nameOf = (list, key) => list.find((x) => x.key === key)?.name || '';

// ISO coarse pitches, so a typed coarse pitch is stored as null (SPEC section 8)
export const COARSE = { M1: '0.25', 'M1.2': '0.25', 'M1.4': '0.3', 'M1.6': '0.35', M2: '0.4', 'M2.5': '0.45', M3: '0.5', 'M3.5': '0.6', M4: '0.7', M5: '0.8', M6: '1',
  M7: '1', M8: '1.25', M10: '1.5', M12: '1.75', M14: '2', M16: '2', M18: '2.5', M20: '2.5', M22: '2.5', M24: '3' };
// Hex key for a socket cap screw (ISO 4762), to fill Hex with no size typed
export const SOCKET_KEY = { 'M1.6': '1.5', M2: '1.5', 'M2.5': '2', M3: '2.5', M4: '3', M5: '4', M6: '5', M8: '6', M10: '8', M12: '10', M14: '12', M16: '14' };
const UNIFIED_NUMBERS = ['#0', '#1', '#2', '#3', '#4', '#5', '#6', '#8', '#10', '#12'];
const UNIFIED_FRACTIONS = ['1/4', '5/16', '3/8', '7/16', '1/2', '9/16', '5/8', '3/4', '7/8', '1'];

// ---------- threads and lengths (SPEC section 3, section 8) ----------
const num = (s) => {
  s = String(s).trim();
  let m = s.match(/^(\d+)-(\d+)\/(\d+)$/); if (m) return +m[1] + m[2] / m[3];
  m = s.match(/^(\d+)\/(\d+)$/); if (m) return m[1] / m[2];
  return parseFloat(s);
};
const cleanDec = (s) => String(+s);

// A metric size from typed text: m3, M 3, M03, M2.5. Returns 'M3' or null.
function metricSize(t) {
  const m = String(t).trim().match(/^m\s*0*(\d+(?:\.\d+)?)$/i);
  if (!m) return null;
  const v = +m[1];
  return v >= 1 && v <= 24 ? 'M' + cleanDec(m[1]) : null;
}

// Parse a typed thread. Returns { thread } or { error, hint }.
export function parseThread(text, pitch = null) {
  const t = String(text || '').trim();
  if (!t) return { thread: null };
  if (/^m\s*\d+,\d+$/i.test(t)) { const fix = t.replace(',', '.').replace(/^m\s*/i, 'M'); return { error: `${t} isn't a thread size. Try ${fix}.`, raw: t }; }
  const mm = t.match(/^(\d+(?:\.\d+)?)\s*mm$/i);
  if (mm) return { error: `${t} isn't a thread. Did you mean M${cleanDec(mm[1])}?`, raw: t };
  const ms = metricSize(t);
  if (ms) {
    let p = pitch == null || pitch === '' ? null : cleanDec(pitch);
    if (p && COARSE[ms] === p) p = null;
    return { thread: { system: 'metric', size: ms, pitch: p } };
  }
  const u = unifiedThread(t);
  if (u) return { thread: u };
  return { error: `${t} isn't a thread Bin Ctrl can read. Try M3 or #8-32.`, raw: t };
}
function unifiedThread(t) {
  let m = t.match(/^#?\s*(\d{1,2})\s*[-\s/]\s*(\d{2,3})$/); // 8-32, #8 32, 8/32
  if (m && t.includes('/') && !t.startsWith('#') && +m[2] < 20) m = null; // 1/4 is a fraction, not #1-4
  if (m) { const s = '#' + (+m[1]); if (UNIFIED_NUMBERS.includes(s)) return { system: 'unified', size: s, tpi: +m[2] }; }
  m = t.match(/^(\d+\/\d+|1)\s*-\s*(\d{1,3})$/); // 1/4-20, 1-8
  if (m && UNIFIED_FRACTIONS.includes(m[1])) return { system: 'unified', size: m[1], tpi: +m[2] };
  return null;
}
export const threadText = (t) => !t ? '' : t.system === 'unified' ? `${t.size}-${t.tpi}` : t.system === 'metric' ? (t.pitch ? `${t.size} × ${t.pitch}` : t.size) : (t.raw || '');

// Inch lengths: 1-1/4, 1 1/4 and 1.25 store 1-1/4. Decimals other than quarters and eighths stay as typed.
function inchText(s) {
  s = String(s).trim().replace(/["″]|in$/g, '').trim();
  let m = s.match(/^(\d+)\s+(\d+\/\d+)$/); if (m) return `${m[1]}-${m[2]}`;
  if (/^\d+(-\d+\/\d+)?$|^\d+\/\d+$/.test(s)) return s;
  m = s.match(/^(\d*)\.(\d+)$/);
  if (m) {
    const v = +s, eighths = v * 8;
    if (Math.abs(eighths - Math.round(eighths)) < 1e-9) {
      const whole = Math.floor(v), e = Math.round((v - whole) * 8);
      if (!e) return String(whole);
      const g = e % 4 === 0 ? 4 : e % 2 === 0 ? 2 : 1, frac = `${e / g}/${8 / g}`;
      return whole ? `${whole}-${frac}` : frac;
    }
  }
  return s;
}
// Parse a typed length. unit: 'mm' | 'in' | null (guess from the text, then from the thread)
export function parseLength(text, thread = null, unit = null) {
  const t = String(text || '').trim();
  if (!t) return null;
  const inch = unit === 'in' || /["″]|in$/.test(t) || (/\//.test(t) && unit !== 'mm') || (!unit && thread?.system === 'unified');
  if (inch) return { value: inchText(t), unit: 'in' };
  const v = t.replace(/mm$/i, '').trim();
  return { value: /^\d+(\.\d+)?$/.test(v) ? cleanDec(v) : v, unit: 'mm' };
}

// ---------- the list order (BN-R02) ----------
const diameter = (t) => {
  if (!t) return 1e9;
  if (t.system === 'metric') return parseFloat(t.size.slice(1));
  if (t.system === 'unified') return t.size.startsWith('#') ? (0.06 + 0.013 * +t.size.slice(1)) * 25.4 : num(t.size) * 25.4;
  return 1e9;
};
const lengthMm = (l) => (!l ? -1 : l.unit === 'in' ? num(l.value) * 25.4 : num(l.value));
export function compareBySize(a, b) {
  const sys = (x) => (x.thread?.system === 'metric' ? 0 : x.thread?.system === 'unified' ? 1 : 2);
  return sys(a) - sys(b) || (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9) || diameter(a.thread) - diameter(b.thread) || lengthMm(a.length) - lengthMm(b.length);
}
const STATUS_ORDER = { new: 0, printed: 1 };
export function sortLabels(labels, by = 'size') {
  const idx = new Map(labels.map((l, i) => [l.id, i]));
  const tie = (a, b) => idx.get(a.id) - idx.get(b.id);
  const f = {
    size: (a, b) => compareBySize(a, b) || tie(a, b),
    where: (a, b) => (a.where || '~').localeCompare(b.where || '~') || compareBySize(a, b) || tie(a, b),
    added: (a, b) => (a.added || '').localeCompare(b.added || '') || tie(a, b),
    status: (a, b) => (STATUS_ORDER[a.status] ?? 0) - (STATUS_ORDER[b.status] ?? 0) || compareBySize(a, b) || tie(a, b)
  }[by] || ((a, b) => tie(a, b));
  return [...labels].sort(f);
}

// ---------- fast entry (BN-R10 to BN-R17) ----------
export const SERIES = {
  mm: ['3', '4', '5', '6', '8', '10', '12', '14', '16', '18', '20', '22', '25', '30', '35', '40', '45', '50', '55', '60', '65', '70', '80', '90', '100'],
  in: ['1/8', '3/16', '1/4', '5/16', '3/8', '7/16', '1/2', '5/8', '3/4', '7/8', '1', '1-1/4', '1-1/2', '1-3/4', '2', '2-1/2', '3']
};
// The next length in the series above this one; at the end, the same length
export function nextLength(l) {
  if (!l) return null;
  const s = SERIES[l.unit === 'in' ? 'in' : 'mm'], v = num(l.value);
  const next = s.find((x) => num(x) > v + 1e-9);
  return { value: next ?? l.value, unit: l.unit, atEnd: !next };
}

const rand = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0');
export const newId = (taken = new Set()) => { let id; do id = 'bn_' + rand(); while (taken.has(id)); return id; };
export const today = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }; // local date
export const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

// Thread form (BN-R107): null is Machine, the default, and prints nothing. Screws only.
export const THREAD_FORMS = [{ key: 'plastic', name: 'Plastic', short: 'Plastic', words: ['txp', 'plastite', 'pt', 'delta-pt', 'thread-forming', 'forming'] }];
// Stock (BN-R111): three levels and no counts. null is Not tracked.
export const STOCK = [{ key: 'plenty', name: 'Plenty', short: 'Plenty', words: ['plenty'] }, { key: 'few', name: 'Few', short: 'Few', words: ['few', 'low'] },
  { key: 'order', name: 'Need to order', short: 'Order', words: ['order', 'need-to-order', 'reorder', 'out'] }];
// A part (Call A): what it is, its stock, source and Where, and its label's print settings. In memory the
// part is one flat object, as a label always was; nolabel marks a part with no bin label (BN-R113).
export const BLANK = { kind: 'screw', thread: null, length: null, head: null, drive: null, driveSize: '', threadForm: null, type: null, material: null, finish: null, size: '9', mark: 'auto', colour: null, bar: null, copies: 1, where: '', note: '', status: 'new',
  stock: null, source: '', partNo: '', nolabel: false };
export const LABEL_KEYS = ['size', 'mark', 'colour', 'bar', 'copies', 'status'];
export function makeLabel(fields = {}, taken = new Set()) {
  const t = now();
  return { id: newId(taken), ...structuredClone(BLANK), ...structuredClone(fields), added: today(), changed: t };
}
// A copy with a new id, added today, New (BN-R10)
export function duplicate(l, taken, over = {}) {
  const { id, added, changed, ...rest } = l;
  return makeLabel({ ...rest, status: 'new', ...over }, taken);
}
// Add lengths (BN-R13): one label per length, sorted
export function addLengths(fields, lengths, taken = new Set()) {
  const unit = fields.thread?.system === 'unified' ? 'in' : 'mm';
  const ls = [...new Set(lengths.map((x) => String(x).trim()).filter(Boolean))].map((v) => parseLength(v, fields.thread, unit));
  const out = ls.map((length) => { const l = makeLabel({ ...fields, length }, taken); taken.add(l.id); return l; });
  return sortLabels(out, 'size');
}
export const splitLengths = (s) => String(s).split(/[,;\s]+/).filter(Boolean);

// ---------- Paste a list (BN-R15) ----------
const PHRASES = [
  [/\bsocket\s+cap(\s+screws?)?\b/gi, 'socket-cap'], [/\blow\s+(socket|head)\b/gi, 'low-socket'], [/\bbutton\s+head\b/gi, 'button'], [/\bflat\s+head\b/gi, 'flat'],
  [/\bpan\s+head\b/gi, 'pan'], [/\bhex\s+head\b/gi, 'hex-head'], [/\bhex\s+bolts?\b/gi, 'hex-bolt'], [/\bhex\s+flange\b/gi, 'hex-flange'], [/\bset\s+screws?\b/gi, 'set-screw'],
  [/\bgrub\s+screws?\b/gi, 'grub-screw'], [/\bheat\s+set\b/gi, 'heat-set'], [/\bpress\s+fit\b/gi, 'press-fit'], [/\brivet\s+nuts?\b/gi, 'rivet-nut'], [/\bblack\s+oxide\b/gi, 'black-oxide'],
  [/\bzinc\s+plated\b/gi, 'zinc-plated'], [/\block\s+nuts?\b/gi, 'lock-nut'], [/\bsplit\s+lock\b/gi, 'split-lock'], [/\bmachine\s+screws?\b/gi, 'machine-screw'],
  [/\bm-f\b/gi, 'mf'], [/\bf-f\b/gi, 'ff']
];
// Catalogue order lines, as suppliers print them ("Socket Head Screw, M3 x 0.5 mm Thread, 8 mm Long"):
// folded to the paste grammar before the words are read. A leading part number is kept in the note.
const CATALOGUE = [
  [/^\s*(\d{4,5}[A-Z]\d{1,4})\b/, ' part-$1 '],
  [/\bThread[-\s]+Forming(?:\s+Screws?)?(?:\s+for\s+Plastics?)?/gi, ' thread-forming '], [/\bDelta[-\s]+PT\b/gi, ' delta-pt '], // BN-R107: "for Plastic" here isn't Nylon
  [/\bM(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*mm\s*(?:Thread\s+Size|Thread|Size)\s*,?\s*(\d+(?:\.\d+)?)\s*mm\s+(?:Long|Installed\s+Length|Length)\b/gi, ' M$1x$2x$3 '],
  [/\bM(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*mm\s*(?:Thread\s+Size|Thread|Size)\b/gi, ' M$1x$2 '],
  [/(^|[\s,])(#?\d{1,2}-\d{2,3}|\d+\/\d+["″]?-\d{1,3})\s+Thread(?:\s+Size)?\s*,?\s*([\d./-]+)["″]?\s+(?:Long|Installed\s+Length|Length)\b/gi, (m, a, t, l) => `${a} ${t.replace(/["″]/g, '')}x${l} `],
  [/(^|[\s,])(#?\d{1,2}-\d{2,3}|\d+\/\d+["″]?-\d{1,3})\s+Thread(?:\s+Size)?\b/gi, (m, a, t) => `${a} ${t.replace(/["″]/g, '')} `],
  [/\bfor\s+(M\d+(?:\.\d+)?|#\d{1,2}|\d+\/\d+["″]?)\s+Screw\s+Size\b/gi, ' $1 '],
  [/,?\s*\d+(?:\.\d+)?\s*(?:mm|["″])\s+(?:ID|OD)\b/gi, ' '],
  [/\b18-8\s+Stainless\s+Steel\b/gi, ' A2 '], [/\b316\s+Stainless\s+Steel\b/gi, ' A4 '], [/\bAlloy\s+Steel\b/gi, ' steel '],
  [/\b(?:Nylon-Insert\s+)?Locknuts?\b/gi, ' nut nyloc '], [/\bSocket\s+Head\b/gi, ' socket '], [/\bHeat-Set\s+(?:Threaded\s+)?Inserts?(?:\s+for\s+Plastic)?\b/gi, ' heat-set insert '],
  [/\bMale-Female\b[^,]*?\bStandoffs?\b/gi, ' mf standoff '], [/\bFemale\b[^,]*?\bStandoffs?\b/gi, ' ff standoff '], [/\bMale-Male\b[^,]*?\bStandoffs?\b/gi, ' m-m standoff '],
  [/\bCup-Point\b/gi, ' cup '], [/\bFlat-Point\b/gi, ' flat '], [/\bCone-Point\b/gi, ' cone '], [/\bDog-Point\b/gi, ' dog '],
  [/\bHex\s+Drive\b/gi, ' hex '], [/\bTorx\s+Drive\b/gi, ' torx '], [/\bPhillips\s+Drive\b/gi, ' phillips '],
  [/,?\s*Packs?\s+of\s+\d+\b/gi, ' '], [/\b(?:US\s+Origin|Low-Strength|Medium-Strength|High-Strength|Fully\s+Threaded|Partially\s+Threaded|Flanged\s+Profile|Fine-Thread|Standard)\b/gi, ' '],
  [/\b(?:Passivated|Thread|Long|Screws?(?=\s*(?:,|$)))\b/gi, ' ']
];
const findWord = (list, w) => list.find((x) => x.words.includes(w) || x.key === w);

// One pasted line to a label's fields. Returns { fields, held, why, note }.
export function parseLine(line) {
  let s = ' ' + String(line).trim() + ' ';
  for (const [re, to] of CATALOGUE) s = s.replace(re, to);
  s = s.replace(/(\d)\s*[x×X*]\s*(?=[\d#])/g, '$1x'); // M3 × 20, M3X20, M3*20 → M3x20
  s = s.replace(/\b[mM]\s+(\d)/g, 'M$1').replace(/#\s+(\d)/g, '#$1');
  s = s.replace(/(\d)\s+(\d+\/\d+)/g, '$1-$2'); // 1 1/4 → 1-1/4
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  const raw = s.trim().split(/\s+|,\s+/).filter(Boolean);
  const f = { kind: null, thread: null, length: null, head: null, drive: null, driveSize: '', threadForm: null, type: null, material: null, finish: null };
  const note = []; let why = '', badThread = '';
  const words = raw.map((w) => w.replace(/[,;]+$/, '')).filter(Boolean);
  // kind first, so type words read right
  for (const w of words.map((x) => x.toLowerCase())) { const k = findWord(KINDS, w); if (k && !f.kind) f.kind = k.key; if (w === 'hex-bolt') f.kind = 'bolt'; }
  let lastDrive = false, hexWord = false;
  for (const word of words) {
    const w = word.toLowerCase();
    if (['x', '×', '*'].includes(w)) continue;
    if (['shcs', 'bhcs', 'fhcs', 'lhcs'].includes(w)) hexWord = true;
    // thread, with length and pitch: M3x20, M8x1x20, #8-32x1/2, 1/4-20x3/4
    const tm = word.match(/^([mM]\d+(?:[.,]\d+)?)(?:x(\d+(?:\.\d+)?))?(?:x([\d./-]+))?$/);
    if (tm && !f.thread) {
      let [, size, a, b] = tm;
      const pitch = b ? a : null, len = b || a;
      const r = parseThread(size, pitch);
      if (r.error) { badThread = r.error; f.thread = { system: null, raw: size }; } else f.thread = r.thread;
      if (len) f.length = parseLength(len, f.thread, 'mm');
      lastDrive = false; continue;
    }
    const um = word.match(/^(#?\d{1,2}[-/]\d{2,3}|\d+\/\d+-\d{1,3}|1-\d{1,2})(?:x([\d./-]+["″]?))?$/);
    if (um && !f.thread) {
      const r = parseThread(um[1]);
      if (r.thread) { f.thread = r.thread; if (um[2]) f.length = parseLength(um[2], f.thread, 'in'); lastDrive = false; continue; }
    }
    const mmThread = word.match(/^(\d+(?:\.\d+)?)mm$/i);
    if (mmThread && !f.thread) { badThread = `${word} isn't a thread. Did you mean M${cleanDec(mmThread[1])}?`; f.thread = { system: null, raw: word }; continue; }
    // drive with its size in one word: T20, PH2, PZ1
    const ds = w.match(/^(t|ph|pz)(\d{1,2})$/);
    if (ds) { f.drive = { t: 'torx', ph: 'cross-ph', pz: 'cross-pz' }[ds[1]]; f.driveSize = ds[2]; lastDrive = false; continue; }
    // a bare number: drive size right after a drive word once the length is known, else the length
    if (/^\d+(?:[.]\d+)?(?:-\d+\/\d+)?$|^\d+\/\d+["″]?$|^\d+(?:\.\d+)?mm$/i.test(w)) {
      if (lastDrive && f.length) { f.driveSize = w; lastDrive = false; continue; }
      if (!f.length && f.thread) { f.length = parseLength(w, f.thread); continue; }
    }
    lastDrive = false;
    if (findWord(KINDS, w) || w === 'hex-bolt') continue;
    const kind = f.kind || 'screw';
    if (TYPES[kind] && findWord(TYPES[kind], w) && !(kind === 'set' && f.drive == null && w === 'hex')) { if (!f.type) { f.type = findWord(TYPES[kind], w).key; continue; } }
    if (w === 'hex-head') { f.head = 'hex'; continue; }
    const hd = HEADS.find((x) => x.words.includes(w)); // by words only: "hex" alone is the drive
    if (hd && !f.head && (kind === 'screw' || !f.kind)) { f.head = hd.key; continue; }
    const dr = findWord(DRIVES, w);
    if (dr && !f.drive && kind !== 'nut' && kind !== 'washer') { f.drive = dr.key; lastDrive = true; continue; }
    const tf = findWord(THREAD_FORMS, w);
    if (tf && !f.threadForm) { f.threadForm = tf.key; continue; }
    const mt = findWord(MATERIALS, w);
    if (mt && !f.material) { f.material = mt.key; continue; }
    const fi = findWord(FINISHES, w);
    if (fi && !f.finish) { f.finish = fi.key; continue; }
    note.push(word);
  }
  if (!f.kind) f.kind = f.head || f.drive ? 'screw' : 'screw';
  if (f.kind === 'bolt') { f.head = 'hex'; f.drive = null; }
  if (f.finish && !f.material) f.material = 'steel';
  if (f.kind === 'screw' && !f.drive && (hexWord || f.head === 'socket' || f.head === 'low-socket')) f.drive = 'hex'; // a socket cap is a hex drive
  if (f.kind === 'screw' && f.head === 'socket' && f.drive === 'hex' && !f.driveSize && f.thread?.system === 'metric') f.driveSize = SOCKET_KEY[f.thread.size] || '';
  if (f.kind !== 'screw') f.threadForm = null;
  if (!['screw', 'set'].includes(f.kind)) { if (f.kind !== 'bolt') f.head = null; if (f.kind !== 'set') { f.drive = null; f.driveSize = ''; } }
  if (!NEEDS_LENGTH.has(f.kind) && f.kind !== 'other' && f.length && f.kind !== 'nut' && f.kind !== 'washer') f.length = null;
  if (f.kind === 'nut' || f.kind === 'washer') f.length = null;
  if (badThread) why = badThread;
  else if (!f.thread && !f.length) why = 'No thread or length.';
  else if (!f.thread) why = 'No thread.';
  else if (NEEDS_LENGTH.has(f.kind) && !f.length) why = 'No length.';
  return { fields: { ...f, note: note.join(' ').replace(/\bpart-(\S+)/, 'Part $1') }, held: !!why, why };
}

// ---------- checks (BN-K01 to BN-K09) ----------
// layoutNotes come from label.js layout(): BN-K03 and BN-K04. fonts: to find missing glyphs.
export function checks(l, { sizes = [], layoutNotes = [], text = [], fonts = null, ratio = null, marks = 'auto', missingMarks = null } = {}) {
  const out = [];
  const add = (id, hold, text) => out.push({ id, hold, text });
  const kn = nameOf(KINDS, l.kind).toLowerCase();
  if (l.orphan) { add('BN-K23', true, 'This label\'s part isn\'t in the parts record anymore. Delete the label or choose a part.'); return out; }
  if (l.thread && l.thread.system == null) add('BN-K02', true, l.thread.raw && /^m\s*\d+,\d+$/i.test(l.thread.raw) ? `${l.thread.raw} isn't a thread size. Try ${l.thread.raw.replace(',', '.').replace(/^m/i, 'M')}.` : /mm$/i.test(l.thread.raw || '') ? `${l.thread.raw} isn't a thread. Did you mean M${String(parseFloat(l.thread.raw))}?` : `${l.thread.raw || 'This'} isn't a thread Bin Ctrl can read. Try M3 or #8-32.`);
  else if (l.kind === 'other' ? !l.thread && !l.length : !l.thread) add('BN-K01', true, l.kind === 'other' ? 'Add a thread or a length to print this label.' : 'Add a thread to print this label.');
  if (NEEDS_LENGTH.has(l.kind) && !l.length) add('BN-K01', true, 'Add a length to print this label.');
  if (+l.copies > 99) add('BN-K03', true, `${l.copies} copies is more than 99. Check the number.`);
  if (!(+l.copies >= 1)) add('BN-K03', true, 'Copies must be 1 or more.');
  for (const n of layoutNotes) {
    if (n.id === 'BN-K03') { const sz = sizes.find((s) => s.key === l.size); const bigger = sizes.find((s) => s.height > (sz?.height || 0)); add('BN-K03', true, `${n.text.replace(/ won't fit this size\.$/, '')} won't fit a ${sz?.height || l.size} mm label.${bigger ? ` Use the ${bigger.height} mm size.` : ''}`); }
    if (n.id === 'BN-K04') add('BN-K04', false, 'Detail shortened to fit. The rest is on a taller size.');
  }
  if (l.thread?.system && l.length && ((l.thread.system === 'metric') !== (l.length.unit === 'mm'))) add('BN-K05', false, l.thread.system === 'metric' ? 'Metric thread with an inch length. Check it\'s right.' : 'Inch thread with a metric length. Check it\'s right.');
  if (l.thread?.system === 'metric' && l.thread.pitch) add('BN-K06', false, `Fine pitch shown on the label: ${l.thread.size} × ${l.thread.pitch}.`);
  const sz = sizes.find((s) => s.key === l.size);
  if (sz && !sz.measured) add('BN-K07', false, `${sz.height} × ${sz.width} isn't measured yet.`);
  // Marks (BN-R40): with the loaded set, name the marks this label lacks; without it, the old general note
  if (marks !== 'none' && l.kind !== 'other') {
    if (Array.isArray(missingMarks)) { if (missingMarks.length) { const nm = missingMarks.map((k) => MARK_NAME[k] || k).join(' or '); add('BN-K08', false, `No ${nm}${/icon$/.test(nm) ? '' : ' mark'} yet, so that part of the label is text only.`); } }
    else add('BN-K08', false, `No ${markWord(l)} mark yet. It prints without one.`);
  }
  if (fonts) {
    const missing = new Set();
    for (const t of text) for (const ch of t.text || '') if (ch.trim() && !fonts[t.font].charToGlyphIndex(ch)) missing.add(ch);
    if (missing.size) add('BN-K09', false, `The label font has no ${[...missing].join(' ')}, so it prints as a gap.`);
  }
  if (ratio != null) { if (ratio < 3) add('BN-R96', true, `The ink is only ${ratio.toFixed(1)} : 1 on this colour. Choose White.`); else if (ratio < 4.5) add('BN-R96', false, `The ink is ${ratio.toFixed(1)} : 1 on this colour, under 4.5 : 1.`); }
  return out;
}
const markWord = (l) => (l.kind === 'screw' ? (nameOf(HEADS, l.head) || 'head').split(' ')[0].toLowerCase() : l.kind === 'bolt' ? 'hex head' : l.kind === 'set' ? 'set screw' : nameOf(KINDS, l.kind).toLowerCase());

// ---------- search (BN-R03) ----------
export function searchText(l) {
  const parts = [threadText(l.thread), l.length?.value, nameOf(KINDS, l.kind), ...(KINDS.find((k) => k.key === l.kind)?.words || []), l.where, l.note, l.status, l.source, l.partNo, nameOf(STOCK, l.stock)];
  for (const [list, key] of [[HEADS, l.head], [DRIVES, l.drive], [MATERIALS, l.material], [FINISHES, l.finish], [TYPES[l.kind] || [], l.type]]) {
    const v = list.find((x) => x.key === key); if (v) parts.push(v.key, v.name, v.short, ...v.words);
  }
  // Thread form by its own words only: plastic already finds Nylon (BN-R107)
  if (l.kind === 'screw' && l.threadForm) parts.push(...(THREAD_FORMS.find((x) => x.key === l.threadForm)?.words || []));
  if (l.drive && l.driveSize) parts.push(`${l.drive === 'torx' ? 'T' : (DRIVES.find((d) => d.key === l.drive)?.short || '')}${l.driveSize}`, l.driveSize);
  return parts.filter(Boolean).join(' ').toLowerCase().replace(/[-_]/g, ' ');
}
export const matches = (l, q) => { const s = searchText(l); return String(q).toLowerCase().replace(/[-_]/g, ' ').split(/\s+/).filter(Boolean).every((w) => s.includes(w)); };

// ---------- the data file (SPEC section 7) ----------
// Version 2 is the hardware record (Call A): parts, each with its label inside it or none. Version 1 reads in (BN-A84).
export const FORMAT = 'hardware-record', VERSION = 2, OLD_FORMAT = 'bin-ctrl';
export const DEFAULT_SIZES = () => [
  { key: '6', height: 6, width: 36, measured: false, mark: 'auto' },
  { key: '9', height: 9, width: 36, measured: false, mark: 'auto' },
  { key: '12', height: 12, width: 36, measured: false, mark: 'auto' }
];
export const emptyDoc = () => ({ format: FORMAT, version: VERSION, sizes: DEFAULT_SIZES(), tests: [], labels: [] });
// One part as the file holds it: the label's settings in label, or null
// Fields from other tools (BN-R147) ride in extra and go back out as they came
export function toPart(l) {
  const { size, mark, colour, bar, copies, status, nolabel, ...rest } = { ...BLANK, ...l };
  const { id, kind, thread, length, head, drive, driveSize, threadForm, type, material, finish, stock, source, partNo, where, note, added, changed } = rest;
  return { ...(l.extra || {}), id, kind, thread, length, head, drive, driveSize, threadForm, type, material, finish, stock, source, partNo, where, note,
    label: nolabel ? null : { size, mark, colour, bar, copies, status }, added, changed,
    ...(l.orphan ? { orphan: true } : {}), ...(l.labelId ? { labelId: l.labelId } : {}) };
}
export const fromPart = (p) => (p && typeof p === 'object' ? { ...p, ...(p.label && typeof p.label === 'object' ? p.label : {}), label: undefined, nolabel: p.label === null } : {});
export const writeData = (doc) => JSON.stringify({ format: FORMAT, version: VERSION, sizes: doc.sizes, tests: doc.tests || [], parts: doc.labels.map(toPart) }, null, 2) + '\n';

const KNOWN = new Set([...Object.keys(BLANK), 'id', 'label', 'added', 'changed', 'part', 'orphan', 'labelId', 'extra']);
const pick = (list, v) => { if (v == null || v === '') return null; const w = String(v).trim().toLowerCase(); const x = list.find((i) => i.key === w || i.name?.toLowerCase() === w || i.short?.toLowerCase() === w || i.words?.includes(w.replace(/\s+/g, '-'))); return x ? x.key : undefined; };
// One label from a file, read leniently: keys, full names or short forms (BN-R91, BN-A61)
export function readLabel(raw, taken) {
  const l = { ...structuredClone(BLANK) };
  const why = [];
  // Part ids are opaque text (BN-R147): any tool may make them, and existing ones are kept
  l.id = typeof raw.id === 'string' && /^[^\s<>"'`\\]{1,100}$/.test(raw.id) && !taken.has(raw.id) ? raw.id : newId(taken);
  taken.add(l.id);
  l.kind = pick(KINDS, raw.kind) || 'screw';
  if (raw.thread && typeof raw.thread === 'object') {
    if (raw.thread.system === 'unified') l.thread = { system: 'unified', size: raw.thread.size, tpi: +raw.thread.tpi };
    else if (raw.thread.system === 'metric') { const r = parseThread(raw.thread.size, raw.thread.pitch); l.thread = r.thread || { system: null, raw: raw.thread.size }; }
    else if (raw.thread.raw) l.thread = { system: null, raw: raw.thread.raw };
  } else if (typeof raw.thread === 'string' && raw.thread) { const r = parseThread(raw.thread); l.thread = r.thread || { system: null, raw: raw.thread }; }
  if (raw.length && typeof raw.length === 'object' && raw.length.value !== '' && raw.length.value != null) l.length = { value: String(raw.length.value), unit: raw.length.unit === 'in' ? 'in' : 'mm' };
  else if (typeof raw.length === 'string' && raw.length) l.length = parseLength(raw.length, l.thread);
  for (const [k, list] of [['head', HEADS], ['drive', DRIVES], ['material', MATERIALS], ['finish', FINISHES]]) { const v = pick(list, raw[k]); if (v === undefined) why.push(`${k} "${raw[k]}"`); l[k] = v || null; }
  const tv = pick(TYPES[l.kind] || [], raw.type); if (tv === undefined) why.push(`type "${raw.type}"`); l.type = tv || null;
  l.driveSize = raw.driveSize != null ? String(raw.driveSize) : '';
  { const v = pick(THREAD_FORMS, raw.threadForm); if (v === undefined && !/^machine$/i.test(String(raw.threadForm).trim())) why.push(`thread form "${raw.threadForm}"`); l.threadForm = l.kind === 'screw' ? v || null : null; }
  l.size = raw.size != null ? String(raw.size) : '9';
  l.mark = ['auto', 'on', 'off'].includes(raw.mark) ? raw.mark : 'auto';
  { const cv = readColourChoice(raw.colour); if (cv === undefined) why.push(`colour "${raw.colour}"`); l.colour = cv ?? null; }
  { const bv = readBarChoice(raw.bar); if (bv === undefined) why.push(`thread bar "${raw.bar}"`); l.bar = bv ?? null; }
  l.copies = Math.max(1, parseInt(raw.copies, 10) || 1);
  l.where = String(raw.where ?? ''); l.note = String(raw.note ?? '');
  l.status = String(raw.status).toLowerCase() === 'printed' ? 'printed' : 'new';
  { const sv = pick(STOCK, raw.stock); if (sv === undefined && !/^not tracked$/i.test(String(raw.stock).trim())) why.push(`stock "${raw.stock}"`); l.stock = sv || null; }
  l.source = String(raw.source ?? '').trim(); l.partNo = String(raw.partNo ?? '').trim();
  l.nolabel = raw.nolabel === true;
  l.added = /^\d{4}-\d{2}-\d{2}$/.test(raw.added) ? raw.added : today();
  l.changed = typeof raw.changed === 'string' ? raw.changed : now();
  if (raw.orphan === true) l.orphan = true;
  if (typeof raw.labelId === 'string' && raw.labelId && raw.labelId !== l.id) l.labelId = raw.labelId;
  const extra = Object.fromEntries(Object.entries(raw).filter(([k, v]) => !KNOWN.has(k) && v !== undefined));
  if (raw.extra && typeof raw.extra === 'object') Object.assign(extra, raw.extra);
  if (Object.keys(extra).length) l.extra = extra;
  return { label: l, why };
}
// Read an export or the data repo's file. { doc } or { error }
export function readData(text) {
  let j;
  try { j = JSON.parse(text); } catch { return { error: 'This file isn\'t JSON Bin Ctrl can read.' }; }
  const old = j?.format === OLD_FORMAT;
  if (j?.format === LABELS_FORMAT) return { error: 'This is Bin Ctrl\'s labels file. Import hardware-record.json or an export instead.' };
  if (!j || (j.format !== FORMAT && !old)) return { error: 'This file isn\'t a Bin Ctrl file.' };
  if (old ? +j.version > 1 : +j.version > V3) return { error: 'This file is from a newer Bin Ctrl.' };
  const v3 = !old && +j.version >= 3; // parts only: the labels are in labels.json
  const taken = new Set(), held = [];
  const rows = old ? (Array.isArray(j.labels) ? j.labels : []) : (Array.isArray(j.parts) ? j.parts.map((p) => (v3 ? { ...(p && typeof p === 'object' ? p : {}), label: undefined, nolabel: true } : fromPart(p))) : []);
  const labels = rows.map((r, i) => { const x = readLabel(r || {}, taken); if (x.why.length) held.push({ row: i + 1, why: x.why }); return x.label; });
  return { doc: { format: FORMAT, version: VERSION, sizes: readSizes(j.sizes), tests: Array.isArray(j.tests) ? j.tests : [], labels }, held, combined: !v3 };
}
const readSizes = (list) => (Array.isArray(list) && list.length ? list.map((s) => ({ key: String(s.key), height: +s.height, width: +s.width, measured: s.measured || false, mark: s.mark === 'off' ? 'off' : 'auto' })) : DEFAULT_SIZES());

// ---------- the two repo files, version 3 (BN-R140 to BN-R149) ----------
// hardware-record.json holds the parts and nothing about labels; labels.json holds each label's part, its print
// settings, the sizes and the tests. In memory they join into one doc as before. top: other tools' top-level keys.
export const LABELS_FORMAT = 'bin-ctrl-labels', V3 = 3;
export function writeParts(doc, top = {}) {
  const parts = doc.labels.filter((l) => !l.orphan).map((l) => { const { label, orphan, labelId, ...p } = toPart(l); return p; });
  return JSON.stringify({ ...top, format: FORMAT, version: V3, parts }, null, 2) + '\n';
}
export function writeLabels(doc, top = {}) {
  const labels = doc.labels.filter((l) => !l.nolabel).map((l) => ({ id: l.labelId || l.id, part: l.id, size: l.size, mark: l.mark, colour: l.colour ?? null, bar: l.bar ?? null, copies: l.copies, status: l.status }));
  return JSON.stringify({ ...top, format: LABELS_FORMAT, version: V3, sizes: doc.sizes, tests: doc.tests || [], labels }, null, 2) + '\n';
}
// Top-level keys another tool put in a file, kept on every save
export const topOf = (text, own) => { try { const j = JSON.parse(text); return Object.fromEntries(Object.entries(j || {}).filter(([k]) => !own.includes(k))); } catch { return {}; } };
export const PARTS_TOP = ['format', 'version', 'parts', 'sizes', 'tests', 'labels'], LABELS_TOP = ['format', 'version', 'sizes', 'tests', 'labels'];
// Join labels.json and the parts file. Either may be null. old: the parts file still holds the labels (version 1 or 2).
// A label whose part is gone is kept and held (BN-R148, BN-K23).
export function joinFiles(labelsText, partsText) {
  let L = null;
  if (labelsText != null) {
    try { L = JSON.parse(labelsText); } catch { return { error: 'labels.json isn\'t JSON Bin Ctrl can read.' }; }
    if (L?.format !== LABELS_FORMAT) return { error: 'labels.json isn\'t a Bin Ctrl labels file.' };
    if (+L.version > V3) return { error: 'labels.json is from a newer Bin Ctrl.' };
  }
  const base = partsText != null ? readData(partsText) : { doc: emptyDoc(), held: [], combined: false };
  if (base.error) return { error: `hardware-record.json: ${base.error}` };
  const d = base.doc;
  if (!L) return { doc: d, held: base.held, old: base.combined };
  d.sizes = readSizes(L.sizes); d.tests = Array.isArray(L.tests) ? L.tests : [];
  for (const p of d.labels) { p.nolabel = true; for (const k of LABEL_KEYS) p[k] = structuredClone(BLANK[k]); }
  const byPart = new Map(d.labels.map((p) => [p.id, p])), taken = new Set(byPart.keys());
  for (const x of Array.isArray(L.labels) ? L.labels : []) {
    if (!x || typeof x !== 'object') continue;
    const pid = typeof x.part === 'string' && x.part ? x.part : x.id;
    const r = readLabel({ size: x.size, mark: x.mark, colour: x.colour, bar: x.bar, copies: x.copies, status: x.status }, new Set()).label;
    const fields = Object.fromEntries(LABEL_KEYS.map((k) => [k, r[k]]));
    const p = byPart.get(pid);
    if (p && p.nolabel) { Object.assign(p, fields); p.nolabel = false; if (typeof x.id === 'string' && x.id && x.id !== pid) p.labelId = x.id; continue; }
    // No such part, or a second label for one part: kept as a label on its own, held until it has a part
    const o = readLabel({ id: p ? undefined : pid, ...fields, orphan: true, labelId: typeof x.id === 'string' ? x.id : undefined }, taken).label;
    taken.add(o.id); d.labels.push(o);
  }
  return { doc: d, held: base.held, old: base.combined };
}

// ---------- CSV (SPEC section 7) ----------
export const CSV_COLUMNS = ['id', 'kind', 'system', 'thread', 'pitch_or_tpi', 'length', 'length_unit', 'head', 'drive', 'drive_size', 'thread_form', 'type', 'material', 'finish', 'size', 'mark', 'colour', 'thread_bar', 'copies', 'where', 'note', 'status', 'stock', 'source', 'part_no', 'label'];
const csvCell = (v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function toCsv(labels) {
  const rows = labels.map((l) => [l.id, l.kind, l.thread?.system || '', l.thread?.size || l.thread?.raw || '', l.thread?.system === 'unified' ? l.thread.tpi : l.thread?.pitch || '', l.length?.value || '', l.length?.unit || '',
    l.head, l.drive, l.driveSize, l.threadForm || '', l.type, l.material, l.finish, l.size, l.mark, l.colour ? colourChoiceName(l.colour) : '', l.bar ? (l.bar === 'none' ? 'None' : `M${l.bar}`) : '', l.copies, l.where, l.note, l.status, nameOf(STOCK, l.stock), l.source, l.partNo, l.nolabel ? 'no' : 'yes']);
  return [CSV_COLUMNS, ...rows].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
}
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
export function readCsv(text) {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!rows.length) return { error: 'This CSV is empty.' };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  if (!head.includes('thread') && !head.includes('kind')) return { error: 'This CSV has no thread or kind column.' };
  const taken = new Set(), held = [];
  const labels = rows.slice(1).map((r, i) => {
    const o = Object.fromEntries(head.map((h, j) => [h, (r[j] ?? '').trim()]));
    const sys = o.system?.toLowerCase();
    let thread = null;
    if (o.thread) {
      if (sys === 'unified' || o.thread.startsWith('#') || /^\d+\/\d+$/.test(o.thread)) { const r2 = parseThread(`${o.thread}-${o.pitch_or_tpi}`); thread = r2.thread || { raw: o.thread }; }
      else { const r2 = parseThread(o.thread, o.pitch_or_tpi || null); thread = r2.thread || { raw: o.thread }; }
    }
    const unit = /^(in|inch|")$/i.test(o.length_unit) ? 'in' : /^mm$/i.test(o.length_unit) ? 'mm' : null;
    const length = o.length ? parseLength(o.length, thread, unit) : null;
    const x = readLabel({ id: o.id, kind: o.kind, thread, length, head: o.head, drive: o.drive, driveSize: o.drive_size, threadForm: o.thread_form, type: o.type, material: o.material, finish: o.finish, size: o.size || '9', mark: o.mark || 'auto', colour: o.colour, bar: o.thread_bar ?? o.bar, copies: o.copies, where: o.where, note: o.note, status: o.status, stock: o.stock, source: o.source, partNo: o.part_no, nolabel: /^(no|none|n)$/i.test(o.label || '') }, taken);
    if (x.why.length) held.push({ row: i + 2, why: x.why });
    return x.label;
  });
  return { labels, held };
}

// One field set on many labels at once (Height, Colour, Thread bar in the selection bar). Returns how many changed.
export const BULK_FIELDS = ['size', 'colour', 'bar', 'status'];
export function setOnLabels(labels, ids, key, value) {
  if (!BULK_FIELDS.includes(key)) throw new Error(`Not a bulk field: ${key}`);
  let n = 0;
  for (const l of labels) if (ids.has(l.id) && (l[key] ?? null) !== (value ?? null)) { l[key] = value ?? null; l.changed = now(); n++; }
  return n;
}

// ---------- compare, merge and commit messages (BN-R87, BN-R88) ----------
// Key order doesn't matter: a label read from a file and the same label made here compare equal
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
export const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const FIELDS = ['kind', 'thread', 'length', 'head', 'drive', 'driveSize', 'threadForm', 'type', 'material', 'finish', 'size', 'mark', 'colour', 'bar', 'copies', 'where', 'note', 'status', 'stock', 'source', 'partNo', 'nolabel', 'extra', 'labelId'];
const PART_FIELDS = FIELDS.filter((f) => !LABEL_KEYS.includes(f) && f !== 'nolabel' && f !== 'labelId');
export const STOCK_FIELDS = ['stock', 'source', 'partNo'];
const byId = (arr, k = 'id') => new Map((arr || []).map((x) => [x[k], x]));

export function diffDocs(base, cur) {
  const b = byId(base?.labels), c = byId(cur?.labels);
  let added = 0, removed = 0, changed = 0, printed = 0, stock = 0, bare = 0, bareGone = 0;
  for (const [id, l] of c) {
    const o = b.get(id); if (!o) { added++; if (l.nolabel) bare++; continue; }
    const so = strip(o), sl = strip(l);
    if (same(so, sl)) continue;
    changed++;
    if (o.status !== 'printed' && l.status === 'printed') printed++;
    else if (same(Object.fromEntries(Object.entries(so).filter(([k]) => !STOCK_FIELDS.includes(k))), Object.fromEntries(Object.entries(sl).filter(([k]) => !STOCK_FIELDS.includes(k))))) stock++;
  }
  for (const [id, o] of b) if (!c.has(id)) { removed++; if (o.nolabel) bareGone++; }
  const settings = !same(base?.sizes, cur?.sizes) || !same(base?.tests, cur?.tests);
  return { added, removed, changed, printed, stock, bare, bareGone, settings, total: added + removed + changed + (settings ? 1 : 0) };
}
// A field a label was saved without reads as its default, so a new field (Thread form, BN-R107) isn't a change
const strip = (l) => { const { changed, ...rest } = { ...BLANK, ...l }; return rest; };
const n = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
export function commitMessage(base, cur) {
  const d = diffDocs(base, cur), parts = [];
  // A part with a label is still counted as a label, so a labels-only record reads as before (BN-R117)
  if (d.added - d.bare) parts.push(`${n(d.added - d.bare, 'label')} added`);
  if (d.bare) parts.push(`${n(d.bare, 'part')} added`);
  if (d.changed - d.printed - d.stock) parts.push(`${n(d.changed - d.printed - d.stock, 'label')} changed`);
  if (d.stock) parts.push(`stock set on ${n(d.stock, 'part')}`);
  if (d.printed) parts.push(`${d.printed} marked printed`);
  if (d.removed - d.bareGone) parts.push(`${n(d.removed - d.bareGone, 'label')} deleted`);
  if (d.bareGone) parts.push(`${n(d.bareGone, 'part')} deleted`);
  if (d.settings) parts.push('settings changed');
  return 'Bin Ctrl: ' + (parts.join(', ') || 'no changes');
}

// Three-way merge, label by label and field by field by id. Conflicts where both changed one field.
export function mergeDocs(base, local, remote) {
  const conflicts = [];
  const B = byId(base?.labels), L = byId(local.labels), R = byId(remote.labels);
  const out = [];
  const order = [...new Set([...remote.labels.map((x) => x.id), ...local.labels.map((x) => x.id)])];
  for (const id of order) {
    const b = B.get(id), l = L.get(id), r = R.get(id);
    if (l && r) {
      const m = { ...r };
      // BN-R148: a part removed from (or brought back to) the parts record decides its own part fields
      const o = (x) => x?.orphan === true;
      let skip = null;
      if (o(l) !== o(r)) {
        const lc = !b || o(b) !== o(l), rc = !b || o(b) !== o(r);
        const gone = lc && !rc ? o(l) : o(r);
        const from = o(l) === gone ? l : r;
        if (gone) m.orphan = true; else delete m.orphan;
        for (const f of PART_FIELDS) { if (from[f] === undefined) delete m[f]; else m[f] = structuredClone(from[f]); }
        skip = new Set(PART_FIELDS);
      }
      for (const f of FIELDS) {
        if (skip?.has(f)) continue;
        const v = (x) => x?.[f] ?? null; // a label from before a field existed reads as its default
        const lc = !b || !same(v(b), v(l)), rc = !b || !same(v(b), v(r));
        if (same(v(l), v(r))) continue;
        if (lc && !rc) m[f] = structuredClone(l[f]);
        else if (lc && rc) { conflicts.push({ id, field: f, local: l[f], remote: r[f], label: labelName(l) }); m[f] = structuredClone(r[f]); }
      }
      m.changed = l.changed > r.changed ? l.changed : r.changed;
      out.push(m);
    } else if (l && !r) { if (!b || !same(strip(b), strip(l))) out.push(structuredClone(l)); }      // new here, or deleted there but changed here
    else if (r && !l) { if (!b || !same(strip(b), strip(r))) out.push(structuredClone(r)); }      // new there, or deleted here but changed there
  }
  const sizes = mergeList(base?.sizes, local.sizes, remote.sizes, 'key', ['height', 'width', 'measured', 'mark'], conflicts, (s) => `Size ${s.height} × ${s.width}`);
  const tests = mergeList(base?.tests, local.tests || [], remote.tests || [], 'id', ['w', 'h', 'corners', 'drift', 'peeled', 'reads', 'date', 'pass'], conflicts, (t) => `Test ${t.size} mm`);
  return { doc: { format: FORMAT, version: VERSION, sizes, tests, labels: out }, conflicts };
}
function mergeList(base, local, remote, k, fields, conflicts, name) {
  const B = byId(base, k), L = byId(local, k), R = byId(remote, k), out = [];
  for (const id of [...new Set([...(remote || []).map((x) => x[k]), ...(local || []).map((x) => x[k])])]) {
    const b = B.get(id), l = L.get(id), r = R.get(id);
    if (l && r) { const m = { ...r }; for (const f of fields) { if (same(l[f], r[f])) continue; const lc = !b || !same(b[f], l[f]), rc = !b || !same(b[f], r[f]); if (lc && !rc) m[f] = l[f]; else if (lc && rc) { conflicts.push({ list: k === 'key' ? 'sizes' : 'tests', id, field: f, local: l[f], remote: r[f], label: name(l) }); } } out.push(m); }
    else if (l && !b) out.push(l); else if (r && !b) out.push(r); else if (l && r == null && b && !same(b, l)) out.push(l); else if (r && l == null && b && !same(b, r)) out.push(r);
  }
  return out;
}
export function resolveConflict(doc, c, keep) {
  const list = c.list === 'sizes' ? doc.sizes : c.list === 'tests' ? doc.tests : doc.labels;
  const key = c.list === 'sizes' ? 'key' : 'id';
  const x = list.find((i) => i[key] === c.id);
  if (x) x[c.field] = structuredClone(keep === 'local' ? c.local : c.remote);
}
export const labelName = (l) => [threadText(l.thread), l.length ? (l.length.unit === 'in' ? `${l.length.value}″` : l.length.value) : ''].filter(Boolean).join(' × ') + (['screw', 'bolt'].includes(l.kind) ? '' : ` ${l.kind}`);

// ---------- test results (BN-R64) ----------
export const DRIFT_TOL = { A: 1.5, B: 0.75 };
export function testPasses(t, size) {
  if (!t || !size) return false;
  const near = (a, b) => Number.isFinite(+a) && Math.abs(+a - b) <= 0.3;
  const d = t.drift || {};
  const drifts = [[d.l, d.r], [d.t, d.b]].map(([a, b]) => (a === '' || b === '' || a == null || b == null ? null : Math.abs(+a - +b)));
  return near(t.w, size.width) && near(t.h, size.height) && drifts.every((x) => x != null && x < DRIFT_TOL[t.route || 'B']) && t.peeled === 'yes';
}
