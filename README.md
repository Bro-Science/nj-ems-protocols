# NJ EMS Protocols field guide

A searchable, phone- and tablet-friendly field guide to the
[New Jersey EMS Clinical Practice Protocols & Guidelines](https://www.nj.gov/health/ems/documents/NEWJERSEYEMSCLINICALPRACTICEPROTOCOLS_GUIDELINES_FINAL8.21.2025v1.pdf)
(v1 8/21/2025, 248 pages), for EMTs and Paramedics to use on calls.

Built with React + Vite and Tailwind. It is a static site: no server, no login, no tracking.

## Features

- **EMT or Paramedic mode.** Chosen on first open and switchable at the top of every screen.
  - EMTs see EMT steps, shared (EMT, Paramedic & MICN) steps, pearls and every red-flag caution. Paramedic & MICN steps, Communication Failure orders and ALS-only protocols are hidden, with a note saying how many lines are hidden.
  - Paramedics see everything, since the protocols say Paramedic standing orders include those of lower levels.
- **Search** across every protocol, including the text of charts and tables. It understands field shorthand and brand names (epi, Narcan, Zofran, OD, AMS, SOB, CVA…). Matches are highlighted, and a result opens at the matching line. Filter by Adult or Pediatric.
- **Protocol pages** keep the PDF's color coding (EMT green, Paramedic red, Communication Failure blue, shared purple, Pearls light blue). Red-flag cautions are boxed, "Contact Medical Command" has a badge, and mentions of other protocols ("see Shock – Adult") are links.
- **Original pages:** every protocol opens its pages from the official PDF, exactly as printed, to check anything against the source.
- **Medication finder:** every protocol line that names a drug, quoted word for word, with a link to the line in its protocol. In EMT mode it lists only drugs in EMT and shared steps. There is deliberately no dose calculator: doses are only ever shown as the protocol writes them.
- **Quick reference cards:** START/JumpSTART and SALT triage, MCI tags, trauma triage, GCS/AVPU, pediatric vitals and SpO₂/EtCO₂, BE-FAST and RACE stroke scales, Rule of Nines, FLACC and Wong-Baker pain scales, APGAR, newborn resuscitation, hypothermia stages, spinal assessment, 12-lead placement, nerve agent dosing, and more. Each opens full screen with zoom.
- **Saved and recent** protocols, **day/night theme**, **text size**, all kept on the device.
- **Works offline.** The first visit saves the app and the text of every protocol (about 0.25 MB over the network), so every protocol works with no signal. Charts and the original PDF (about 10 MB) are saved as they are viewed, or all at once with **Settings → Full PDF & figures → Download** (best on Wi-Fi). Offline, a chart that was never saved says so instead of showing a broken image. It can be added to the home screen (Safari → Share → Add to Home Screen; Chrome → Install app).
- **Updates itself safely.** Each deploy makes a new service worker. Phones download the new version in the background and show "A new version of the protocols guide is ready" with a **Reload** button. Nothing changes mid-call until the reader taps it.
- **Fast start.** Opening the guide reads only a small protocol list (`data/index.json`, ~18 KB). A protocol's text loads when it is opened, and the full text for search and the medication finder is read in the background by a Web Worker, so the screen never stalls. Until it is ready, search matches titles.
- Runs on older phones too (no regex features newer than iOS 16.4; pdf.js legacy build).

### Faithful to the source

The state allows the document to be reproduced and distributed, but not amended. So protocol text is kept word for word; only line wrapping and page breaks are removed. Flowcharts, tables and diagrams are pictures of the original page. Typos in the source are kept as printed (for example "(Guide BOOL)" in 9.0). This is an unofficial reference: each agency's medical director adopts and may restrict these protocols.

## Develop

```bash
npm install
```
```bash
npm run dev
```

Lint and build:

```bash
npm run lint
```
```bash
npm run build
```

The built site is in `dist/`. The service worker only runs in a build (`npm run preview`), not in `npm run dev`.

## Deploy

The guide is published with **GitHub Pages** at `https://bro-science.github.io/nj-ems-protocols/`. Every push to `main` builds and publishes it (`.github/workflows/pages.yml`); it is live a minute or two later. Phones with the guide open check for a new version every hour and whenever the guide is reopened, then offer **Reload**.

One-time setup: the repository must be public (or on a paid GitHub plan), and in **Settings → Pages**, **Source** must be **GitHub Actions**.

`dist/` can also go on any other static host. A `firebase.json` is included for Firebase Hosting (it sets no-cache on the service worker and data so updates are found straight away):

```bash
firebase deploy --only hosting --project YOUR_PROJECT_ID
```

To serve the site from a folder instead of the root (for example GitHub Pages at `/nj-ems-protocols/`), build with:

```bash
npm run build -- --base=/nj-ems-protocols/
```

## Updating when the state publishes a new version

Everything in `public/data/`, `public/fig/` and the PDF copy in `public/` is generated from the state PDF by `scripts/build_protocols.py`. It needs Python 3 and `pdftoppm` (poppler-utils).

```bash
pip install pdfplumber pillow
```
```bash
python scripts/build_protocols.py path/to/new-protocols.pdf
```

Before running it, update `VERSION`, `PDF_NAME` and `SOURCE_URL` in the script. There is no cache name to change: the build gives every file a content hash in the service worker, so phones replace exactly what changed. After it:

1. Check the reference card list (`REFERENCE_CARDS` in `src/model.js`): figure file names are page numbers and may move.
2. Read through a few protocols, both levels, and their original pages. The converter relies on the PDF's layout (colored section bars, title bars, legend icons); if the state changes the layout, it may need adjusting.

## Layout

| Path | What |
| --- | --- |
| `scripts/build_protocols.py` | PDF → structured protocols, figures and PDF copy |
| `public/data/index.json` | The protocol list read at start-up: numbers, titles, sections, flags |
| `public/data/p/<id>.json` | One protocol's blocks, read when it is opened |
| `public/data/protocols.json` | Every protocol's blocks, for search, medications and offline |
| `public/fig/` | Charts, tables and diagrams cropped from the pages |
| `src/sw.js` | Service worker (Workbox via vite-plugin-pwa): what is saved, and when |
| `src/model.js` | EMT/Paramedic filtering, search, medications, reference cards (shared with the worker) |
| `src/data.js` | Loading data, and the client for the search worker |
| `src/search.worker.js` | Search and medication lookups off the main thread |
| `src/offline.js` | Service worker registration, updates, and the PDF & figures download |
| `src/ProtocolView.jsx` | A protocol's page |
| `src/PageViewer.jsx` | Original pages, drawn from the PDF with pdf.js |
