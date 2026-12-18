import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { applyUpdate, offlineState, onOfflineState } from './offline.js';

// Shown when a new version of the guide (app or protocols) has been downloaded.
// It waits for the reader, so a protocol never changes under someone mid-call.
const UpdateBanner = () => {
    const [s, setS] = useState(offlineState);
    useEffect(() => onOfflineState(setS), []);
    if (!s.needRefresh) return null;
    return (
        <div role="status" className="fixed z-40 inset-x-3 bottom-20 md:bottom-4 md:left-auto md:right-4 md:w-96 rounded-2xl bg-panel border border-teal shadow-lg p-3 flex items-center gap-3">
            <RefreshCw className="w-5 h-5 text-teal shrink-0" aria-hidden="true" />
            <p className="flex-1 text-sm">A new version of the protocols guide is ready.</p>
            <button type="button" onClick={applyUpdate} className="rounded-lg bg-teal text-ink px-3 py-1.5 text-sm font-semibold focus-ring">
                Reload
            </button>
        </div>
    );
};

export default UpdateBanner;
