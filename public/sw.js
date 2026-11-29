/* VideoForge service worker: offline app shell + cached ffmpeg core.
   Bump VERSION to invalidate caches on release. */
const VERSION = "v1";
const CACHE = `videoforge-${VERSION}`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  // Range requests (media) are never cached.
  if (req.headers.has("range")) return;
  const isNav = req.mode === "navigate";
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (isNav) {
        try {
          const res = await fetch(req);
          if (res.ok) cache.put("./", res.clone());
          return res;
        } catch {
          return (await cache.match("./")) || (await cache.match(req)) || Response.error();
        }
      }
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    })()
  );
});
