// Label colour, design x0.0.5 (draft for Drew). A colour rule picks a ground for each label; the ink follows
// the ground the same way File Ctrl does (FC-R105): black on a light ground, bare paper (white) on a dark one.
// Colour prints on the Liene and the PDF only. The D11 is black only, so its labels stay white.

// Wera's size colours, by hex key size. Used on bolts only ("same size, same colour"). Read by eye from Wera's own product photo of
// the 950/9 Hex-Plus Multicolour 1 set on 2026-12-21; the page text names no colours. Start colours only:
// check them against a real set and tune them with a test strip, as File Ctrl does.
export const WERA_HEX_KEY = {
  '1.5': { name: 'Light blue', hex: '#9CC3E6' },
  '2': { name: 'Teal', hex: '#2FB5AE' },
  '2.5': { name: 'Green', hex: '#8DC63F' },
  '3': { name: 'Pink', hex: '#E0559E' },
  '4': { name: 'Yellow', hex: '#F2C318' },
  '5': { name: 'Orange', hex: '#F08A24' },
  '6': { name: 'Red', hex: '#D7262E' },
  '8': { name: 'Purple', hex: '#8E3B97' },
  '10': { name: 'Blue', hex: '#2D63B0' }
};

// Wera's inch L-key colours, from a Wera picture of the 950 Hex-Plus Multicolour inch set Drew shared on 2026-12-21.
// 3/8 to 5/32 are printed on the keys; 1/8, 3/32 and 5/64 are too small to read and are taken from the order of
// Wera's 9-piece inch set. Start colours, read by eye.
export const WERA_HEX_KEY_INCH = {
  '5/64': { name: 'Light blue', hex: '#D6ECF5' },
  '3/32': { name: 'Lime', hex: '#B5D334' },
  '1/8': { name: 'Pink', hex: '#E0559E' },
  '5/32': { name: 'Yellow', hex: '#F7E425' },
  '3/16': { name: 'Orange', hex: '#F08A24' },
  '7/32': { name: 'Red', hex: '#D7262E' },
  '1/4': { name: 'Green', hex: '#2DB37E' },
  '5/16': { name: 'Magenta', hex: '#C42D8F' },
  '3/8': { name: 'Blue', hex: '#2D73C0' }
};
// The hex key for a socket cap screw of each inch thread (ASME B18.3), for inch bolts' size colour
export const SOCKET_CAP_KEY_INCH = { '#4': '3/32', '#10': '5/32', '1/4': '3/16', '5/16': '1/4', '3/8': '5/16', '1/2': '3/8' };

// The hex key that fits a socket cap screw of each metric thread (ISO 4762), so a part with no hex drive
// (nut, washer, insert, Phillips or 6-lobe screw) can still be coloured by its thread.
export const SOCKET_CAP_KEY = { M2: '1.5', 'M2.5': '2', M3: '2.5', M4: '3', M5: '4', M6: '5', M8: '6', M10: '8', M12: '10' };

// Wera's drive-profile colours, from Wera's Take it easy chart Drew shared on 2026-12-21 (screwdriver handle
// rings). Start values read by eye from that picture.
export const WERA_PROFILE = {
  'cross-ph': { name: 'Red', hex: '#E3261F', label: 'Phillips' },
  'cross-pz': { name: 'Dark grey', hex: '#3C3C3C', label: 'Pozidriv' },
  torx: { name: 'Green', hex: '#1BA97E', label: '6-lobe' },
  slot: { name: 'Yellow', hex: '#FFE000', label: 'Slotted' },
  hex: { name: 'Blue', hex: '#1565C0', label: 'Hex' }
};

// Size colours are parked: Drew chose drive type only, so labels stay simple. The tables above are kept for later.
export const SIZE_COLOURS = false;

export const RULES = {
  wera: { name: 'Wera', note: 'Screws take the colour of their drive (Phillips red, Pozidriv grey, 6-lobe green, slotted yellow, hex blue). Everything else stays white for now.' },
  white: { name: 'White', note: 'No colour.' }
};

// The ground for one label under a rule: { hex, name, why } or null for white
export function groundFor(b, rule) {
  if (!rule || rule === 'white') return null;
  const thread = b.thread?.system === 'metric' ? b.thread.size : null;
  if (b.kind === 'bolt' && SIZE_COLOURS) {         // size colours parked (Drew, 2026-12-21: type, not size)
    const k = thread && SOCKET_CAP_KEY[thread];
    if (k) return { ...WERA_HEX_KEY[k], why: `${thread} size` };
    const ik = b.thread?.system === 'unified' && SOCKET_CAP_KEY_INCH[b.thread.size];
    return ik && WERA_HEX_KEY_INCH[ik] ? { ...WERA_HEX_KEY_INCH[ik], why: `${b.thread.size} size` } : null;
  }
  if (b.kind === 'screw' || b.kind === 'set') {
    const p = WERA_PROFILE[b.drive];
    return p ? { name: p.name, hex: p.hex, why: `${p.label} drive` } : null;
  }
  return null;                                     // nuts, washers, inserts, standoffs: held, white
}

