import React from 'react';

// First visit: pick a level. It decides which steps are shown and can be changed any time.
const LevelChooser = ({ onChoose }) => (
    <div className="min-h-screen flex items-center justify-center p-6 pt-safe">
        <div className="max-w-md w-full">
            <p className="font-mono text-teal text-sm font-semibold">NJ EMS</p>
            <h1 className="text-2xl font-bold mt-1">Clinical Practice Protocols</h1>
            <p className="text-muted mt-1 text-sm">Field guide · v1 8/21/2025</p>

            <h2 className="text-lg font-semibold mt-8">What is your certification?</h2>
            <p className="text-muted text-sm mt-1">
                The guide shows only the steps for your level. You can switch at any time from the top of the screen.
            </p>

            <div className="grid gap-3 mt-5">
                <button type="button" onClick={() => onChoose('emt')} className="text-left rounded-2xl p-4 bg-panel border-2 border-[#00B050] hover:bg-raised focus-ring">
                    <span className="inline-block rounded-md bg-[#00B050] text-white text-xs font-bold px-2 py-0.5">BLS</span>
                    <span className="block text-lg font-bold mt-2">EMT</span>
                    <span className="block text-sm text-muted">EMT steps, shared steps and pearls. Paramedic & MICN steps are hidden.</span>
                </button>
                <button type="button" onClick={() => onChoose('als')} className="text-left rounded-2xl p-4 bg-panel border-2 border-[#E0201B] hover:bg-raised focus-ring">
                    <span className="inline-block rounded-md bg-[#E0201B] text-white text-xs font-bold px-2 py-0.5">ALS</span>
                    <span className="block text-lg font-bold mt-2">Paramedic / MICN</span>
                    <span className="block text-sm text-muted">Everything, including EMT steps: Paramedic standing orders include those of lower levels.</span>
                </button>
            </div>

            <p className="text-xs text-muted mt-8">
                Unofficial reference built from the NJ Department of Health document. Your agency medical director's direction and
                the official protocols take precedence.
            </p>
        </div>
    </div>
);

export default LevelChooser;
