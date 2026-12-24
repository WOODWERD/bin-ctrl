// Bin Ctrl label layout, design x0.0.1 (BN-R30 to BN-R37).
// One source for every printer: a label becomes a list of paths in millimetres,
// placed inside the ink box of the chosen route. Pure: no DOM, runs in Node and the browser.

// Where ink may go, measured in from the finished edge, per route (SPEC section 4, Layouts).
export const ROUTES = {
  A:   { key: 'A',   name: 'Liene, white border 1.5', inset: 1.75, art: -1.5 },
  B:   { key: 'B',   name: 'Liene, bleed (border −1)', inset: 0.75, art: 1 },
  PDF: { key: 'PDF', name: 'Office printer PDF', inset: 1.0, art: 0 },
  D11: { key: 'D11', name: 'NIIMBOT D11', inset: 0.5, art: 0 }
};

export const SIZES = [
  { key: '6', h: 6, w: 36 },
  { key: '9', h: 9, w: 36 },
  { key: '12', h: 12, w: 36 }   // 36 wide: the largest label on a 1 × 1 Gridfinity bin (Drew, 2026-12-21)
];

// The D11 sticker is 15 × 30, but only a 12 mm band prints. Its label is laid out as 12 × 30,
// whatever the size's width, until a longer roll is found (Q20).
export const D11 = { roll: { h: 15, w: 30 }, band: 12, dpmm: 8, bandTop: 1.5 };
// bandTop assumes the 12 mm band is centred on the 15 mm sticker; BN-A70's one-label proof checks it.
// The trim line (BN-R102) was removed 2026-12-21: the D11 sticker can't be cut to 12 mm that way.

const CAP = 1490 / 2048;          // Inter Tight cap height per em
const DESC = 0.29;                // descender depth as a share of cap height (g, p, y)
const PT = 0.3528;                // mm per point
const MIN_SIZE_CAP = 6 * PT * CAP;     // 6 pt size line (BN-R35)
const MIN_DETAIL_CAP = 4.5 * PT * CAP; // 4.5 pt detail lines
const MARK_GAP = 0.8;             // between the left-column mark or icon and the text
const DRIVE_GAP = 0.6;            // between the drive mark and the size line (BN-R43)
const MARK_MIN = 3;               // smallest mark printed, mm (BN-R46, Icon Ctrl IC-R95)

// Bin Ctrl's own marks (BN-R41, BN-R42), drawn with Icon Ctrl (REV N) and approved by Drew on 2026-12-22.
// Bin Ctrl never uses Icon Ctrl's general part icons (Drew, 2026-12-22).
const DRIVE_MARK = { hex: 'mark-drive-hex', torx: 'mark-drive-star', 'cross-ph': 'mark-drive-cross', 'cross-pz': 'mark-drive-cross-ticks', slot: 'mark-drive-slot', square: 'mark-drive-square' };
const HEAD_MARK = { socket: 'mark-head-socket', 'low-socket': 'mark-head-socket', button: 'mark-head-button', flat: 'mark-head-flat', pan: 'mark-head-pan', hex: 'mark-head-hex', flange: 'mark-head-hex' };
const PART_MARK = { nut: 'mark-part-nut', washer: 'mark-part-washer', insert: 'mark-part-insert', standoff: 'mark-part-standoff' };
export function markKeys(b) {
  // The top view: the drive, or for an insert its rings seen from above (Drew, 2026-12-22)
  // Each spot holds one kind of view: top views in the top spot, side views below (Drew, 2026-12-22).
  // Nuts and washers are drawn end-on, a top view, so they sit in the top spot like a drive.
  const TOP_PART = { nut: 'mark-part-nut', washer: 'mark-part-washer', insert: 'mark-top-insert' };
  const drive = DRIVE_MARK[b.drive] || TOP_PART[b.kind] || null;
  const head = b.kind === 'bolt' ? 'mark-head-hex' : HEAD_MARK[b.head] || (TOP_PART[b.kind] === PART_MARK[b.kind] ? null : PART_MARK[b.kind]) || null;
  return { drive, head, part: PART_MARK[b.kind] || null };
}

