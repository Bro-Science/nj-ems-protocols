import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Star, Phone, Flag, FileText, EyeOff } from 'lucide-react';
import { HEADING_STYLE, visibleFor, blockVisible, parseQuery, highlightRe, highlightHtml } from './model.js';
import { FIG_BASE, loadProtocol } from './data.js';
import { protocolHref, cameFromApp } from './state.js';
import { PopBadge, AlsBadge, LevelSwitch, FigureImg } from './ui.jsx';
import ImageViewer from './ImageViewer.jsx';

const PageViewer = lazy(() => import('./PageViewer.jsx'));

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Link mentions of other protocols ("See Shock – Adult") to them. Titles of one word
// ("Sedation") are linked only after "see", "refer to" or "proceed to".
const buildXref = (data) => {
    const entries = data.protocols
        .filter(p => p.number)
        .map(p => {
            const words = p.title.split(/\s+/).map(w => escapeRe(w).replace(/[–-]/g, '[–-]'));
            const pattern = words.join('\\s*').replace(/\\s\*\[–-\]\\s\*/g, '\\s*[–-]?\\s*');
            return { id: p.id, pattern, single: p.title.split(/\s+/).length === 1, len: p.title.length };
        })
        .sort((a, b) => b.len - a.len);
    const multi = entries.filter(e => !e.single);
    const single = entries.filter(e => e.single);
    const multiRe = new RegExp(`(^|[^A-Za-z])(${multi.map(e => e.pattern).join('|')})(?![A-Za-z])`, 'gi');
    const singleRe = new RegExp(`((?:see|refer to|proceed to:?)\\s+)(${single.map(e => e.pattern).join('|')})(?![A-Za-z])`, 'gi');
    const key = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const byKey = Object.fromEntries(entries.map(e => [key(data.byId[e.id].title), e.id]));
    const find = (text) => byKey[key(text)];
    return (html, selfId) => html.split(/(<[^>]+>)/).map(part => {
        if (part.startsWith('<')) return part;
        const link = (m, pre, name) => {
            const id = find(name);
            if (!id || id === selfId) return m;
            return `${pre}<a class="xref" href="${protocolHref(id)}">${name}</a>`;
        };
        return part.replace(multiRe, link).replace(singleRe, link);
    }).join('');
};

const Heading = ({ b }) => {
    const style = HEADING_STYLE[b.k] || HEADING_STYLE.other;
    return (
        <h3 className={`mt-5 mb-2 rounded-md px-3 py-1.5 text-sm font-bold uppercase tracking-wide ${style.cls}`}>
            {b.text}
        </h3>
    );
};

const CallBadge = () => (
    <span className="inline-flex items-center gap-1 ml-1.5 align-middle rounded-md bg-teal-soft text-teal px-1.5 py-0.5 text-[0.75em] font-semibold whitespace-nowrap">
        <Phone className="w-3.5 h-3.5" aria-hidden="true" /> Med Command
    </span>
);

const Block = ({ b, html, onFigure, flash }) => {
    const cls = flash ? 'flash rounded-md' : '';
    if (b.t === 'h') return <Heading b={b} />;
    if (b.t === 'fig') {
        return (
            <figure className={`my-3 ${cls}`} id={`b${b.i}`}>
                <button type="button" onClick={() => onFigure(b)} className="figure-frame block w-full rounded-lg overflow-hidden border border-line focus-ring" aria-label={`Open figure full screen${b.alt ? `: ${b.alt.slice(0, 120)}` : ''}`}>
                    <FigureImg src={FIG_BASE + b.src} alt={b.alt || 'Figure from the protocol'} className="w-full h-auto" style={{ aspectRatio: `${b.w} / ${b.h}` }} />
                </button>
                <figcaption className="text-xs text-muted mt-1">Tap to zoom · page {b.pg}</figcaption>
            </figure>
        );
    }
    const content = <span dangerouslySetInnerHTML={{ __html: html }} />;
    if (b.t === 'sub') return <h4 id={`b${b.i}`} className={`mt-4 mb-1 font-bold ${cls}`}>{content}</h4>;
    if (b.t === 'p') {
        if (/^(OR|AND)$/i.test(b.plain.trim())) {
            return <p id={`b${b.i}`} className="my-1 pl-8 text-xs font-bold tracking-widest text-muted">{b.plain.trim().toUpperCase()}</p>;
        }
        return <p id={`b${b.i}`} className={`my-1.5 ${cls}`}>{content}{b.call && <CallBadge />}</p>;
    }
    // A step: numbered, lettered or bulleted, indented by its level in the outline.
    const d = b.d || 0;
    const numbered = /^[0-9a-zA-Z]+[.)]$/.test(b.m);
    return (
        <div id={`b${b.i}`} className={`flex gap-2 my-1.5 ${cls}`} style={{ paddingLeft: `${d * 1.1}em` }}>
            <span className={`shrink-0 text-right ${numbered ? 'min-w-[1.6em] font-semibold text-teal font-mono text-[0.9em] pt-[0.1em]' : 'w-[0.9em] text-muted'}`} aria-hidden="true">{b.m}</span>
            <span className="flex-1 min-w-0">{content}{b.call && <CallBadge />}</span>
        </div>
    );
};

