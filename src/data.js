// Loading the NJ EMS protocols (built by scripts/build_protocols.py).
//
// Start-up reads only data/index.json (the protocol list, ~18 KB). A protocol's text
// (data/p/<id>.json) is read when it is opened. Search and the medication finder run
// in a Web Worker that reads the full text (data/protocols.json) in the background,
// so the big parse never blocks the screen.

import { prepareProtocol } from './model.js';

// Where the site is served from: "/" unless built with --base (see README).
export const BASE = import.meta.env.BASE_URL;
export const INDEX_URL = `${BASE}data/index.json`;
export const FULL_URL = `${BASE}data/protocols.json`;
export const FIG_BASE = `${BASE}fig/`;
const protocolUrl = (id) => `${BASE}data/p/${encodeURIComponent(id)}.json`;

const getJson = async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return res.json();
};

export const loadIndex = async () => {
    const doc = await getJson(INDEX_URL);
    const protocols = doc.protocols.map((p, order) => ({ ...p, order }));
    return { ...doc, pdf: BASE + doc.pdf, protocols, byId: Object.fromEntries(protocols.map(p => [p.id, p])) };
};

const protocolCache = new Map();
export const loadProtocol = (id) => {
    if (!protocolCache.has(id)) {
        // Its own small file; failing that (offline, never opened), the full text in the worker.
        const job = getJson(protocolUrl(id)).then(prepareProtocol, () => ask('protocol', { id }));
        job.catch(() => protocolCache.delete(id));
        protocolCache.set(id, job);
    }
    return protocolCache.get(id);
};

// ---- Full-text worker ------------------------------------------------------------

let worker = null;
let seq = 0;
const pending = new Map();
let status = 'idle';  // idle | loading | ready | error
const statusSubs = new Set();
const setStatus = (s) => {
    status = s;
    statusSubs.forEach(fn => fn(s));
};
export const textStatus = () => status;
export const onTextStatus = (fn) => {
    statusSubs.add(fn);
    return () => statusSubs.delete(fn);
};

const call = (type, args = {}) => new Promise((resolve, reject) => {
    if (!worker) {
        worker = new Worker(new URL('./search.worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }) => {
            const job = pending.get(data.id);
            if (!job) return;
            pending.delete(data.id);
            if (data.error) job.reject(new Error(data.error));
            else job.resolve(data.result);
        };
    }
    const id = ++seq;
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, type, args });
});

// Starts reading the full text in the worker. Safe to call more than once.
export const loadFullText = () => {
    if (status === 'loading' || status === 'ready') return;
    setStatus('loading');
    call('load', { url: FULL_URL }).then(() => setStatus('ready'), () => setStatus('error'));
};

// Each query starts the full-text load if it hasn't started, then waits for it.
const ask = (type, args) => {
    loadFullText();
    return call(type, args);
};

export const fullText = {
    search: (q, opts) => ask('search', { q, opts }),
    medications: (opts) => ask('medications', { opts }),
    medicationLines: (medId, opts) => ask('medicationLines', { medId, opts }),
};
