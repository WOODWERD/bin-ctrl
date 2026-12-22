// One label made ready for a route: its layout, ground, ink and size bar (BN-R94 to BN-R102).
import { layout, labelSvg, BAR_W } from './label.js';
import { colourFor, barOf, WERA_PROFILE } from './colour.js';

export const sizeOf = (sizes, key) => { const s = sizes.find((x) => x.key === String(key)) || sizes[0]; return { h: s.height, w: s.width, key: s.key }; };

// settings: { colourRule, sizeBar }. The D11 is black only: no colour and no bar (BN-R98, BN-R101).
export function prepare(fonts, l, sizes, route, settings = {}) {
  const size = sizeOf(sizes, l.size);
  const mono = route === 'D11';
  // Overrides (BN-R103) are the label's own and hold through a rule change; the D11 ignores both.
  const c = !mono ? colourFor(l, settings.colourRule || 'wera') : { ground: '#fff', ink: '#000', colour: null, chosen: false };
  const bar = !mono ? barOf(l, settings.sizeBar !== false) : null;
  // Marks (BN-R40 to BN-R46): the size's setting (Head and drive or None; an old Part icon setting reads as Head and drive), unless the label turns
  // its own off. settings.marks is the loaded map of baked paths; without it nothing is drawn.
  const markMap = settings.marks || null, setting = sizes.find((s) => s.key === size.key)?.mark || 'auto';
  const useMarks = !!markMap && setting !== 'off' && l.mark !== 'off';
  const L = layout(fonts, l, size, route, { bar: !!bar, mark: useMarks, have: markMap ? new Set(Object.keys(markMap)) : new Set() });
  // The drive mark (BN-R105, BN-R106). On a white ground the disc takes its Wera drive colour and the recess is paper
  // white. On a coloured ground, the list's rule or the label's own Colour, the disc is paper white and the recess takes
  // the drive colour. Square has no Wera colour: all ink on white, a white disc with a black recess on colour.
  // The D11 prints it black.
  const prof = !mono && WERA_PROFILE[l.drive];
  const disc = mono ? null : c.ground !== '#fff' ? { fill: '#fff', recess: prof ? prof.hex : '#000' } : prof ? { fill: prof.hex, recess: '#fff' } : null;
  const drawn = useMarks ? L.slots.filter((m) => !m.small && markMap[m.key]).map((m) => m.key) : [];
  return { L, size, ground: c.ground, ink: c.ink, colour: c.colour, chosen: !mono && !!c.chosen, bar, disc, marks: useMarks ? markMap : null, drawn, missing: L.missing, setting };
}

// The label as a standalone SVG in mm, for the list, the proof and the D11 images
export function labelFile(p, { guides = false, width = null, height = null, cls = '' } = {}) {
  const { L } = p;
  const dims = `${width ? ` width="${width}"` : ''}${height ? ` height="${height}"` : ''}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.w} ${L.h}"${dims}${cls ? ` class="${cls}"` : ''}>${labelSvg(L, { guides, ground: p.ground, ink: p.ink, markSvg: p.marks ? (k) => p.marks[k] : null, barColour: p.bar?.hex, disc: p.disc })}</svg>`;
}

// The label's art for a Liene sheet or PDF cell, drawn at the finished origin, with colour bleeding
// `bleed` mm past the cut on every side (Route B art is finished + 1, BN-R56, BN-R98)
export function labelArt(p, bleed = 0) {
  const { L } = p, b = bleed;
  const ground = `<rect x="${-b}" y="${-b}" width="${L.w + 2 * b}" height="${L.h + 2 * b}" fill="${p.ground}"/>`;
  const bar = p.bar && L.bar ? `<rect x="${-b}" y="${-b}" width="${L.bar.x + BAR_W + b}" height="${L.h + 2 * b}" fill="${p.bar.hex}"/>` : '';
  return ground + bar + labelSvg({ ...L, bar: null }, { ground: 'none', ink: p.ink, markSvg: p.marks ? (k) => p.marks[k] : null, disc: p.disc });
}
