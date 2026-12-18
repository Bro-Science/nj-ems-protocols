import React from 'react';
import { Star } from 'lucide-react';
import { visibleFor } from './model.js';
import { ScreenHeader, Panel, ProtocolRow } from './ui.jsx';

const SavedScreen = ({ data, prefs }) => {
    const favorites = prefs.favorites.map(id => data.byId[id]).filter(Boolean);
    const recents = prefs.recents.map(id => data.byId[id]).filter(p => p && visibleFor(p, prefs.level));

    return (
        <>
            <ScreenHeader title="Saved" subtitle="Your starred and recent protocols, kept on this device" prefs={prefs} />
            <div className="max-w-3xl mx-auto px-4 py-4 space-y-5">
                <section>
                    <h2 className="text-sm font-semibold text-muted mb-2">Starred</h2>
                    {favorites.length ? (
                        <Panel>
                            <ul className="divide-y divide-line">
                                {favorites.map(p => <ProtocolRow key={p.id} p={p} prefs={prefs} from="saved" />)}
                            </ul>
                        </Panel>
                    ) : (
                        <p className="text-sm text-muted flex items-center gap-1.5">
                            Tap <Star className="w-4 h-4" aria-label="the star" /> on a protocol to keep it here.
                        </p>
                    )}
                </section>
                <section>
                    <div className="flex items-baseline justify-between mb-2">
                        <h2 className="text-sm font-semibold text-muted">Recently opened</h2>
                        {recents.length > 0 && (
                            <button type="button" onClick={prefs.clearRecents} className="text-xs text-muted underline hover:text-fg">Clear</button>
                        )}
                    </div>
                    {recents.length ? (
                        <Panel>
                            <ul className="divide-y divide-line">
                                {recents.map(p => <ProtocolRow key={p.id} p={p} prefs={prefs} from="saved" />)}
                            </ul>
                        </Panel>
                    ) : <p className="text-sm text-muted">Nothing opened yet.</p>}
                </section>
            </div>
        </>
    );
};

export default SavedScreen;
