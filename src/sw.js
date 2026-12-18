// Service worker for the NJ EMS protocols field guide, built by vite-plugin-pwa
// (Workbox, "injectManifest"). The build writes the precache list into
// self.__WB_MANIFEST with a content hash for every file, so each deploy that changes
// anything produces a new service worker, and phones never keep stale app files.
//
// Precached at install (small; works offline straight away):
//   the app shell (index.html, JS, CSS, icons, manifest) and the protocol data
//   (data/index.json and data/protocols.json, which holds every protocol's text).
// Cached when opened: data/p/<id>.json, one protocol's text, which opens faster than
//   waiting for protocols.json. Offline, the page reads a protocol it has never opened
//   from protocols.json instead (src/data.js).
// Not precached (large; cached when used, or all at once from Settings):
//   figures (fig/*.webp), the original PDF, and the original-pages viewer.

import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { CacheFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { clientsClaim } from 'workbox-core';
import { TEXT_CACHE, FIG_CACHE, PDF_CACHE, LAZY_CACHE, FONT_CACHE } from './cacheNames.js';

// The page asks a waiting update to take over when the reader taps "Reload".
self.addEventListener('message', (event) => {
    if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
clientsClaim();

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// On each new version: drop protocol files cached under the last one, so text always
// matches the precached protocols.json; and the first version's single cache.
self.addEventListener('activate', (event) => {
    event.waitUntil(Promise.all([caches.delete(TEXT_CACHE), caches.delete('nj-ems-protocols-v1')]));
});

const scope = new URL(self.registration.scope).pathname;
const local = (test) => ({ url }) => url.origin === self.location.origin && test(url.pathname);
const ok = [new CacheableResponsePlugin({ statuses: [200] })];
// Same-origin static files: match on the URL alone. A host's Vary header (e.g. Origin)
// would otherwise make a module import miss a copy saved by a plain fetch.
const byUrl = { ignoreVary: true };

// Any page in the guide opens the app (routes are in the #hash).
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

// One protocol's text: kept once opened, until the next version (see above).
registerRoute(
    local(p => p.startsWith(`${scope}data/p/`)),
    new CacheFirst({ cacheName: TEXT_CACHE, plugins: ok, matchOptions: byUrl, fetchOptions: { cache: 'no-cache' } }),
);

// Figures: cached the first time they are shown; refreshed in the background.
registerRoute(local(p => p.startsWith(`${scope}fig/`)), new StaleWhileRevalidate({ cacheName: FIG_CACHE, plugins: ok, matchOptions: byUrl }));

// The original PDF: its file name carries the protocol version, so a cached copy stays good.
registerRoute(local(p => p.endsWith('.pdf')), new CacheFirst({ cacheName: PDF_CACHE, plugins: ok, matchOptions: byUrl }));

// Build files left out of the precache (the original-pages viewer and pdf.js worker).
// Their names carry a content hash, so a cached copy stays good.
registerRoute(local(p => p.startsWith(`${scope}assets/`)), new CacheFirst({ cacheName: LAZY_CACHE, plugins: ok, matchOptions: byUrl }));

// Google Fonts (falls back to system fonts if never cached).
registerRoute(
    ({ url }) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com',
    new CacheFirst({ cacheName: FONT_CACHE, plugins: [new CacheableResponsePlugin({ statuses: [0, 200] })] }),
);
