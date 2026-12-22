// Offline copy of the app. Online always gets the newest files; the saved copy is only the fallback.
// All WOODWERD tools share one web address, so this clears only Bin Ctrl's own old copies.
const VERSION = 'bin-ctrl-x0.0.2-1';
const FILES = ['./', 'index.html', 'guide.html', 'tokens.css', 'styles.css', 'bin.css', 'chrome.js', 'app.js', 'core.js', 'store.js', 'github.js', 'sync.js', 'manifest.webmanifest',
  'label/label.js', 'label/colour.js', 'label/fonts.js', 'label/render.js', 'label/samples.js', 'label/testsheet.js', 'label/marks.js',
  'marks/icons/mark-drive-cross-ticks.svg', 'marks/icons/mark-drive-cross.svg', 'marks/icons/mark-drive-hex.svg', 'marks/icons/mark-drive-slot.svg', 'marks/icons/mark-drive-square.svg', 'marks/icons/mark-drive-star.svg', 'marks/icons/mark-head-button.svg', 'marks/icons/mark-head-flat.svg', 'marks/icons/mark-head-hex.svg', 'marks/icons/mark-head-pan.svg', 'marks/icons/mark-head-socket.svg', 'marks/icons/mark-part-insert.svg', 'marks/icons/mark-part-nut.svg', 'marks/icons/mark-part-standoff.svg', 'marks/icons/mark-part-washer.svg', 'marks/icons/mark-top-insert.svg', 'marks/icons/bolt.svg', 'marks/icons/nut-cap.svg', 'marks/icons/nut-hex.svg', 'marks/icons/nut-wing.svg', 'marks/icons/screw-machine.svg', 'marks/icons/screw-set.svg', 'marks/icons/screw-socket.svg', 'marks/icons/threaded-insert.svg', 'marks/icons/washer.svg',
  'export/sheet.js', 'export/pdf.js', 'export/d11.js', 'export/png.js',
  'vendor/opentype.mjs', 'vendor/pdf-lib.min.js', 'vendor/jszip.min.js', 'vendor/niimbluelib/niimbluelib.min.js', 'bin-ctrl-template.csv',
  'icon-192.png', 'icon-512.png', 'favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'fonts/InterTight-700.ttf', 'fonts/InterTight-400.ttf',
  'fonts/Inter-Regular.woff2', 'fonts/Inter-Medium.woff2', 'fonts/Inter-SemiBold.woff2', 'fonts/Inter-Bold.woff2',
  'fonts/jetbrains-mono-latin-400-normal.woff2', 'fonts/jetbrains-mono-latin-500-normal.woff2'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))  // past the HTTP cache, so a new version never stores old files
  .then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('bin-ctrl-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache: always ask the server (a 304 costs nothing), so a plain reload never runs older files from the browser's cache
  const req = e.request.mode === 'navigate' ? new Request(e.request.url, { cache: 'no-cache' }) : new Request(e.request, { cache: 'no-cache' });
  e.respondWith(fetch(req).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
