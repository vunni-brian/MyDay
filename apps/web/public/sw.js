/*
 * MyDay service worker.
 * - App shell (HTML, JS, CSS, icons): stale-while-revalidate so the app opens
 *   offline after the first visit.
 * - Google Fonts: cache-first.
 * - NEVER caches Supabase API responses (all /rest/, /auth/, /functions/
 *   and /storage/ traffic goes straight to the network and is not stored),
 *   so private records never land in a public cache.
 */
const CACHE = 'myday-v2';
const FONT_CACHE = 'myday-fonts-v1';
const APP_CACHE_PATTERNS = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/logo.png', '/logo-192.png', '/logo-512.png', '/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(APP_CACHE_PATTERNS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE && k !== FONT_CACHE).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isPrivateApi(url) {
  return (
    url.pathname.includes('/rest/v1/') ||
    url.pathname.includes('/auth/v1/') ||
    url.pathname.includes('/functions/v1/') ||
    url.pathname.includes('/storage/v1/') ||
    url.pathname.includes('/realtime/v1/')
  );
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (event.request.method !== 'GET') return;
  if (isPrivateApi(url)) return; // never cache authenticated data

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const hit = await cache.match(event.request);
        if (hit) return hit;
        const res = await fetch(event.request);
        if (res.ok) cache.put(event.request, res.clone());
        return res;
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Stale-while-revalidate for the app shell and assets.
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(event.request, { ignoreSearch: true });
      const network = fetch(event.request)
        .then((res) => {
          if (res.ok) cache.put(event.request, res.clone());
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
