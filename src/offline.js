// Offline support.
//
// The service worker (src/sw.js) precaches the app and all protocol text on the first
// visit, about 0.25 MB compressed, so every protocol works with no signal.
// Figures and the original PDF (about 9 MB) are cached when first viewed, or all at
// once with "Download" in Settings. New versions are detected automatically and
// offered with a "Reload" banner.

import { registerSW } from 'virtual:pwa-register';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { FIG_BASE } from './data.js';
import { FIG_CACHE, PDF_CACHE, LAZY_CACHE } from './cacheNames.js';

export const PDF_WORKER_URL = workerUrl;
const BY_URL = { ignoreVary: true };  // as in src/sw.js
const PDF_VIEWER_BYTES = 1.8e6;  // pdf.js and its worker, roughly

let state = {
    core: 'idle',          // idle | ready | unsupported | error
    needRefresh: false,    // a new version is waiting
    extras: { state: 'unknown', done: 0, total: 0, failed: 0 },  // unknown | missing | partial | saving | ready
};
const subs = new Set();
const set = (patch) => {
    state = { ...state, ...patch };
    subs.forEach(fn => fn(state));
};
export const offlineState = () => state;
export const onOfflineState = (fn) => {
    subs.add(fn);
    return () => subs.delete(fn);
};

let updateSW = null;

export const registerOffline = () => {
    if (!('serviceWorker' in navigator) || !('caches' in window)) {
        set({ core: 'unsupported' });
        return;
    }
    if (navigator.serviceWorker.controller) set({ core: 'ready' });
    updateSW = registerSW({
        onNeedRefresh: () => set({ needRefresh: true }),
        onOfflineReady: () => set({ core: 'ready' }),
        onRegisterError: () => set({ core: 'error' }),
        onRegisteredSW: (_url, reg) => {
            if (!reg) return;
            // Look for a new version every hour, and whenever the guide is reopened.
            const check = () => {
                if (navigator.onLine && !reg.installing) reg.update().catch(() => {});
            };
            setInterval(check, 60 * 60 * 1000);
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') check();
            });
        },
    });
};

// Switch to the waiting version and reload.
export const applyUpdate = () => updateSW?.(true);

// ---- Figures and the original PDF -------------------------------------------------

const extraFiles = (index) => [
    ...Object.keys(Object.assign({}, ...index.protocols.map(p => p.figs || {})))
        .map(src => ({ url: FIG_BASE + src, cache: FIG_CACHE })),
    { url: index.pdf, cache: PDF_CACHE },
    { url: PDF_WORKER_URL, cache: LAZY_CACHE },
];

export const extrasSize = (index) => (index.extrasBytes || 0) + PDF_VIEWER_BYTES;

export const checkExtras = async (index) => {
    if (!('caches' in window)) return;
    const files = extraFiles(index);
    let have = 0;
    for (const f of files) {
        if (await (await caches.open(f.cache)).match(f.url, BY_URL)) have++;
    }
    const s = have === files.length ? 'ready' : have ? 'partial' : 'missing';
    if (state.extras.state !== 'saving') set({ extras: { state: s, done: have, total: files.length, failed: 0 } });
};

export const downloadExtras = async (index) => {
    if (!('caches' in window) || state.extras.state === 'saving') return;
    const files = extraFiles(index);
    let done = 0;
    let failed = 0;
    set({ extras: { state: 'saving', done, total: files.length + 1, failed } });
    for (const f of files) {
        try {
            const cache = await caches.open(f.cache);
            if (!(await cache.match(f.url, BY_URL))) {
                const res = await fetch(f.url);
                if (res.ok) await cache.put(f.url, res);
                else failed++;
            }
        } catch {
            failed++;
        }
        set({ extras: { ...state.extras, done: ++done, failed } });
    }
    // The original-pages viewer is its own build file; load it, then keep it.
    try {
        await import('./PageViewer.jsx');
        const cache = await caches.open(LAZY_CACHE);
        const chunks = performance.getEntriesByType('resource').map(e => e.name).filter(n => /\/PageViewer-[^/]+\.js$/.test(n));
        for (const url of chunks) {
            if (!(await cache.match(url, BY_URL))) await cache.add(url);
        }
    } catch {
        failed++;
    }
    set({ extras: { state: failed ? 'partial' : 'ready', done: ++done, total: files.length + 1, failed } });
};

export const removeExtras = async (index) => {
    if (!('caches' in window)) return;
    await Promise.all([FIG_CACHE, PDF_CACHE, LAZY_CACHE].map(name => caches.delete(name)));
    await checkExtras(index);
};
