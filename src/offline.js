// Offline support: a service worker serves the guide from the phone's cache, and the
// page saves every file it needs (app, protocols, figures, the original PDF) after the
// first visit, so the guide works with no signal.

import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { BASE, DATA_URL, FIG_BASE } from './data.js';

export const CACHE = 'nj-ems-protocols-v1';
export const PDF_WORKER_URL = workerUrl;

let status = { state: 'idle', done: 0, total: 0 };
const listeners = new Set();
const set = (s) => {
    status = { ...status, ...s };
    listeners.forEach(fn => fn(status));
};
export const offlineStatus = () => status;
export const onOfflineStatus = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
};

export const registerOffline = () => {
    if (!('serviceWorker' in navigator) || !('caches' in window)) return;
    if (location.hostname === 'localhost' && import.meta.env.DEV) return;
    window.addEventListener('load', async () => {
        try {
            await navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE });
            await navigator.serviceWorker.ready;
            await saveForOffline();
        } catch (err) {
            set({ state: 'error', error: String(err) });
        }
    });
};

export const saveForOffline = async () => {
    if (!('caches' in window)) return;
    set({ state: 'saving', done: 0, total: 0 });
    const cache = await caches.open(CACHE);
    const doc = await (await fetch(DATA_URL, { cache: 'no-cache' })).json();
    const figs = doc.protocols.flatMap(p => p.blocks.filter(b => b.t === 'fig').map(b => FIG_BASE + b.src));
    const assets = [
        ...document.querySelectorAll('script[src], link[rel="stylesheet"][href], link[rel="modulepreload"][href]'),
    ].map(el => el.src || el.href).filter(u => u.startsWith(location.origin));
    const urls = [...new Set([
        BASE, DATA_URL, `${BASE}manifest.webmanifest`, `${BASE}icon-192.png`,
        ...assets, PDF_WORKER_URL, ...figs, BASE + doc.pdf,
    ])];
    set({ total: urls.length + 1 });
    let done = 0;
    let failed = 0;
    for (const url of urls) {
        try {
            if (url === DATA_URL || !(await cache.match(url))) {
                const res = await fetch(url, { cache: url === DATA_URL ? 'no-cache' : 'default' });
                if (res.ok) await cache.put(url, res);
                else failed++;
            }
        } catch {
            failed++;
        }
        set({ done: ++done });
    }
    // The "Original pages" viewer is loaded on demand; load it now so it is cached too.
    try {
        await import('./PageViewer.jsx');
    } catch {
        failed++;
    }
    set({ done: ++done, state: failed ? 'partial' : 'ready', failed, version: doc.version });
};