// Short forms (SPEC section 3). Keys are stored; these are what print.
const HEAD = { socket: 'Socket', 'low-socket': 'Low socket', button: 'Button', flat: 'Flat', pan: 'Pan', hex: 'Hex head', flange: 'Flange' };
const DRIVE = { hex: 'Hex', torx: 'T', 'cross-ph': 'PH', 'cross-pz': 'PZ', slot: 'Slot', square: 'Sq' };
const MATERIAL = { steel: 'Steel', '8.8': '8.8', '10.9': '10.9', '12.9': '12.9', 'stainless-a2': 'A2', 'stainless-a4': 'A4', brass: 'Brass', aluminium: 'Al', titanium: 'Ti', nylon: 'Nylon' };
const FINISH = { zinc: 'Zinc', 'black-oxide': 'Black', nickel: 'Nickel' };
const TYPE = {
  nut: { hex: 'Hex', lock: 'Lock', flange: 'Flange', square: 'Square', cap: 'Cap', wing: 'Wing', thin: 'Thin' },
  washer: { flat: 'Flat', split: 'Split', fender: 'Fender', toothed: 'Toothed' },
  insert: { 'heat-set': 'Heat-set', press: 'Press', 'rivet-nut': 'Rivet nut', coil: 'Coil' },
  standoff: { mf: 'M–F', ff: 'F–F', mm: 'M–M' },
  set: { cup: 'Cup', flat: 'Flat', cone: 'Cone', dog: 'Dog' }
};

// A blank or half-filled label has no thread yet (or an unread one): it still lays out, and BN-K01 holds it.
const thread = (t) => !t || !t.size ? (t?.raw || '') : t.system === 'unified' ? `${t.size}-${t.tpi}` : t.pitch ? `${t.size} × ${t.pitch}` : t.size;
const length = (l) => l ? (l.unit === 'in' ? `${l.value}″` : l.value) : '';
const KIND_WORD = { set: 'set', nut: 'nut', washer: 'washer', insert: 'insert', standoff: 'standoff' };

// The three lines of a label, longest form. Layout drops groups to fit (BN-R35).
export function lines(b) {
  const len = length(b.length);
  const size = [thread(b.thread) + (len ? ` × ${len}` : ''), KIND_WORD[b.kind]].filter(Boolean).join(' ');
  const drive = b.drive ? (b.drive === 'torx' ? `T${b.driveSize || ''}` : [DRIVE[b.drive], b.driveSize].filter(Boolean).join(b.drive.startsWith('cross') ? '' : ' ')) : '';
  const kindType = TYPE[b.kind]?.[b.type] || '';
  const how = b.kind === 'screw' || b.kind === 'bolt' ? [HEAD[b.head], drive] : [kindType, drive];
  const what = [MATERIAL[b.material], FINISH[b.finish]].filter(Boolean).join(' ');
  // Thread form goes last in the head-and-drive group; Machine prints nothing (BN-R107)
  const form = b.kind === 'screw' && b.threadForm === 'plastic' ? 'Plastic' : '';
  return { size, detail: how.filter(Boolean), drive, form, material: what };
}

// Layout by finished height (BN-R30): under 8 one line, under 11 two lines, else three.
export const layoutFor = (h) => h < 8 ? 'one' : h < 11 ? 'two' : 'three';

// Cap-height shares per layout: the size line is 2.2 times a detail line.
function stack(kind, H) {
  if (kind === 'one') return [{ cap: H, base: H }];
  if (kind === 'two') {
    const u = H / (2.2 + 0.45 + 1 + DESC);
    return [{ cap: 2.2 * u, base: 2.2 * u }, { cap: u, base: H - DESC * u }];
  }
  const u = H / (2.2 + 0.45 + 1 + DESC + 0.3 + 1 + DESC);
  const b2 = 2.2 * u + 0.45 * u + u;
  return [{ cap: 2.2 * u, base: 2.2 * u }, { cap: u, base: b2 }, { cap: u, base: H - DESC * u }];
}

const width = (font, text, cap) => font.getAdvanceWidth(text, cap / CAP, { kerning: true });

// Fit one line: shrink to the minimum, then drop groups (detail only). drops: the groups that may go,
// first to drop first (BN-R35: material, then drive size). Without it, trailing groups go and the first stays.
function fitLine(font, groups, cap, min, room, sep, drops = null) {
  const order = drops || groups.slice(1).reverse();
  let g = [...groups], i = 0;
  while (g.length) {
    const text = g.join(sep);
    const c = Math.min(cap, cap * room / width(font, text, cap));
    if (c >= min) return { text, cap: c, dropped: groups.length - g.length };
    if (i >= order.length || g.length === 1) return { text, cap: c, dropped: groups.length - g.length, over: true };
    const k = g.indexOf(order[i++]); if (k >= 0) g.splice(k, 1);
  }
  return { text: '', cap, dropped: groups.length };
}

// A label laid out for one size and route. Returns paths in mm from the finished top-left,
// plus the boxes the proof draws and the checks it raised.
export const BAR_W = 3, BAR_GAP = 1;

