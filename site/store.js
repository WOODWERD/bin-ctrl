// Browser storage (BN-R05, SPEC section 7). The labels, sizes and tests live under bin-ctrl.labels;
// this device's own settings under bin-ctrl.settings; the last synced copy under bin-ctrl.sync.
// The token is kept apart, under bin-ctrl.github, by app.js (BN-R82).
import { emptyDoc, readData, writeData } from './core.js';

// The parts (the hardware record, labels inside) stay under bin-ctrl.labels, so an x0.0.5 device's labels carry on.
export const KEYS = { labels: 'bin-ctrl.labels', settings: 'bin-ctrl.settings', sync: 'bin-ctrl.sync', github: 'bin-ctrl.github', uses: 'bin-ctrl.uses', proposals: 'bin-ctrl.proposals' };
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; } };

export function loadDoc() {
  const t = get(KEYS.labels);
  if (!t) return emptyDoc();
  const r = readData(t);
  return r.doc || emptyDoc();
}
export const saveDoc = (doc) => set(KEYS.labels, writeData(doc));

export const DEFAULT_SETTINGS = { colourRule: 'wera', sizeBar: true, route: 'liene', page: 'letter', onlyNew: true, density: 3, intro: true, marks: 'auto', sort: 'size', group: 'where', view: 'labels', invStarted: false, invGroup: 'where' };
export function loadSettings() { try { return { ...DEFAULT_SETTINGS, ...(JSON.parse(get(KEYS.settings)) || {}) }; } catch { return { ...DEFAULT_SETTINGS }; } }
export const saveSettings = (s) => set(KEYS.settings, JSON.stringify(s));

export function loadSync() { try { return JSON.parse(get(KEYS.sync)) || null; } catch { return null; } }
export const saveSync = (s) => set(KEYS.sync, s ? JSON.stringify(s) : null);

export function loadConn() { try { const o = JSON.parse(get(KEYS.github)); return o && o.repo && o.token ? o : null; } catch { return null; } }
export const saveConn = (o) => set(KEYS.github, o ? JSON.stringify(o) : null);

// The uses log and the skill's proposals, as last read or written here
const json = (k, d) => { try { return JSON.parse(get(k)) ?? d; } catch { return d; } };
export const loadUses = () => { const u = json(KEYS.uses, []); return Array.isArray(u) ? u : []; };
export const saveUses = (u) => set(KEYS.uses, JSON.stringify(u || []));
export const loadProposals = () => { const p = json(KEYS.proposals, []); return Array.isArray(p) ? p : []; };
export const saveProposals = (p) => set(KEYS.proposals, p?.length ? JSON.stringify(p) : null);