// Size bar (draft): the Wera colour whose number matches the thread, read as Drew put it ("an M3 hex that's
// Pink vertical with blue for the rest"): M3 takes the 3 colour. Note this is the thread's number, not the
// key that turns it (an M3 socket cap takes a 2.5 key, which is green).
// Inch threads sit on the same ladder (Drew, 2026-12-21: "they ladder with the others, same colours"): each takes
// the colour of the metric thread nearest its own major diameter, within 15 %, so #10 (4.83 mm) is orange with M5.
export const BAR_LADDER = ['2', '2.5', '3', '4', '5', '6', '8', '10'];
export const UNIFIED_MM = {
  '#0': 1.524, '#1': 1.854, '#2': 2.184, '#3': 2.515, '#4': 2.845, '#5': 3.175, '#6': 3.505, '#8': 4.166, '#10': 4.826, '#12': 5.486,
  '1/4': 6.35, '5/16': 7.938, '3/8': 9.525, '7/16': 11.113, '1/2': 12.7
};
// The metric rung for an inch thread, or null when none is near
export function rungForInch(size) {
  const d = UNIFIED_MM[size];
  if (!d) return null;
  let best = null;
  for (const r of BAR_LADDER) if (!best || Math.abs(+r - d) < Math.abs(+best - d)) best = r;
  return Math.abs(+best - d) / d <= 0.15 ? best : null;
}
// The inch thread named beside each rung in the legend: the common one on that rung
export const INCH_FOR_RUNG = { '2': '#2', '2.5': '#3', '3': '#4', '4': '#8', '5': '#10', '6': '1/4', '8': '5/16', '10': '3/8' };
export const inchName = (k) => (k?.startsWith('#') ? k : `${k}"`);
export function barFor(b) {
  const t = b.thread;
  if (t?.system === 'metric') { const c = WERA_HEX_KEY[t.size.replace(/^M/, '')]; return c ? { ...c, why: `${t.size}` } : null; }
  if (t?.system === 'unified') { const r = rungForInch(t.size); const c = r && WERA_HEX_KEY[r]; return c ? { ...c, why: `${inchName(t.size)}, as M${r}` } : null; }
  return null;
}

// Contrast (WCAG), as in File Ctrl's colour.js
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// Overrides (BN-R103). A label's colour is null (Auto: the list's rule), 'white', or a drive key from WERA_PROFILE;
// its bar is null (Auto: by thread), 'none', or a rung from BAR_LADDER. A choice holds whatever the rule or setting.
export const COLOUR_CHOICES = ['white', ...Object.keys(WERA_PROFILE)];
export const BAR_CHOICES = ['none', ...BAR_LADDER];
export const YOUR_CHOICE = 'your choice';
export function chosenGround(b) {
  if (b.colour === 'white') return { white: true };
  const p = WERA_PROFILE[b.colour];
  return p ? { name: p.name, hex: p.hex, why: YOUR_CHOICE, chosen: true } : null;
}
// The bar for a label: an override first, else by thread when the list's bar is on
export function barOf(b, auto = true) {
  if (b.bar === 'none') return null;
  const c = WERA_HEX_KEY[b.bar];
  if (c) return { ...c, why: YOUR_CHOICE, chosen: true };
  return auto ? barFor(b) : null;
}
// A friendly name read from a CSV cell: Auto, White, None, a colour name, a drive name, a thread (M3) or a rung
export function readColourChoice(v) {
  const t = String(v ?? '').trim().toLowerCase();
  if (!t || t === 'auto') return null;
  if (t === 'white') return 'white';
  for (const [k, p] of Object.entries(WERA_PROFILE)) if ([k, p.name.toLowerCase(), p.label.toLowerCase()].includes(t)) return k;
  return undefined;
}
export function readBarChoice(v) {
  const t = String(v ?? '').trim().toLowerCase().replace(/^m/, '');
  if (!t || t === 'auto') return null;
  if (t === 'none' || t === 'off') return 'none';
  if (WERA_HEX_KEY[t] && BAR_LADDER.includes(t)) return t;
  for (const r of BAR_LADDER) if (WERA_HEX_KEY[r].name.toLowerCase() === t) return r;
  return undefined;
}
export const colourChoiceName = (k) => (!k ? 'Auto' : k === 'white' ? 'White' : WERA_PROFILE[k]?.name || k);
export const barChoiceName = (k) => (!k ? 'Auto' : k === 'none' ? 'None' : WERA_HEX_KEY[k] ? `${WERA_HEX_KEY[k].name} (M${k})` : k);

// Ground and ink for a label: what labelSvg takes. An override wins over the rule; ink still follows the ground.
export function colourFor(b, rule) {
  const own = chosenGround(b);
  if (own?.white) return { ground: '#fff', ink: '#000', colour: null, chosen: true };
  const g = own || groundFor(b, rule);
  if (!g) return { ground: '#fff', ink: '#000', colour: null };
  const dark = contrast('#FFFFFF', g.hex) > contrast('#101010', g.hex);
  return { ground: g.hex, ink: dark ? '#FFFFFF' : '#000', colour: { ...g, ratio: contrast(dark ? '#FFFFFF' : '#101010', g.hex) }, chosen: !!g.chosen };
}
