import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, Clock } from 'lucide-react';
import { titleSearch, matchesPop, visibleFor, parseQuery, highlightRe, highlightHtml } from './model.js';
import { fullText, textStatus, onTextStatus } from './data.js';
import { getLastQuery, setLastQuery, protocolHref } from './state.js';
import { ScreenHeader, PopFilter, ProtocolRow, Panel, PopBadge } from './ui.jsx';

const SECTION_ORDER = ['R0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'R'];

const Snippet = ({ b, re, href }) => (
    <a href={href} className="block mt-1.5 text-sm text-muted leading-snug line-clamp-3 hover:text-fg">
        <span dangerouslySetInnerHTML={{ __html: highlightHtml(b.t === 'fig' ? `Figure: ${b.plain}` : (b.html ?? b.text ?? ''), re) }} />
    </a>
);

const HomeScreen = ({ data, prefs }) => {
    const [q, setQ] = useState(getLastQuery);
    const inputRef = useRef(null);
    const level = prefs.level;
    const pop = prefs.pop;

    const update = (v) => {
        setQ(v);
        setLastQuery(v);
    };

    // Full-text results come from the search worker. Until they arrive (or if the text
    // could not be loaded), titles are searched from the index.
    const [status, setStatus] = useState(textStatus);
    useEffect(() => onTextStatus(setStatus), []);
    const key = `${q.trim()}|${level}|${pop}|${status}`;
    const [full, setFull] = useState({ key: null, results: null });
    useEffect(() => {
        if (!q.trim() || status === 'error') return undefined;
        let alive = true;
        fullText.search(q, { level, pop })
            .then(results => alive && setFull({ key, results }))
            .catch(() => {});
        return () => { alive = false; };
    }, [key, q, level, pop, status]);
    const titleOnly = useMemo(() => (q.trim() ? titleSearch(data.protocols, q, { level, pop }) : null), [data, q, level, pop]);
    const partial = !!q.trim() && full.key !== key;
    const results = !q.trim() ? null
        : (partial ? titleOnly : full.results).map(r => ({ ...r, p: data.byId[r.id] })).filter(r => r.p);
    const re = useMemo(() => highlightRe(parseQuery(q)), [q]);

    const sections = useMemo(() => {
        const groups = {};
        for (const p of data.protocols) {
            if (!visibleFor(p, level) || !matchesPop(p, pop)) continue;
            const key = p.number ? p.section : (p.id === 'legend' || p.id === 'preface' ? 'R0' : 'R');
            (groups[key] ||= []).push(p);
        }
        return SECTION_ORDER.filter(k => groups[k]).map(k => ({
            key: k,
            title: k === 'R0' ? 'About these protocols' : (k === 'R' ? 'Reference' : `${k} · ${data.sections[k]}`),
            items: groups[k],
        }));
    }, [data, level, pop]);

    const recents = prefs.recents.map(id => data.byId[id]).filter(p => p && visibleFor(p, level)).slice(0, 5);

    return (
        <>
            <ScreenHeader title="NJ EMS Protocols" subtitle={`Clinical Practice Protocols & Guidelines ${data.version}`} prefs={prefs}>
                <form role="search" onSubmit={e => { e.preventDefault(); inputRef.current?.blur(); }} className="relative">
                    <Search className="w-5 h-5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="search"
                        value={q}
                        onChange={e => update(e.target.value)}
                        placeholder="Search: chest pain, epi, seizure peds…"
                        aria-label="Search the protocols"
                        enterKeyHint="search"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        className="w-full bg-panel border border-line-strong rounded-xl pl-10 pr-10 py-3 text-fg placeholder:text-muted/70 focus:outline-none focus:border-teal focus:ring-1 focus:ring-teal [&::-webkit-search-cancel-button]:hidden"
                    />
                    {q && (
                        <button type="button" onClick={() => { update(''); inputRef.current?.focus(); }} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-muted hover:text-fg focus-ring rounded-lg">
                            <X className="w-5 h-5" />
                        </button>
                    )}
                </form>
                <div className="mt-3"><PopFilter prefs={prefs} /></div>
            </ScreenHeader>

            <div className="max-w-3xl mx-auto px-4 py-4 space-y-5">
                {results ? (
                    <section aria-live="polite">
                        <h2 className="text-sm font-semibold text-muted mb-2">
                            {results.length ? `${results.length} protocol${results.length === 1 ? '' : 's'}` : (partial ? 'No title matches' : 'No matches')}
                            {prefs.level === 'emt' && ' · EMT steps only'}
                            {partial && (status === 'error' ? ' · titles only (full text unavailable offline until loaded once)' : ' · titles only, full text loading…')}
                        </h2>
                        {results.length === 0 && !partial && (
                            <p className="text-muted text-sm">
                                Try fewer words, a drug's generic name, or {prefs.pop !== 'all' ? 'All patients' : 'a different spelling'}.
                                {prefs.level === 'emt' && ' Paramedic steps are hidden in EMT mode.'}
                            </p>
                        )}
                        {results.length > 0 && (
                            <Panel>
                                <ul className="divide-y divide-line">
                                    {results.slice(0, 40).map(({ p, snippets }) => (
                                        <li key={p.id} className="px-4 py-3">
                                            <a href={protocolHref(p.id, { q, block: snippets[0]?.i })} className="flex items-baseline gap-3 focus-ring rounded">
                                                <span className="font-mono text-xs text-teal w-12 shrink-0">{p.number || '—'}</span>
                                                <span className="font-semibold leading-snug" dangerouslySetInnerHTML={{ __html: highlightHtml(p.title.replace(/&/g, '&amp;').replace(/</g, '&lt;'), re) }} />
                                            </a>
                                            <div className="pl-15">
                                                <div className="mt-1"><PopBadge pop={p.pop} /></div>
                                                {snippets.map(b => <Snippet key={b.i} b={b} re={re} href={protocolHref(p.id, { q, block: b.i })} />)}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </Panel>
                        )}
                    </section>
                ) : (
                    <>
                        {recents.length > 0 && (
                            <section>
                                <h2 className="text-sm font-semibold text-muted mb-2 flex items-center gap-1.5"><Clock className="w-4 h-4" aria-hidden="true" /> Recent</h2>
                                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                                    {recents.map(p => (
                                        <a key={p.id} href={protocolHref(p.id)} className="shrink-0 max-w-[14rem] rounded-xl bg-panel border border-line px-3 py-2 hover:bg-raised focus-ring">
                                            <span className="block font-mono text-[11px] text-teal">{p.number}</span>
                                            <span className="block text-sm font-semibold truncate">{p.title}</span>
                                        </a>
                                    ))}
                                </div>
                            </section>
                        )}

                        <nav aria-label="Sections" className="flex gap-2 overflow-x-auto no-scrollbar">
                            {sections.filter(s => !s.key.startsWith('R')).map(s => (
                                <a key={s.key} href={`#sec-${s.key}`} onClick={e => { e.preventDefault(); document.getElementById(`sec-${s.key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="shrink-0 rounded-full border border-line-strong px-3 py-1 text-xs font-semibold text-muted hover:text-fg focus-ring">
                                    {data.sections[s.key]}
                                </a>
                            ))}
                        </nav>

                        {sections.map(s => (
                            <section key={s.key} id={`sec-${s.key}`} className="scroll-mt-48">
                                <h2 className="text-sm font-semibold text-muted mb-2">{s.title}</h2>
                                <Panel>
                                    <ul className="divide-y divide-line">
                                        {s.items.map(p => <ProtocolRow key={p.id} p={p} prefs={prefs} />)}
                                    </ul>
                                </Panel>
                            </section>
                        ))}
                    </>
                )}
            </div>
        </>
    );
};

export default HomeScreen;
