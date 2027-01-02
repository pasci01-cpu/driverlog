const CACHE_NAME = "driverslog-v25";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=x540-16",
  "./app.js?v=x540-16",
  "./data.js?v=x540-16",
  "./manifest.webmanifest?v=x540",
  "./icons/favicon-32.png?v=x540",
  "./icons/header-hero.png?v=x540",
  "./icons/glc-side.png?v=x540-15",
  "./icons/icon-header.png?v=x540",
  "./icons/icon-180.png?v=x540",
  "./icons/icon-192.png?v=x540",
  "./icons/icon-512.png?v=x540"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
