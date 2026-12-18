import React, { useEffect, useRef, useState } from 'react';
import { X, ZoomIn, ZoomOut } from 'lucide-react';

// Full-screen picture of a chart or table, with zoom buttons and scrolling.
// Pinch-zoom also works, since the page never disables it.
const ImageViewer = ({ src, alt, title, onClose }) => {
    const [zoom, setZoom] = useState(1);
    const closeRef = useRef(null);

    useEffect(() => {
        closeRef.current?.focus();
        const onKey = (e) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', onKey);
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = overflow;
        };
    }, [onClose]);

    return (
        <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 bg-ink flex flex-col">
            <ViewerBar title={title} onClose={onClose} closeRef={closeRef} zoom={zoom} setZoom={setZoom} />
            <div className="flex-1 overflow-auto">
                <div className="figure-frame mx-auto" style={{ width: `${zoom * 100}%`, maxWidth: zoom === 1 ? '1100px' : 'none' }}>
                    <img src={src} alt={alt || title} className="w-full h-auto block" />
                </div>
            </div>
        </div>
    );
};

export const ViewerBar = ({ title, onClose, closeRef, zoom, setZoom, extra }) => (
    <div className="flex items-center gap-2 px-3 py-2 border-b border-line bg-ink pt-safe">
        <p className="flex-1 min-w-0 font-semibold truncate">{title}</p>
        {extra}
        <button type="button" onClick={() => setZoom(z => Math.max(1, +(z - 0.5).toFixed(1)))} disabled={zoom <= 1} aria-label="Zoom out" className="p-2 rounded-xl text-muted hover:text-fg disabled:opacity-40 focus-ring">
            <ZoomOut className="w-6 h-6" />
        </button>
        <span className="font-mono text-xs text-muted w-10 text-center" aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => setZoom(z => Math.min(4, z + 0.5))} disabled={zoom >= 4} aria-label="Zoom in" className="p-2 rounded-xl text-muted hover:text-fg disabled:opacity-40 focus-ring">
            <ZoomIn className="w-6 h-6" />
        </button>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-xl text-fg bg-raised focus-ring">
            <X className="w-6 h-6" />
        </button>
    </div>
);

export default ImageViewer;