// Consecutive red-flag lines are shown together in one caution box.
const groupCautions = (blocks) => {
    const out = [];
    for (const b of blocks) {
        const last = out[out.length - 1];
        if (b.c && b.t !== 'h') {
            if (last && last.caution) last.items.push(b);
            else out.push({ caution: true, items: [b] });
        } else {
            out.push({ caution: false, items: [b] });
        }
    }
    return out;
};

const ProtocolView = ({ data, prefs, route }) => {
    const p = data.byId[route.id];  // number, title, flags: from the index, shown at once
    // The protocol's text is its own small file, read when it is opened.
    const [loaded, setLoaded] = useState({ body: null, error: false });
    const body = loaded.body;
    const [figure, setFigure] = useState(null);
    const [pagesOpen, setPagesOpen] = useState(false);
    const [flashBlock, setFlashBlock] = useState(route.block != null ? Number(route.block) : null);
    const xref = useMemo(() => buildXref(data), [data]);
    const re = useMemo(() => (route.q ? highlightRe(parseQuery(route.q)) : null), [route.q]);
    const scrolled = useRef(false);
    const addRecent = prefs.addRecent;

    useEffect(() => {
        if (p) addRecent(p.id);
    }, [p, addRecent]);

    useEffect(() => {
        if (!p) return undefined;
        let alive = true;
        loadProtocol(p.id).then(
            prot => alive && setLoaded({ body: prot, error: false }),
            () => alive && setLoaded({ body: null, error: true }),
        );
        return () => { alive = false; };
    }, [p]);

    useEffect(() => {
        if (!body || scrolled.current) return undefined;
        scrolled.current = true;
        if (route.block != null) {
            const el = document.getElementById(`b${route.block}`);
            if (el) {
                el.scrollIntoView({ block: 'center' });
                const t = setTimeout(() => setFlashBlock(null), 2500);
                return () => clearTimeout(t);
            }
        }
        window.scrollTo(0, 0);
        return undefined;
    }, [route.block, body]);

    if (!p) {
        return (
            <div className="p-6">
                <p>That protocol was not found.</p>
                <a href="#/" className="text-teal underline">Back to all protocols</a>
            </div>
        );
    }

    const level = prefs.level;
    const allowed = visibleFor(p, level);
    const blocks = body ? body.blocks.filter(b => blockVisible(b, level)) : [];
    const hidden = level === 'emt' ? p.hiddenForEmt : 0;
    const visible = data.protocols.filter(x => visibleFor(x, level));
    const pos = visible.findIndex(x => x.id === p.id);
    const prev = pos > 0 ? visible[pos - 1] : null;
    const next = pos >= 0 && pos < visible.length - 1 ? visible[pos + 1] : null;
    const fav = prefs.favorites.includes(p.id);
    const backHref = route.from === 'saved' ? '#/saved' : route.from === 'meds' ? '#/meds' : route.from === 'cards' ? '#/cards' : '#/';

    const renderHtml = (b) => {
        let html = b.html ?? b.text ?? '';
        html = xref(html, p.id);
        return highlightHtml(html, re);
    };

    return (
        <article>
            <header className="sticky top-0 z-20 bg-ink/95 backdrop-blur border-b border-line pt-safe">
                <div className="max-w-3xl mx-auto px-2 py-2 flex items-center gap-1">
                    <a href={backHref} onClick={e => { if (cameFromApp()) { e.preventDefault(); history.back(); } }} className="p-2 rounded-xl text-muted hover:text-fg focus-ring" aria-label="Back">
                        <ChevronLeft className="w-6 h-6" />
                    </a>
                    <div className="flex-1 min-w-0">
                        <p className="font-mono text-xs text-teal leading-none">{p.number || 'NJ EMS'}</p>
                        <h1 className="font-bold leading-tight text-[15px] line-clamp-2">{p.title}</h1>
                    </div>
                    <button type="button" onClick={() => prefs.toggleFavorite(p.id)} aria-pressed={fav} aria-label={fav ? 'Remove from saved' : 'Save protocol'} className="p-2 rounded-xl focus-ring">
                        <Star className={`w-6 h-6 ${fav ? 'text-amber fill-current' : 'text-muted'}`} />
                    </button>
                    <LevelSwitch prefs={prefs} compact />
                </div>
            </header>

            <div className="max-w-3xl mx-auto px-4 py-4 prose-protocol">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                    <PopBadge pop={p.pop} />
                    {p.alsOnly && <AlsBadge />}
                    <button type="button" onClick={() => setPagesOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-2.5 py-1 text-xs font-semibold text-muted hover:text-fg focus-ring">
                        <FileText className="w-4 h-4" aria-hidden="true" />
                        Original page{p.pages[0] === p.pages[1] ? ` ${p.pages[0]}` : `s ${p.pages[0]}–${p.pages[1]}`}
                    </button>
                </div>

                {!allowed ? (
                    <div className="mt-6 rounded-xl border border-line bg-panel p-4">
                        <p className="font-semibold">This protocol is for Paramedics & MICNs.</p>
                        <p className="text-muted text-sm mt-1">Switch to Paramedic at the top of the screen to see it.</p>
                    </div>
                ) : !body ? (
                    <p className="mt-6 text-muted" role={loaded.error ? 'alert' : 'status'}>
                        {loaded.error ? 'This protocol could not be loaded. Check your connection, or open the original pages.' : 'Loading…'}
                    </p>
                ) : (
                    <div className="mt-2">
                        {groupCautions(blocks).map((g, gi) => g.caution ? (
                            <div key={`c${gi}`} role="note" aria-label="Caution" className="my-3 rounded-lg border-l-4 border-[#E0201B] bg-amber-soft p-3 flex gap-2">
                                <Flag className="w-5 h-5 text-[#E0201B] shrink-0 mt-0.5 fill-current" aria-hidden="true" />
                                <div className="flex-1 min-w-0">
                                    {g.items.map(b => <Block key={b.i} b={{ ...b, d: Math.max(0, (b.d || 0) - 1) }} html={renderHtml(b)} onFigure={setFigure} flash={flashBlock === b.i} />)}
                                </div>
                            </div>
                        ) : (
                            <Block key={g.items[0].i} b={g.items[0]} html={renderHtml(g.items[0])} onFigure={setFigure} flash={flashBlock === g.items[0].i} />
                        ))}
                    </div>
                )}

                {hidden > 0 && allowed && (
                    <div className="mt-6 rounded-xl border border-dashed border-line-strong p-3 flex gap-2 text-sm text-muted">
                        <EyeOff className="w-5 h-5 shrink-0" aria-hidden="true" />
                        <p>
                            {hidden} Paramedic & MICN line{hidden === 1 ? '' : 's'} hidden for EMT.{' '}
                            <button type="button" onClick={() => prefs.setLevel('als')} className="underline font-semibold text-fg">Show Paramedic</button>
                        </p>
                    </div>
                )}

                <p className="mt-8 text-xs text-muted">
                    From NJ EMS Clinical Practice Protocols & Guidelines {data.version}, page{p.pages[0] === p.pages[1] ? ` ${p.pages[0]}` : `s ${p.pages[0]}–${p.pages[1]}`}. Text is
                    reproduced word for word; check the original pages if anything looks out of place.
                </p>

                <nav aria-label="Other protocols" className="mt-6 grid grid-cols-2 gap-3 text-sm">
                    {prev ? (
                        <a href={protocolHref(prev.id)} className="rounded-xl border border-line bg-panel p-3 hover:bg-raised focus-ring">
                            <span className="flex items-center gap-1 text-xs text-muted"><ChevronLeft className="w-4 h-4" /> Previous</span>
                            <span className="block font-semibold truncate">{prev.number} {prev.title}</span>
                        </a>
                    ) : <span />}
                    {next ? (
                        <a href={protocolHref(next.id)} className="rounded-xl border border-line bg-panel p-3 text-right hover:bg-raised focus-ring">
                            <span className="flex items-center justify-end gap-1 text-xs text-muted">Next <ChevronRight className="w-4 h-4" /></span>
                            <span className="block font-semibold truncate">{next.number} {next.title}</span>
                        </a>
                    ) : <span />}
                </nav>
            </div>

            {figure && <ImageViewer src={FIG_BASE + figure.src} alt={figure.alt} title={`${p.number} ${p.title}`} onClose={() => setFigure(null)} />}
            {pagesOpen && (
                <Suspense fallback={<div className="fixed inset-0 z-50 bg-ink/90 flex items-center justify-center text-muted">Loading pages…</div>}>
                    <PageViewer pdf={data.pdf} first={p.pages[0]} last={p.pages[1]} title={`${p.number} ${p.title}`} onClose={() => setPagesOpen(false)} />
                </Suspense>
            )}
        </article>
    );
};

export default ProtocolView;