export function layout(fonts, b, size, route, opts = {}) {
  const r = ROUTES[route];
  const h = route === 'D11' ? D11.band : size.h, w = route === 'D11' ? D11.roll.w : size.w;
  const box = { x: r.inset, y: r.inset, w: w - 2 * r.inset, h: h - 2 * r.inset };
  // Size bar (draft, Drew 2026-12-21): a vertical band of the size colour at the start of the label.
  // It runs the full height from the art's left edge; the ink box starts BAR_GAP after it.
  let bar = null;
  if (opts.bar && route !== 'D11') {
    const a = Math.max(0, -r.art);                 // Route A: colour starts at the art edge, 1.5 in
    bar = { x: a, w: BAR_W };
    const nx = Math.max(box.x, bar.x + bar.w + BAR_GAP);
    box.w -= nx - box.x; box.x = nx;
  }
  const kind = layoutFor(route === 'D11' ? D11.band : size.h);
  const L = lines(b);
  // No mark or icon is approved yet (BN-R40), so nothing is reserved unless the proof asks
  // to show where they will go (opts.mark). BN-R43: drive mark before the size line at every
  // height; head mark left at 9 and 12 mm.
  // opts.have: the marks that exist (label/marks.js). A key that isn't there reserves no room, so the
  // label prints text only and `missing` says which mark it lacks (BN-R40).
  const mark = opts.mark ?? false, K0 = markKeys(b), have = opts.have || null;
  const K = have ? Object.fromEntries(Object.entries(K0).map(([k, v]) => [k, v && have.has(v) ? v : null])) : K0;
  // Head mark over drive mark in a narrow left column when each can be 3 mm (BN-R43).
  // Otherwise (Route A at 9 mm) the head mark fills the column and the drive mark sits before
  // the size line.
  const half = (box.h - DRIVE_GAP) / 2;
  const stacked = kind !== 'one' && half >= MARK_MIN;
  const leftKey = kind === 'one' ? null : K.head;
  const inlineKey = stacked ? null : K.drive || (kind === 'one' ? K.part : null);
  const slot = mark && (leftKey || (stacked && K.drive)) ? (stacked ? half : box.h) : 0;
  const tx = box.x + (slot ? slot + MARK_GAP : 0), room = box.x + box.w - tx;
  const rows = stack(kind, box.h).map((r) => ({ ...r, cap: r.cap * (opts.scale ?? 1) }));
  const notes = [];
  const out = [];

  // Size line, never dropped (BN-K03 holds it below 6 pt)
  // The drive mark is as tall as the capitals, so fit twice: once to find the cap, once with room for it.
  let s = fitLine(fonts.bold, [L.size], rows[0].cap, MIN_SIZE_CAP, room, '');
  let inl = 0;
  if (mark && inlineKey) {
    // The size line comes first: the drive mark goes in only if it is 3 mm or more and costs
    // the size line no more than 15 % of its height. Otherwise the text carries the drive.
    let t = s;
    for (let i = 0; i < 3; i++) t = fitLine(fonts.bold, [L.size], rows[0].cap, MIN_SIZE_CAP, room - t.cap - DRIVE_GAP, '');
    if (t.cap >= MARK_MIN && t.cap >= 0.85 * s.cap) { s = t; inl = t.cap; }
    else notes.push({ id: 'BN-R46', text: `No room for the drive mark (${t.cap.toFixed(1)} mm); the text carries the drive.` });
  }
  if (s.over) notes.push({ id: 'BN-K03', hold: true, text: `${L.size} won't fit this size.` });
  const sBase = box.y + rows[0].base - (rows[0].cap - s.cap) / 2;
  out.push({ font: 'bold', text: s.text, cap: s.cap, base: sBase, dx: inl ? inl + DRIVE_GAP : 0 });

  // Plastic stays when the detail line is cut: material goes first, then the drive (BN-R107)
  const detailGroups = [...L.detail, L.form, kind === 'two' ? L.material : ''].filter(Boolean);
  const drops = [kind === 'two' && L.material, L.detail.length > 1 && L.detail[L.detail.length - 1]].filter(Boolean);
  if (kind !== 'one' && detailGroups.length) {
    const d = fitLine(fonts.regular, detailGroups, rows[1].cap, MIN_DETAIL_CAP, room, ' · ', drops);
    if (d.dropped) notes.push({ id: 'BN-K04', text: 'Detail shortened to fit.' });
    out.push({ font: 'regular', text: d.text, cap: d.cap, base: box.y + rows[1].base });
  }
  if (kind === 'three' && L.material) {
    const m = fitLine(fonts.regular, [L.material], rows[2].cap, MIN_DETAIL_CAP, room, '');
    out.push({ font: 'regular', text: m.text, cap: m.cap, base: box.y + rows[2].base });
  }
  const paths = out.map((o) => fonts[o.font].getPath(o.text, tx + (o.dx || 0), o.base, o.cap / CAP, { kerning: true }).toPathData(3));
  const slots = [];
  if (slot && stacked) {
    // Drive on top (seen from above), head profile below it (seen from the side): Drew, 2026-12-21
    if (K.drive) slots.push({ x: box.x, y: box.y, s: half, key: K.drive, small: half < MARK_MIN });
    if (leftKey) slots.push({ x: box.x, y: box.y + half + DRIVE_GAP, s: half, key: leftKey, small: half < MARK_MIN });
  } else if (slot) slots.push({ x: box.x, y: box.y, s: slot, key: leftKey });
  if (inl) slots.push({ x: tx, y: sBase - inl, s: inl, key: inlineKey, small: inl < MARK_MIN });
  // Which marks this label wanted and couldn't have, for the readout
  const wanted = !mark ? [] : kind === 'one' ? [K0.drive || K0.part] : [K0.head, K0.drive];
  const missing = wanted.filter((k) => k && !(have ? have.has(k) : true));
  return {
    kind, box, h, w, paths, notes, text: out, slots, keys: K, missing, art: Math.max(0, -r.art), bar: bar && { ...bar, y: Math.max(0, -r.art), h: h - 2 * Math.max(0, -r.art) },
    pt: out.map((o) => +(o.cap / CAP / PT).toFixed(1))
  };
}

