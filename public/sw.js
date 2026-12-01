// Offline support. Pages load network-first so new deploys appear right away;
// hashed build assets are immutable, so they are served cache-first.
// Prod and dev share one origin, so each channel touches only its own caches and paths.
const CACHE_PREFIX = '__CACHE_PREFIX__';
const CACHE_VERSION = `${CACHE_PREFIX}__BUILD_ID__`;
const EXCLUDED_SUBPATHS = __EXCLUDED_SUBPATHS__;
const OWNS_LEGACY_CACHES = __OWNS_LEGACY_CACHES__;
/** Cache names used before channels existed, such as `pbn-3300bdc`. */
const LEGACY_CACHE_PATTERN = /^pbn-[0-9a-z]+$/;

function isOwnCache(key) {
  return key.startsWith(CACHE_PREFIX) || (OWNS_LEGACY_CACHES && LEGACY_CACHE_PATTERN.test(key));
}
const SCOPE_PATH = new URL(self.registration.scope).pathname;
const APP_SHELL = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];
const ASSET_PATH = '/assets/';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => isOwnCache(key) && key !== CACHE_VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = (await cache.match(request)) || (await cache.match('./'));
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (EXCLUDED_SUBPATHS.some((subpath) => url.pathname.startsWith(SCOPE_PATH + subpath))) return;
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
  } else if (url.pathname.includes(ASSET_PATH)) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request));
  }
});
