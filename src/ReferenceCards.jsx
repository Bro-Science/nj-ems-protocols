import React, { useState } from 'react';
import { FIG_BASE } from './data.js';
import { REFERENCE_CARDS, cardVisible } from './model.js';
import { protocolHref } from './state.js';
import { ScreenHeader, FigureImg } from './ui.jsx';
import ImageViewer from './ImageViewer.jsx';

// One tap to the charts and scales used most often on calls.
const ReferenceCards = ({ data, prefs }) => {
    const [open, setOpen] = useState(null);
    const cards = REFERENCE_CARDS.filter(c => cardVisible(data, c, prefs.level));

    return (
        <>
            <ScreenHeader title="Quick reference" subtitle="Charts, scales and algorithms from the protocols" prefs={prefs} />
            <div className="max-w-3xl mx-auto px-4 py-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
                {cards.map(c => {
                    const p = data.byId[c.protocol];
                    return (
                        <div key={c.src} className="bg-panel border border-line rounded-2xl overflow-hidden flex flex-col">
                            <button type="button" onClick={() => setOpen(c)} className="text-left focus-ring flex-1 flex flex-col">
                                <span className="figure-frame block h-28 overflow-hidden">
                                    <FigureImg src={FIG_BASE + c.src} alt="" compact className="w-full h-full object-cover object-top" style={{ width: '100%', height: '100%' }} />
                                </span>
                                <span className="block px-3 pt-2 font-semibold text-sm leading-snug">{c.title}</span>
                            </button>
                            <a href={protocolHref(p.id, { from: 'cards' })} className="block px-3 pb-2 pt-1 text-xs text-teal hover:underline focus-ring">
                                {p.number || ''} {p.title}
                            </a>
                        </div>
                    );
                })}
            </div>
            {open && <ImageViewer src={FIG_BASE + open.src} alt={open.title} title={open.title} onClose={() => setOpen(null)} />}
        </>
    );
};

export default ReferenceCards;