// Coloured drive mark (BN-R105, BN-R106). Every drive mark is a disc with its recess cut out; the disc is its first subpath.
export const isDriveMark = (key) => Object.values(DRIVE_MARK).includes(key);
export const discPath = (d) => { const i = d.indexOf('Z'); return i < 0 ? d : d.slice(0, i + 1); };

// One label as SVG, in mm. Ground white, ink pure black (BN-R34, design x0.0.1).
export function labelSvg(L, { guides = false, slotNote = false, ground = '#fff', frame = false, markSvg = null, ink = '#000', barColour = null, disc = null } = {}) {
  const g = guides ? `<rect x="0" y="0" width="${L.w}" height="${L.h}" fill="none" stroke="#9aa0a6" stroke-width="0.08"/>`
    + `<rect x="${L.box.x}" y="${L.box.y}" width="${L.box.w}" height="${L.box.h}" fill="none" stroke="#C4944A" stroke-width="0.06" stroke-dasharray="0.4 0.3"/>` : '';
  // Where a mark will go: dashed gray, or dashed red when it is under 3 mm and left out (BN-R46)
  // markSvg (proof only) fills a slot with a sketch of its mark; a slot under 3 mm stays empty.
  // markSvg(key) gives the mark's baked path (label/marks.js), drawn in the ink (BN-R96)
  const drawn = (m) => markSvg && !m.small && markSvg(m.key);
  // disc (BN-R105, BN-R106): { fill, recess } colours a drive mark. Under the mark its disc is laid in the
  // recess colour, so the cut-out shows that colour and the rest of the disc takes fill. Head and part marks stay in ink.
  const one = (m) => {
    const d = markSvg(m.key), open = `<svg x="${m.x}" y="${m.y}" width="${m.s}" height="${m.s}" viewBox="0 0 24 24">`;
    if (!disc || !isDriveMark(m.key)) return `${open}<path d="${d}" fill="${ink}" fill-rule="evenodd"/></svg>`;
    return `${open}<path d="${discPath(d)}" fill="${disc.recess}"/><path d="${d}" fill="${disc.fill}" fill-rule="evenodd"/></svg>`;
  };
  const marks = markSvg ? L.slots.filter(drawn).map(one).join('') : '';
  const slot = slotNote ? L.slots.filter((m) => !drawn(m)).map((m) => `<rect x="${m.x}" y="${m.y}" width="${m.s}" height="${m.s}" fill="none" stroke="${m.small ? '#D0453A' : '#7a8088'}" stroke-width="0.1" stroke-dasharray="0.3 0.25"><title>${m.key}${m.small ? ' (under 3 mm, left out)' : ''}</title></rect>`).join('') : '';
  const fr = frame ? `<rect x="${L.box.x}" y="${L.box.y}" width="${L.box.w}" height="${L.box.h}" fill="none" stroke="${ink}" stroke-width="0.2"/>` : '';
  const bar = L.bar && barColour ? `<rect x="${L.bar.x}" y="${L.bar.y}" width="${L.bar.w}" height="${L.bar.h}" fill="${barColour}"/>` : '';
  // Colour sits on the art only: on Route A the Liene's white border shows round both ground and bar
  const a = L.art || 0, gr = a && ground !== '#fff' ? `<rect width="${L.w}" height="${L.h}" fill="#fff"/><rect x="${a}" y="${a}" width="${L.w - 2 * a}" height="${L.h - 2 * a}" fill="${ground}"/>` : `<rect width="${L.w}" height="${L.h}" fill="${ground}"/>`;
  return `${gr}${bar}${g}${slot}${marks}${fr}${L.paths.map((d) => `<path d="${d}" fill="${ink}"/>`).join('')}`;
}
