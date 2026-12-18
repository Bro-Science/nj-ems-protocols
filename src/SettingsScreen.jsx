import React, { useEffect, useState } from 'react';
import { Moon, Sun, Minus, Plus, CheckCircle2, Download, AlertTriangle, Trash2 } from 'lucide-react';
import { offlineState, onOfflineState, checkExtras, downloadExtras, removeExtras, extrasSize } from './offline.js';
import { ScreenHeader, Panel, LevelSwitch } from './ui.jsx';

const THEMES = [
    { id: 'night', label: 'Night', icon: Moon },
    { id: 'day', label: 'Day', icon: Sun },
];

const Row = ({ label, hint, children }) => (
    <div className="flex items-center gap-3 px-4 py-3">
        <div className="flex-1 min-w-0">
            <p className="font-semibold">{label}</p>
            {hint && <p className="text-xs text-muted">{hint}</p>}
        </div>
        {children}
    </div>
);

const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-sm font-semibold focus-ring shrink-0';
const mb = (bytes) => `${Math.round(bytes / 1e6)} MB`;

const useOffline = () => {
    const [s, setS] = useState(offlineState);
    useEffect(() => onOfflineState(setS), []);
    return s;
};

const OfflineRow = () => {
    const s = useOffline();
    let text;
    let icon = null;
    if (s.core === 'unsupported') text = 'This browser cannot save the guide for offline use.';
    else if (s.core === 'error') text = 'Offline saving is not available here.';
    else if (s.core === 'ready') {
        text = 'Every protocol is saved on this device and works with no signal. New versions download automatically.';
        icon = <CheckCircle2 className="w-5 h-5 text-teal shrink-0" aria-hidden="true" />;
    } else text = 'Saving every protocol for offline use…';
    return <Row label="Protocols offline" hint={text}>{icon}</Row>;
};

const ExtrasRow = ({ data }) => {
    const s = useOffline();
    const x = s.extras;
    useEffect(() => { checkExtras(data); }, [data]);
    if (s.core === 'unsupported') return null;
    const size = mb(extrasSize(data));
    let text;
    let icon = null;
    if (x.state === 'saving') text = `Downloading… ${x.total ? Math.round((x.done / x.total) * 100) : 0}%`;
    else if (x.state === 'ready') {
        text = 'Saved. Original pages and every chart open with no signal.';
        icon = <CheckCircle2 className="w-5 h-5 text-teal shrink-0" aria-hidden="true" />;
    } else if (x.state === 'partial' && x.failed) {
        text = `Saved, except ${x.failed} file${x.failed === 1 ? '' : 's'}. Try again with a better connection.`;
        icon = <AlertTriangle className="w-5 h-5 text-amber shrink-0" aria-hidden="true" />;
    } else text = `About ${size}. Without it, charts and original pages are saved only once you have opened them. Best on Wi-Fi.`;

    return (
        <Row label="Full PDF & figures" hint={text}>
            {icon}
            {x.state !== 'saving' && x.state !== 'ready' && (
                <button type="button" onClick={() => downloadExtras(data)} className={btn}>
                    <Download className="w-4 h-4" aria-hidden="true" /> {x.state === 'partial' ? 'Finish' : 'Download'}
                </button>
            )}
            {x.state === 'ready' && (
                <button type="button" onClick={() => removeExtras(data)} className={btn} aria-label="Remove the saved PDF and figures">
                    <Trash2 className="w-4 h-4" aria-hidden="true" /> Remove
                </button>
            )}
        </Row>
    );
};

const SettingsScreen = ({ data, prefs }) => (
    <>
        <ScreenHeader title="Settings" prefs={prefs} />
        <div className="max-w-3xl mx-auto px-4 py-4 space-y-5">
            <Panel className="divide-y divide-line">
                <Row label="Certification" hint={prefs.level === 'emt' ? 'Paramedic & MICN steps are hidden.' : 'All steps shown. Paramedic standing orders include EMT steps.'}>
                    <LevelSwitch prefs={prefs} />
                </Row>
                <Row label="Theme" hint="Day is easier to read in bright sun.">
                    <div className="inline-flex rounded-xl bg-raised p-1 border border-line">
                        {THEMES.map(t => {
                            const Icon = t.icon;
                            return (
                                <button key={t.id} type="button" aria-pressed={prefs.theme === t.id} onClick={() => prefs.setTheme(t.id)} className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-semibold focus-ring ${prefs.theme === t.id ? 'bg-teal text-ink' : 'text-muted'}`}>
                                    <Icon className="w-4 h-4" aria-hidden="true" /> {t.label}
                                </button>
                            );
                        })}
                    </div>
                </Row>
                <Row label="Text size" hint="For protocol text.">
                    <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => prefs.setTextScale(+(prefs.textScale - 0.1).toFixed(2))} aria-label="Smaller text" className="p-2 rounded-lg border border-line-strong focus-ring"><Minus className="w-4 h-4" /></button>
                        <span className="font-mono text-sm w-12 text-center" aria-live="polite">{Math.round(prefs.textScale * 100)}%</span>
                        <button type="button" onClick={() => prefs.setTextScale(+(prefs.textScale + 0.1).toFixed(2))} aria-label="Larger text" className="p-2 rounded-lg border border-line-strong focus-ring"><Plus className="w-4 h-4" /></button>
                    </div>
                </Row>
                <OfflineRow />
                <ExtrasRow data={data} />
            </Panel>

            <Panel className="p-4 text-sm space-y-3">
                <h2 className="font-semibold text-base">About</h2>
                <p>
                    {data.source}, {data.version} ({data.pages} pages), from the New Jersey Department of Health. The state
                    allows the document to be reproduced and distributed; it may not be amended. Protocol text here is
                    word for word. Charts and tables are pictures of the original pages, and every protocol links to its
                    original pages.
                </p>
                <p>
                    This is an unofficial reference. Each agency's medical director adopts and may restrict these
                    protocols. Follow your agency's direction and contact Medical Command as the protocols require.
                </p>
                <p>
                    <a href={data.url} target="_blank" rel="noopener noreferrer" className="text-teal underline">Official PDF on nj.gov</a>
                </p>
                <p className="text-muted">
                    Add to your home screen for app-style use: Safari → Share → Add to Home Screen, or Chrome → menu → Install app.
                </p>
            </Panel>
        </div>
    </>
);

export default SettingsScreen;
