// NIIMBOT D11 (BN-R74 to BN-R79, BN-R102). Labels render at 203 dpi, pure black and white, on the 12 mm print band
// of a 15 × 30 roll: 240 × 96 dots, the plain 12 mm layout across the whole band, centred on the sticker (bandTop 1.5).
import { D11 } from '../label/label.js';
import { labelFile } from '../label/render.js';
import { svgToCanvas } from './png.js';

export const DOTS = { w: D11.roll.w * D11.dpmm, h: D11.band * D11.dpmm };   // 240 × 96

// Pure: threshold RGBA pixels to black or white, no grays (BN-R76, BN-A73). Returns the same array.
export function oneBit(data, cut = 128) {
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255, lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * a + 255 * (1 - a);
    const v = lum < cut ? 0 : 255;
    data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
  return data;
}

// One label as a 1-bit canvas of the band (browser). Anti-aliasing is removed by the threshold.
export async function d11Canvas(prep) {
  const c = await svgToCanvas(labelFile(prep), DOTS.w, DOTS.h);
  const x = c.getContext('2d'), img = x.getImageData(0, 0, c.width, c.height);
  oneBit(img.data); x.putImageData(img, 0, 0);
  return c;
}
// The whole 15 × 30 sticker with the band in place, for the preview
export function stickerPreview(band) {
  const c = document.createElement('canvas'); c.width = D11.roll.w * D11.dpmm; c.height = D11.roll.h * D11.dpmm;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(band, 0, Math.round(D11.bandTop * D11.dpmm));
  return c;
}
export const d11Name = (i, n, l) => `BinCtrl_D11_${String(i + 1).padStart(String(n).length, '0')}.png`;

// ---------- the printer, through niimbluelib 0.50.1 (MIT, MultiMote / the NiimBlue project), vendored and pinned (BN-R74) ----------
// vendor/niimbluelib/niimbluelib.min.js is the package's own UMD build, unchanged but for its source map comment.
// It defines one global, niimbluelib, and talks only to the printer the browser pairs with.
export const LIB_PATH = 'vendor/niimbluelib/niimbluelib.min.js';
export const NO_ANSWER = 'This printer didn\'t answer as expected. Use Save D11 images and the NIIMBOT app.';
export const bluetooth = () => typeof navigator !== 'undefined' && !!navigator.bluetooth;

let lib = null;
export function loadLib() {
  if (lib) return lib;
  lib = new Promise((ok) => {
    if (globalThis.niimbluelib) return ok(globalThis.niimbluelib);
    const s = document.createElement('script'); s.src = LIB_PATH;
    s.onload = () => ok(globalThis.niimbluelib || null);
    s.onerror = () => { lib = null; ok(null); };
    document.head.append(s);
  });
  return lib;
}

// NIIMBOT's print service. The library finds printers by model name; a printer renamed in the NIIMBOT app
// (WOODWERD-D11, say) only shows when every device is listed, and this service must be asked for by hand.
const NIIM_SERVICE = 'e7810a71-73ae-499d-8c15-faa9aef0c3f2';

// Connect: the browser asks to pair (BN-R75). any: list every nearby device, for a renamed printer.
// The model is read from the printer itself once connected, so a renamed D11 is still known as a D11.
// Returns { client, info } or { error, text }
// serial: a printer paired in the computer's own Bluetooth settings (PIN 0000) shows as a serial port; Chrome's
// Web Serial talks to it. Some Macs see the D11 only this way (classic Bluetooth, serial service 1101).
export const serial = () => typeof navigator !== 'undefined' && !!navigator.serial;
export async function connect({ any = false, viaSerial = false } = {}) {
  const L = await loadLib();
  if (!L) return { error: 'missing', text: 'The D11 printer library didn\'t load, so Bin Ctrl can\'t talk to the printer. Use Save D11 images and the NIIMBOT app.' };
  let client;
  try {
    client = viaSerial ? new L.NiimbotSerialClient() : new L.NiimbotBluetoothClient();
    if (viaSerial) await client.connect();
    else if (any) {
      const device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [NIIM_SERVICE] });
      await client.connect({ authorizedDevice: device });
    } else await client.connect();
  } catch (e) {
    if (e?.name === 'NotFoundError') return { error: 'cancelled', text: 'No printer was chosen.' };
    return { error: 'answer', text: NO_ANSWER, detail: `${viaSerial ? 'Serial' : 'Bluetooth'}: ${e?.name || 'Error'}: ${e?.message || e}` };
  }
  const meta = client.getModelMetadata?.(), task = client.getPrintTaskType?.();
  // Only a printer the library knows, with a print task for it, is used; anything else is BN-R79
  if (!meta || !task) {
    const pi = client.getPrinterInfo?.() || {};
    try { await client.disconnect(); } catch { /* already gone */ }
    return { error: 'answer', text: NO_ANSWER, detail: `${viaSerial ? 'Serial' : 'Bluetooth'}: connected, but ${!meta ? `the printer's model (id ${pi.modelId ?? 'not reported'}) isn't one the library knows` : 'the library has no print task for this model'}.` };
  }
  const pi = client.getPrinterInfo?.() || {};
  const info = { name: meta.model, battery: pi.batteryPercents ?? null, roll: null, densityMin: meta.densityMin ?? 1, densityMax: meta.densityMax ?? 3 };
  try { const r = await client.abstraction.rfidInfo(); if (r?.tagPresent) info.roll = { left: r.allPaper != null && r.usedPaper != null ? r.allPaper - r.usedPaper : null, barCode: r.barCode || '' }; } catch { /* not reported */ }
  return { client, info };
}

// Print one job per label, in order, with a count and Stop (BN-R77). Any surprise stops with NO_ANSWER (BN-R79).
export async function printAll(client, canvases, { density = 3, onDone = () => {}, stopped = () => false } = {}) {
  const L = await loadLib();
  const meta = client?.getModelMetadata?.(), taskType = client?.getPrintTaskType?.();
  if (!L || !meta || !taskType) return { error: NO_ANSWER, done: 0 };
  const dens = Math.min(Math.max(density, meta.densityMin ?? 1), meta.densityMax ?? 3);
  let done = 0;
  try {
    for (const c of canvases) {
      if (stopped()) return { stopped: true, done };
      // The canvas is 240 × 96, along the roll; "left" turns it to run 96 dots across the head
      const encoded = L.ImageEncoder.encodeCanvas(c, L.PageColorType?.SingleColor ?? 0, meta.printDirection);
      const job = client.abstraction.newPrintTask(taskType, { totalPages: 1, density: dens, labelType: L.LabelType?.WithGaps ?? 1 });
      try {
        await job.printInit(); await job.printPage(encoded, 1); await job.waitForFinished();
      } finally { await job.printEnd(); }
      done++; onDone(done);
    }
    return { done };
  } catch { return { error: NO_ANSWER, done }; }
}

export async function disconnect(client) { try { await client?.disconnect(); } catch { /* already gone */ } }
