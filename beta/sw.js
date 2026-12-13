// Sheba Scanner service worker: opens fast and works offline.
//  - app files (index.html, manifest, icons): network first, cached copy when offline
//  - pinned OCR engine + barcode reader files from cdn/fastly.jsdelivr.net (exact versions, never change): cache first
//  - the sheet data is NOT cached here (the app keeps its own copy with a timestamp)
// The same file serves the normal app and the beta at …/beta/ (its own scope, so it controls the beta pages).
// Each keeps its own app cache and only ever deletes its own old caches, so neither wipes the other's offline copy.
const BETA = /\/beta\/sw\.js$/.test(self.location.pathname);
const APP_PREFIX = BETA ? 'sheba-beta-app-' : 'sheba-app-';
const APP_CACHE = APP_PREFIX + 'v5';
const CDN_CACHE = 'sheba-cdn-v1';
const APP_FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP_CACHE).then(c => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(APP_PREFIX) && k !== APP_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/^(cdn|fastly)\.jsdelivr\.net$/.test(url.hostname) && /@\d+\.\d+\.\d+\//.test(url.pathname)) {
    e.respondWith(caches.open(CDN_CACHE).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());   // opaque: tesseract's importScripts
      return res;
    }));
    return;
  }
  if (!BETA && /\/beta\//.test(url.pathname)) return;   // the beta's own files: its own service worker handles them
  if (url.origin === self.location.origin) {
    // network first, but on a weak signal fall back to the cached copy after 3 s
    const fromCache = () => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html'));
    e.respondWith(new Promise(resolve => {
      let done = false;
      const finish = r => { if (!done && r) { done = true; resolve(r); } };
      const timer = setTimeout(() => fromCache().then(finish), 3000);
      // no-cache: always ask GitHub whether the file changed (a tiny check when it didn't), instead of reusing the
      // browser's own copy, which GitHub Pages allows for up to 10 minutes - so a new version shows on the next open
      fetch(req, { cache: 'no-cache' }).then(res => {
        clearTimeout(timer);
        if (res.ok) { const copy = res.clone(); caches.open(APP_CACHE).then(c => c.put(req, copy)); }
        finish(res);
      }).catch(() => { clearTimeout(timer); fromCache().then(r => finish(r || Response.error())); });
    }));
  }
});
