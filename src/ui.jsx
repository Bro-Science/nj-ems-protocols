import React from 'react';
import { ChevronRight, ImageOff, Star } from 'lucide-react';
import { POPULATIONS } from './model.js';
import { protocolHref } from './state.js';

const LEVELS = {
    emt: { label: 'EMT', long: 'EMT (BLS)' },
    als: { label: 'Paramedic', long: 'Paramedic & MICN (ALS)' },
};

// EMT / Paramedic switch, shown at the top of every screen.
export const LevelSwitch = ({ prefs, compact = false }) => (
    <div role="radiogroup" aria-label="Your certification level" className="inline-flex rounded-xl bg-raised p-1 border border-line shrink-0">
        {Object.entries(LEVELS).map(([id, l]) => {
            const on = prefs.level === id;
            return (
                <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => prefs.setLevel(id)}
                    className={`rounded-lg font-semibold focus-ring ${compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'} ${on ? (id === 'emt' ? 'bg-[#00B050] text-white' : 'bg-[#E0201B] text-white') : 'text-muted hover:text-fg'}`}
                >
                    {l.label}
                </button>
            );
        })}
    </div>
);

export const ScreenHeader = ({ title, subtitle, prefs, children }) => (
    <header className="sticky top-0 z-20 bg-ink/95 backdrop-blur border-b border-line pt-safe">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
            <div className="flex-1 min-w-0">
                <h1 className="text-lg font-bold leading-tight truncate">{title}</h1>
                {subtitle && <p className="text-xs text-muted truncate">{subtitle}</p>}
            </div>
            <LevelSwitch prefs={prefs} compact />
        </div>
        {children && <div className="max-w-3xl mx-auto px-4 pb-3">{children}</div>}
    </header>
);

export const PopFilter = ({ prefs }) => (
    <div role="radiogroup" aria-label="Patient" className="flex gap-2 overflow-x-auto no-scrollbar">
        {[['all', 'All patients'], ['adult', 'Adult'], ['peds', 'Pediatric']].map(([id, label]) => {
            const on = prefs.pop === id;
            return (
                <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => prefs.setPop(id)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold border focus-ring ${on ? 'bg-teal text-ink border-teal' : 'border-line-strong text-muted hover:text-fg'}`}
                >
                    {label}
                </button>
            );
        })}
    </div>
);

export const PopBadge = ({ pop }) => {
    const cls = pop === 'peds' ? 'bg-[#3A2A55] text-[#D9C2FF]' : pop === 'adult' ? 'bg-raised text-muted' : 'bg-raised text-muted';
    return <span className={`inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${cls}`}>{POPULATIONS[pop]}</span>;
};

export const AlsBadge = () => (
    <span className="inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold bg-[#E0201B] text-white">ALS only</span>
);

export const ProtocolRow = ({ p, prefs, from, children }) => (
    <li>
        <a href={protocolHref(p.id, { from })} className="flex items-center gap-3 px-4 py-3 hover:bg-raised focus-ring">
            <span className="font-mono text-xs text-teal w-12 shrink-0">{p.number || '—'}</span>
            <span className="flex-1 min-w-0">
                <span className="block font-semibold leading-snug">{p.title}</span>
                <span className="flex flex-wrap gap-1.5 mt-1">
                    <PopBadge pop={p.pop} />
                    {p.alsOnly && <AlsBadge />}
                    {prefs.favorites.includes(p.id) && <Star className="w-4 h-4 text-amber fill-current" aria-label="Saved" />}
                </span>
                {children}
            </span>
            <ChevronRight className="w-5 h-5 text-muted shrink-0" aria-hidden="true" />
        </a>
    </li>
);

export const Panel = ({ children, className = '' }) => (
    <div className={`bg-panel border border-line rounded-2xl overflow-hidden ${className}`}>{children}</div>
);

// A chart or table from the protocol. Charts are saved on the device the first time
// they are shown (or all at once from Settings), so offline one may be missing: say so
// instead of showing a broken image, and try again when the connection is back.
export const FigureImg = ({ src, alt, className = '', style, compact = false }) => {
    const [failed, setFailed] = React.useState(false);
    React.useEffect(() => {
        if (!failed) return undefined;
        const retry = () => setFailed(false);
        window.addEventListener('online', retry);
        return () => window.removeEventListener('online', retry);
    }, [failed]);
    if (failed) {
        return (
            <span className="flex flex-col items-center justify-center gap-1 bg-raised text-muted text-sm p-4 text-center" style={style} role="img" aria-label={alt}>
                <ImageOff className="w-6 h-6" aria-hidden="true" />
                {compact ? 'Not saved offline' : 'This chart is not saved on this device yet. It will appear with a connection, or download the full PDF & figures in Settings.'}
            </span>
        );
    }
    return <img src={src} alt={alt} loading="lazy" className={className} style={style} onError={() => setFailed(true)} />;
};
