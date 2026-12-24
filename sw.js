// RosterHelper service worker: network-first for pages (updates land the
// moment you're online), cache fallback for offline classrooms.
const CACHE = "rosterhelper-v2";
const CORE = ["/", "/app/", "/privacy.html", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/vendor/count.js", "/vendor/xlsx.full.min.js", "/vendor/pdf.min.js", "/vendor/pdf.worker.min.js"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("rosterhelper-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(e.request).then(hit => hit ||
          (e.request.mode === "navigate" ? caches.match(url.pathname.startsWith("/app") ? "/app/" : "/") : undefined))
      )
  );
});
