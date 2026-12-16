// Service worker for the Workout Tracker application shell.
//
// Purpose: after one successful online visit, the shell (HTML, JS, CSS, favicon) loads offline.
// It does NOT cache workout data, credentials or API responses, and it never touches requests
// that are cross-origin, outside the app's base path, non-GET or carry an Authorization header.
//
// SW_CONFIG is prepended at build time by tools/serviceWorkerPlugin.ts:
//   { cacheVersion: string, base: string, precache: string[] }
// The cache name embeds a hash of every shipped file, so each deployment gets a fresh cache and
// the previous one is deleted on activation.

const CACHE_PREFIX = 'workout-tracker-shell-';
const CACHE_NAME = CACHE_PREFIX + SW_CONFIG.cacheVersion;
const SHELL_URL = SW_CONFIG.base + 'index.html';
const PRECACHED_PATHS = new Set(SW_CONFIG.precache);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      // `reload` bypasses the HTTP cache so the new cache never holds stale copies.
      .then((cache) =>
        cache.addAll(SW_CONFIG.precache.map((path) => new Request(path, { cache: 'reload' }))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          // Only delete this app's own old caches; other projects on the same origin are untouched.
          names
            .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('authorization')) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SW_CONFIG.base)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstShell(request));
  } else if (PRECACHED_PATHS.has(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
  // Anything else is left to the browser's default network handling.
});

// Online users always get the latest HTML; offline users get the cached shell.
// `no-cache` revalidates with the server instead of trusting a fresh HTTP-cache entry (GitHub Pages
// sends max-age=600), so a new deployment is picked up immediately when online.
async function networkFirstShell(request) {
  try {
    return await fetch(request, { cache: 'no-cache' });
  } catch (error) {
    const cached = await caches.match(SHELL_URL, { cacheName: CACHE_NAME });
    if (cached) return cached;
    throw error;
  }
}

// Built assets have content-hashed names, so the cached copy is always correct.
async function cacheFirst(request) {
  const cached = await caches.match(request, { cacheName: CACHE_NAME });
  return cached ?? fetch(request);
}
