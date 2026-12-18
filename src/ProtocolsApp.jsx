import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Pill, LayoutGrid, Star, Settings } from 'lucide-react';
import { loadIndex, loadFullText } from './data.js';
import UpdateBanner from './UpdateBanner.jsx';
import { usePrefs, useRoute } from './state.js';
import LevelChooser from './LevelChooser.jsx';
import HomeScreen from './HomeScreen.jsx';
import ProtocolView from './ProtocolView.jsx';
import { MedicationList, MedicationDetail } from './Medications.jsx';
import ReferenceCards from './ReferenceCards.jsx';
import SavedScreen from './SavedScreen.jsx';
import SettingsScreen from './SettingsScreen.jsx';

const TABS = [
    { id: 'home', href: '#/', label: 'Protocols', icon: BookOpen },
    { id: 'meds', href: '#/meds', label: 'Meds', icon: Pill },
    { id: 'cards', href: '#/cards', label: 'Reference', icon: LayoutGrid },
    { id: 'saved', href: '#/saved', label: 'Saved', icon: Star },
    { id: 'settings', href: '#/settings', label: 'Settings', icon: Settings },
];

const tabFor = (route) => {
    if (route.name === 'protocol') return route.from || 'home';
    if (route.name === 'med') return 'meds';
    return route.name;
};

const ProtocolsApp = () => {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const prefs = usePrefs();
    const route = useRoute();

    useEffect(() => {
        let alive = true;
        loadIndex()
            .then(index => {
                if (!alive) return;
                setData(index);
                // Read the full text for search once the first screen is up.
                const later = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
                later(() => loadFullText());
            })
            .catch(() => alive && setError('The protocols could not be loaded. Check your connection and try again.'));
        return () => { alive = false; };
    }, []);

    useEffect(() => {
        document.documentElement.classList.toggle('day', prefs.theme === 'day');
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', prefs.theme === 'day' ? '#F4F6F9' : '#0C1117');
        document.documentElement.style.setProperty('--text-scale', String(prefs.textScale));
    }, [prefs.theme, prefs.textScale]);

    const active = tabFor(route);

    const screen = useMemo(() => {
        if (!data) return null;
        switch (route.name) {
            case 'protocol': return <ProtocolView key={route.id} data={data} prefs={prefs} route={route} />;
            case 'meds': return <MedicationList data={data} prefs={prefs} />;
            case 'med': return <MedicationDetail data={data} prefs={prefs} id={route.id} />;
            case 'cards': return <ReferenceCards data={data} prefs={prefs} />;
            case 'saved': return <SavedScreen data={data} prefs={prefs} />;
            case 'settings': return <SettingsScreen data={data} prefs={prefs} />;
            default: return <HomeScreen data={data} prefs={prefs} />;
        }
    }, [data, prefs, route]);

    if (!prefs.level) return <LevelChooser onChoose={prefs.setLevel} />;

    const navItem = (tab, rail) => {
        const Icon = tab.icon;
        const on = active === tab.id;
        return (
            <a
                key={tab.id}
                href={tab.href}
                aria-current={on ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold focus-ring ${rail ? 'w-16 py-2.5 rounded-2xl' : 'flex-1 min-h-14 py-1'} ${on ? (rail ? 'bg-teal-soft text-teal' : 'text-teal') : 'text-muted hover:text-fg'}`}
            >
                <Icon className="w-6 h-6" aria-hidden="true" />
                {tab.label}
            </a>
        );
    };

    return (
        <div className="min-h-screen md:flex">
            <nav aria-label="Main" className="hidden md:flex sticky top-0 h-screen w-24 shrink-0 flex-col items-center gap-2 border-r border-line py-6 pt-safe">
                <div className="mb-4 text-center">
                    <div className="font-mono text-teal font-semibold text-sm leading-tight">NJ EMS</div>
                    <div className="text-[10px] text-muted">Protocols</div>
                </div>
                {TABS.map(t => navItem(t, true))}
            </nav>

            <main className="flex-1 min-w-0 pb-24 md:pb-8">
                <UpdateBanner />
                {error && (
                    <div className="m-4 rounded-xl bg-coral-soft text-coral p-4" role="alert">
                        {error}
                        <button type="button" onClick={() => location.reload()} className="ml-3 underline font-semibold">Retry</button>
                    </div>
                )}
                {!data && !error && <div className="p-8 text-muted" role="status">Loading protocols…</div>}
                {screen}
            </main>

            <nav aria-label="Main" className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-ink/95 backdrop-blur border-t border-line flex pb-safe">
                {TABS.map(t => navItem(t, false))}
            </nav>
        </div>
    );
};

export default ProtocolsApp;
