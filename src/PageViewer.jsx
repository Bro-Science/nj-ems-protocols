import React, { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import { PDF_WORKER_URL } from './offline.js';
import { ViewerBar } from './ImageViewer.jsx';

// The protocol's pages exactly as printed, drawn from the original PDF (works offline
// once the PDF is cached).
pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;

let docPromise = null;
const getDoc = (url) => {
    if (!docPromise) {
        // One plain request for the whole file (no range requests), so the service
        // worker can cache it whole for offline use.
        docPromise = pdfjs.getDocument({
            url, isEvalSupported: false, disableRange: true, disableStream: true, disableAutoFetch: true,
        }).promise;
        docPromise.catch(() => { docPromise = null; });
    }
    return docPromise;
};

const PdfPage = ({ doc, number, width }) => {
    const canvasRef = useRef(null);
    useEffect(() => {
        let task;
        let cancelled = false;
        (async () => {
            const page = await doc.getPage(number);
            if (cancelled) return;
            const base = page.getViewport({ scale: 1 });
            const scale = width / base.width;
            const ratio = Math.min(window.devicePixelRatio || 1, 3);
            const viewport = page.getViewport({ scale: scale * ratio });
            const canvas = canvasRef.current;
            if (!canvas) return;
            canvas.width = Math.floor(viewport.width);
            canvas.height = Math.floor(viewport.height);
            canvas.style.width = `${Math.floor(viewport.width / ratio)}px`;
            canvas.style.height = `${Math.floor(viewport.height / ratio)}px`;
            task = page.render({ canvasContext: canvas.getContext('2d'), viewport });
            try {
                await task.promise;
            } catch {
                // cancelled by a newer render
            }
        })();
        return () => {
            cancelled = true;
            task?.cancel();
        };
    }, [doc, number, width]);

    return (
        <figure className="mb-4">
            <canvas ref={canvasRef} className="figure-frame block mx-auto shadow" aria-label={`Page ${number} of the protocols`} />
            <figcaption className="text-center text-xs text-muted mt-1">Page {number}</figcaption>
        </figure>
    );
};

const PageViewer = ({ pdf, first, last, title, onClose }) => {
    const [doc, setDoc] = useState(null);
    const [error, setError] = useState('');
    const [zoom, setZoom] = useState(1);
    const [boxWidth, setBoxWidth] = useState(() => Math.min(window.innerWidth, 900));
    const closeRef = useRef(null);
    const boxRef = useRef(null);

    useEffect(() => {
        getDoc(pdf).then(setDoc).catch(() => setError('The original pages could not be opened. They need one visit with a connection first.'));
    }, [pdf]);

    useEffect(() => {
        closeRef.current?.focus();
        const onKey = (e) => e.key === 'Escape' && onClose();
        const onResize = () => setBoxWidth(Math.min(boxRef.current?.clientWidth || window.innerWidth, 900));
        document.addEventListener('keydown', onKey);
        window.addEventListener('resize', onResize);
        onResize();
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('resize', onResize);
            document.body.style.overflow = overflow;
        };
    }, [onClose]);

    const pages = [];
    for (let n = first; n <= last; n++) pages.push(n);
    const width = Math.floor((boxWidth - 16) * zoom);

    return (
        <div role="dialog" aria-modal="true" aria-label={`Original pages: ${title}`} className="fixed inset-0 z-50 bg-ink flex flex-col">
            <ViewerBar title={`Pages ${first}${last !== first ? `–${last}` : ''} · ${title}`} onClose={onClose} closeRef={closeRef} zoom={zoom} setZoom={setZoom} />
            <div ref={boxRef} className="flex-1 overflow-auto p-2">
                {error && <p className="text-coral p-4" role="alert">{error}</p>}
                {!doc && !error && <p className="text-muted p-4" role="status">Opening the original PDF…</p>}
                {doc && pages.map(n => <PdfPage key={n} doc={doc} number={n} width={width} />)}
            </div>
        </div>
    );
};

export default PageViewer;
