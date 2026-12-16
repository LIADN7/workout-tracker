// Service worker for the Workout Tracker application shell.
//
// Purpose: after one successful online visit, the shell (HTML, JS, CSS, favicon) loads offline.
// Exercise illustrations are cached separately, so a failed or slow picture download can never
// block or break the installation of the shell.
// It does NOT cache workout data, credentials or API responses, and it never touches requests
// that are cross-origin, outside the app's base path, non-GET or carry an Authorization header.
//
// SW_CONFIG is prepended at build time by tools/serviceWorkerPlugin.ts:
//   { cacheVersion: string, base: string, precache: string[], mediaVersion: string, media: string[] }
// Cache names embed a hash of the files they hold, so a deployment gets a fresh cache exactly when
// those files changed, and outdated caches are deleted on activation.

const CACHE_PREFIX = 'workout-tracker-shell-';
const CACHE_NAME = CACHE_PREFIX + SW_CONFIG.cacheVersion;
const MEDIA_CACHE_PREFIX = 'workout-tracker-media-';
const MEDIA_CACHE_NAME = MEDIA_CACHE_PREFIX + SW_CONFIG.mediaVersion;
/** On a weak signal a request can hang for minutes; the cached app must not wait for it. */
const NAVIGATION_TIMEOUT_MS = 4000;
const SHELL_URL = SW_CONFIG.base + 'index.html';
const PRECACHED_PATHS = new Set(SW_CONFIG.precache);
const MEDIA_PATHS = new Set(SW_CONFIG.media);

const isOutdated = (name) =>
  (name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME) ||
  (name.startsWith(MEDIA_CACHE_PREFIX) && name !== MEDIA_CACHE_NAME);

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
          names.filter(isOutdated).map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// The page asks for this on every load, so an interrupted download is completed on a later visit.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'cache-exercise-images') event.waitUntil(cacheMissingMedia());
});

async function cacheMissingMedia() {
  const cache = await caches.open(MEDIA_CACHE_NAME);
  const cached = new Set((await cache.keys()).map((request) => new URL(request.url).pathname));
  const missing = SW_CONFIG.media.filter((path) => !cached.has(path));
  await Promise.allSettled(
    missing.map((path) => cache.add(new Request(path, { cache: 'reload' }))),
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('authorization')) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SW_CONFIG.base)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstShell(request));
  } else if (PRECACHED_PATHS.has(url.pathname)) {
    event.respondWith(cacheFirst(request));
  } else if (MEDIA_PATHS.has(url.pathname)) {
    event.respondWith(mediaCacheFirst(event, request));
  }
  // Anything else is left to the browser's default network handling.
});

// Online users get the latest HTML; the cached shell is used when the network fails, hangs or the
// host answers with an error.
// `no-cache` revalidates with the server instead of trusting a fresh HTTP-cache entry (GitHub Pages
// sends max-age=600), so a new deployment is picked up immediately when online.
async function networkFirstShell(request) {
  const network = fetch(request, { cache: 'no-cache' });
  const timeout = new Promise((resolve) => setTimeout(resolve, NAVIGATION_TIMEOUT_MS));
  const response = await Promise.race([network, timeout]).catch(() => undefined);
  // Anything below 500 is a real answer, including redirects, whose status is hidden as 0.
  if (response && response.status < 500) return response;
  // Without a cached shell there is nothing better than whatever the network ends with.
  return (await caches.match(SHELL_URL, { cacheName: CACHE_NAME })) ?? network;
}

// Built assets have content-hashed names, so the cached copy is always correct.
async function cacheFirst(request) {
  const cached = await caches.match(request, { cacheName: CACHE_NAME });
  return cached ?? fetch(request);
}

// Illustrations have stable names, but their cache name changes whenever any of them changes.
async function mediaCacheFirst(event, request) {
  const cached = await caches.match(request, { cacheName: MEDIA_CACHE_NAME });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const copy = response.clone();
    event.waitUntil(caches.open(MEDIA_CACHE_NAME).then((cache) => cache.put(request, copy)));
  }
  return response;
}
