/* Offline support. This app shares its website with others, so it only ever clears its own saved copies.
    Bump VERSION whenever any app file changes, so phones fetch the new copy. */
var VERSION = 'mafia-v25';
var FILES = [
  './',
  'index.html',
  'styles.css',
  'js/storage.js',
  'js/narratives.js',
  'js/qr.js',
  'js/modes/classic.js',
  'js/app.js',
  'manifest.webmanifest',
  'fonts/playfair-display.woff2',
  'fonts/special-elite.woff2',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('mafia-') === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* Network first, so updates show up straight away; fall back to the saved copy when offline. */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return; // the room server is never cached
  e.respondWith(
    fetch(e.request).then(function (res) {
      var copy = res.clone();
      caches.open(VERSION).then(function (c) { c.put(e.request, copy); });
      return res;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true }).then(function (hit) { return hit || caches.match('index.html'); });
    })
  );
});
