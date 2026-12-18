// Search and the medication finder, off the main thread. Reads the full protocol text
// once (data/protocols.json) and answers queries from the page (src/data.js).

import { prepareProtocol, search, medicationIndex, medicationLines, MEDICATIONS, medId } from './model.js';

let protocols = null;
let loading = null;

const load = (url) => {
    if (!loading) {
        loading = fetch(url)
            .then(res => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.json();
            })
            .then(doc => {
                protocols = doc.protocols.map((p, order) => ({ ...prepareProtocol(p), order }));
            });
        loading.catch(() => { loading = null; });
    }
    return loading;
};

const handlers = {
    load: ({ url }) => load(url).then(() => true),
    search: ({ q, opts }) => search(protocols, q, opts),
    protocol: ({ id }) => {
        const p = protocols.find(x => x.id === id);
        if (!p) throw new Error(`No protocol ${id}`);
        return p;
    },
    medications: ({ opts }) => medicationIndex(protocols, opts),
    medicationLines: ({ medId: id, opts }) => {
        const med = MEDICATIONS.find(m => medId(m.name) === id);
        return med ? medicationLines(protocols, med, opts) : [];
    },
};

self.onmessage = async ({ data }) => {
    const { id, type, args } = data;
    try {
        if (type !== 'load' && !protocols) await loading;
        if (type !== 'load' && !protocols) throw new Error('Protocol text not loaded');
        self.postMessage({ id, result: await handlers[type](args) });
    } catch (err) {
        self.postMessage({ id, error: String(err?.message || err) });
    }
};
