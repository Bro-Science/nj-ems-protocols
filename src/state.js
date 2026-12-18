import { useCallback, useEffect, useState } from 'react';

// ---- Preferences, kept on the device --------------------------------------------------

const KEY = 'nj-ems-protocols';

const load = () => {
    try {
        return JSON.parse(localStorage.getItem(KEY)) || {};
    } catch {
        return {};
    }
};

const DEFAULTS = { level: null, theme: 'night', textScale: 1, pop: 'all', favorites: [], recents: [] };

let store = { ...DEFAULTS, ...load() };
const subs = new Set();
const save = (patch) => {
    store = { ...store, ...patch };
    try {
        localStorage.setItem(KEY, JSON.stringify(store));
    } catch {
        // Private browsing can refuse storage; the settings still apply for this visit.
    }
    subs.forEach(fn => fn(store));
};

export const usePrefs = () => {
    const [s, setS] = useState(store);
    useEffect(() => {
        subs.add(setS);
        return () => subs.delete(setS);
    }, []);
    const setLevel = useCallback((level) => save({ level }), []);
    const setTheme = useCallback((theme) => save({ theme }), []);
    const setTextScale = useCallback((textScale) => save({ textScale: Math.min(1.5, Math.max(0.85, textScale)) }), []);
    const setPop = useCallback((pop) => save({ pop }), []);
    const toggleFavorite = useCallback((id) => {
        const f = store.favorites.includes(id) ? store.favorites.filter(x => x !== id) : [...store.favorites, id];
        save({ favorites: f });
    }, []);
    const addRecent = useCallback((id) => {
        save({ recents: [id, ...store.recents.filter(x => x !== id)].slice(0, 12) });
    }, []);
    const clearRecents = useCallback(() => save({ recents: [] }), []);
    return { ...s, setLevel, setTheme, setTextScale, setPop, toggleFavorite, addRecent, clearRecents };
};

// ---- Hash routes ------------------------------------------------------------------------
//   #/                    protocols (browse and search)
//   #/p/<id>?b=<block>&q= a protocol, optionally scrolled to a block with words highlighted
//   #/meds, #/meds/<id>   medication finder
//   #/cards               quick reference cards
//   #/saved               favorites and recents
//   #/settings

const parse = () => {
    const raw = location.hash.replace(/^#/, '') || '/';
    const cut = raw.indexOf('?');
    const path = cut < 0 ? raw : raw.slice(0, cut);
    const params = new URLSearchParams(cut < 0 ? '' : raw.slice(cut + 1));
    const parts = path.split('/').filter(Boolean).map(s => {
        try { return decodeURIComponent(s); } catch { return s; }
    });
    if (parts[0] === 'p' && parts[1]) {
        return { name: 'protocol', id: parts.slice(1).join('/'), block: params.get('b'), q: params.get('q') || '', from: params.get('from') || 'home' };
    }
    if (parts[0] === 'meds' && parts[1]) return { name: 'med', id: parts[1] };
    if (['meds', 'cards', 'saved', 'settings'].includes(parts[0])) return { name: parts[0] };
    return { name: 'home' };
};

// Back goes back in history only if the reader got here from inside the guide;
// someone opening a shared link goes to the list instead.
let inAppNavigation = false;
window.addEventListener('hashchange', () => { inAppNavigation = true; });
export const cameFromApp = () => inAppNavigation;

export const useRoute = () => {
    const [route, setRoute] = useState(parse);
    useEffect(() => {
        const onHash = () => {
            setRoute(parse());
        };
        window.addEventListener('hashchange', onHash);
        return () => window.removeEventListener('hashchange', onHash);
    }, []);
    return route;
};

export const protocolHref = (id, { block, q, from } = {}) => {
    const params = new URLSearchParams();
    if (block != null) params.set('b', block);
    if (q) params.set('q', q);
    if (from && from !== 'home') params.set('from', from);
    const qs = params.toString();
    return `#/p/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`;
};

// The search box keeps its text when you open a protocol and come back.
let lastQuery = '';
try {
    lastQuery = sessionStorage.getItem(`${KEY}-q`) || '';
} catch {
    // storage blocked
}
export const getLastQuery = () => lastQuery;
export const setLastQuery = (q) => {
    lastQuery = q;
    try {
        sessionStorage.setItem(`${KEY}-q`, q);
    } catch {
        // ignore
    }
};
