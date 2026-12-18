// Caches the service worker fills as things are used, shared with the page so the
// "Download for offline" button in Settings saves into the same places.
// (The app shell and protocol text are in Workbox's own precache.)
export const TEXT_CACHE = 'nj-ems-protocol-files';  // data/p/<id>.json, as opened
export const FIG_CACHE = 'nj-ems-figures';       // charts and tables (public/fig/)
export const PDF_CACHE = 'nj-ems-pdf';           // the original PDF
export const LAZY_CACHE = 'nj-ems-lazy-assets';  // the original-pages viewer and pdf.js worker
export const FONT_CACHE = 'nj-ems-fonts';
