import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { MEDICATIONS, medHighlightRe, medId, highlightHtml } from './model.js';
import { fullText } from './data.js';
import { useAsync } from './useAsync.js';
import { protocolHref } from './state.js';
import { ScreenHeader, PopFilter, Panel, PopBadge, LevelSwitch } from './ui.jsx';

export const MedicationList = ({ prefs }) => {
    const [filter, setFilter] = useState('');
    const { level, pop } = prefs;
    const counts = useAsync(`${level}|${pop}`, () => fullText.medications({ level, pop }));
    const meds = counts.value || [];
    const shown = meds.filter(m => !filter || [m.name, ...(m.also || [])].some(n => n.toLowerCase().includes(filter.toLowerCase())));

    return (
        <>
            <ScreenHeader title="Medications" subtitle="Every protocol line that names a drug, word for word" prefs={prefs}>
                <div className="relative">
                    <Search className="w-5 h-5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                        type="search"
                        value={filter}
                        onChange={e => setFilter(e.target.value)}
                        placeholder="Find a medication"
                        aria-label="Find a medication"
                        autoComplete="off"
                        className="w-full bg-panel border border-line-strong rounded-xl pl-10 pr-3 py-2.5 text-fg placeholder:text-muted/70 focus:outline-none focus:border-teal focus:ring-1 focus:ring-teal"
                    />
                </div>
                <div className="mt-3"><PopFilter prefs={prefs} /></div>
            </ScreenHeader>
            <div className="max-w-3xl mx-auto px-4 py-4">
                {prefs.level === 'emt' && (
                    <p className="text-sm text-muted mb-3">EMT mode: only medications in EMT and shared steps are listed.</p>
                )}
                {counts.loading && <p className="text-muted" role="status">Loading medications…</p>}
                {counts.error && <p className="text-muted" role="alert">The medication list could not be loaded. Check your connection and try again.</p>}
                {counts.value && <Panel>
                    <ul className="divide-y divide-line">
                        {shown.map(m => (
                            <li key={m.id}>
                                <a href={`#/meds/${m.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-raised focus-ring">
                                    <span className="flex-1 font-semibold">{m.name}</span>
                                    <span className="text-xs text-muted">{m.count} protocol{m.count === 1 ? '' : 's'}</span>
                                    <ChevronRight className="w-5 h-5 text-muted" aria-hidden="true" />
                                </a>
                            </li>
                        ))}
                        {shown.length === 0 && <li className="px-4 py-3 text-muted">No medication by that name in the protocols you can see.</li>}
                    </ul>
                </Panel>}
            </div>
        </>
    );
};

export const MedicationDetail = ({ data, prefs, id }) => {
    const med = MEDICATIONS.find(m => medId(m.name) === id);
    const { level, pop } = prefs;
    const found = useAsync(`${id}|${level}|${pop}`, () => (med ? fullText.medicationLines(id, { level, pop }) : Promise.resolve([])));
    const groups = (found.value || []).map(g => ({ ...g, p: data.byId[g.id] })).filter(g => g.p);
    if (!med) return <p className="p-6">Medication not found. <a href="#/meds" className="text-teal underline">All medications</a></p>;
    const re = medHighlightRe(med);

    return (
        <>
            <header className="sticky top-0 z-20 bg-ink/95 backdrop-blur border-b border-line pt-safe">
                <div className="max-w-3xl mx-auto px-2 py-2 flex items-center gap-1">
                    <a href="#/meds" className="p-2 rounded-xl text-muted hover:text-fg focus-ring" aria-label="All medications">
                        <ChevronLeft className="w-6 h-6" />
                    </a>
                    <h1 className="flex-1 min-w-0 font-bold text-lg truncate">{med.name}</h1>
                    <LevelSwitch prefs={prefs} compact />
                </div>
                <div className="max-w-3xl mx-auto px-4 pb-3"><PopFilter prefs={prefs} /></div>
            </header>
            <div className="max-w-3xl mx-auto px-4 py-4 space-y-4 prose-protocol">
                <p className="text-sm text-muted">
                    Quoted from the protocols. Read the whole protocol before giving any medication: indications,
                    contraindications and Medical Command requirements are in the surrounding steps.
                </p>
                {found.loading && <p className="text-muted" role="status">Loading…</p>}
                {found.error && <p className="text-muted" role="alert">Could not be loaded. Check your connection and try again.</p>}
                {found.value && groups.length === 0 && <p className="text-muted">Not named in any protocol for this level and patient group.</p>}
                {groups.map(({ p, lines }) => (
                    <Panel key={p.id}>
                        <a href={protocolHref(p.id, { from: 'meds' })} className="flex items-center gap-3 px-4 py-3 border-b border-line hover:bg-raised focus-ring">
                            <span className="font-mono text-xs text-teal w-12 shrink-0">{p.number}</span>
                            <span className="flex-1 min-w-0 font-semibold leading-snug">{p.title}</span>
                            <PopBadge pop={p.pop} />
                            <ChevronRight className="w-5 h-5 text-muted shrink-0" aria-hidden="true" />
                        </a>
                        <ul className="px-4 py-2">
                            {lines.map(b => (
                                <li key={b.i} className="py-1.5">
                                    <a href={protocolHref(p.id, { block: b.i, q: med.name, from: 'meds' })} className="flex gap-2 hover:text-teal focus-ring rounded">
                                        {b.m && <span className="font-mono text-teal text-[0.9em] shrink-0">{b.m}</span>}
                                        <span dangerouslySetInnerHTML={{ __html: highlightHtml(b.t === 'fig' ? `Table/figure: ${b.plain}` : (b.html ?? ''), re) }} />
                                    </a>
                                    {b.c && <span className="text-xs font-semibold text-[#E0201B]">Caution</span>}
                                    {!b.emt && <span className="ml-2 text-xs font-semibold text-muted">Paramedic & MICN</span>}
                                </li>
                            ))}
                        </ul>
                    </Panel>
                ))}
            </div>
        </>
    );
};
