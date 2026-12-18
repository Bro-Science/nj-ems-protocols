// Service worker for the NJ EMS protocols field guide.
// Serves the guide from the phone's cache so it works with no signal. The page itself
// fills the cache after the first visit (see src/offline.js).

const CACHE = 'nj-ems-protocols-v1';
// The folder the site is served from ("/" normally).
const BASE = new URL(self.registration.scope).pathname;
const DATA = `${BASE}data/protocols.json`;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k.startsWith('nj-ems-protocols-') && k !== CACHE).map(k => caches.delete(k)));
        await self.clients.claim();
    })());
});

const putInCache = async (request, response) => {
    if (response && (response.ok || response.type === 'opaque')) {
        const cache = await caches.open(CACHE);
        await cache.put(request, response.clone());
    }
    return response;
};

// Fresh when online (so protocol updates arrive), cached copy when not.
const networkFirst = async (request, fallbackUrl) => {
    try {
        return await putInCache(fallbackUrl || request, await fetch(request));
    } catch {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(fallbackUrl || request, { ignoreSearch: true });
        if (hit) return hit;
        throw new Error('offline and not cached');
    }
};

const cacheFirst = async (request) => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    return putInCache(request, await fetch(request));
};

// Cached copy at once, refreshed in the background for next time.
const staleWhileRevalidate = async (request) => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request);
    const refresh = fetch(request).then(res => putInCache(request, res)).catch(() => hit);
    return hit || refresh;
};

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);

    if (url.origin !== self.location.origin) {
        if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
            event.respondWith(cacheFirst(request));
        }
        return;
    }
    if (request.mode === 'navigate') {
        if (url.pathname.startsWith(BASE)) {
            event.respondWith(networkFirst(request, BASE));
        }
        return;
    }
    if (url.pathname === DATA) {
        event.respondWith(networkFirst(request));
    } else if (url.pathname.startsWith(`${BASE}assets/`) || url.pathname.endsWith('.pdf')) {
        event.respondWith(cacheFirst(request));  // file names carry a content hash
    } else if (url.pathname.startsWith(BASE)) {
        event.respondWith(staleWhileRevalidate(request));
    }
});
