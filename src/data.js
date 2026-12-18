// Loading, filtering and searching the NJ EMS protocols (built by scripts/build_protocols.py).

// Where the site is served from: "/" unless built with --base (see README).
export const BASE = import.meta.env.BASE_URL;
export const DATA_URL = `${BASE}data/protocols.json`;
export const FIG_BASE = `${BASE}fig/`;

export const HEADING_STYLE = {
    emt: { label: 'EMT', cls: 'bg-[#00B050] text-white' },
    als: { label: 'Paramedic & MICN', cls: 'bg-[#E0201B] text-white' },
    cf: { label: 'Communication failure – ALS only', cls: 'bg-[#00A0E0] text-white' },
    ab: { label: 'EMT, Paramedic & MICN', cls: 'bg-[#7030A0] text-white' },
    pearls: { label: 'Pearls', cls: 'bg-[#BDD7EE] text-[#0C1117]' },
    other: { label: '', cls: 'bg-raised text-fg' },
};

const ALS_KINDS = new Set(['als', 'cf']);

export const stripTags = (html = '') =>
    html.replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&#39;/g, "'");

// A protocol is Paramedic-only when the state marks it "ALS only", or when every step
// sits under a Paramedic or Communication failure heading.
const isAlsOnly = (p) => {
    if (/ALS ONLY/i.test(p.title)) return true;
    const firstContent = p.blocks[0];
    if (!firstContent || firstContent.t !== 'h' || !ALS_KINDS.has(firstContent.k)) return false;
    return !p.blocks.some(b => b.t === 'h' && (b.k === 'emt' || b.k === 'ab'));
};

// Which blocks an EMT sees: everything except what sits under a Paramedic or
// Communication failure heading, until the next EMT, shared or Pearls heading.
const emtMask = (blocks) => {
    let show = true;
    return blocks.map(b => {
        if (b.t === 'h') show = !ALS_KINDS.has(b.k);
        return show;
    });
};

export const prepare = (doc) => {
    const protocols = doc.protocols.map((p, index) => {
        const mask = emtMask(p.blocks);
        let sec = null;
        const blocks = p.blocks.map((b, i) => ({
            ...b,
            i,
            emt: mask[i],
            sec: b.t === 'h' ? (sec = b.k) : sec,  // the heading this block sits under
            plain: b.t === 'fig' ? (b.alt || '') : stripTags(b.html ?? b.text ?? ''),
        }));
        const prot = { ...p, index, blocks };
        prot.alsOnly = isAlsOnly(prot);
        prot.hiddenForEmt = blocks.filter(b => !b.emt && !b.c && b.t !== 'h').length;
        prot.titleLower = `${p.number} ${p.title}`.toLowerCase();
        return prot;
    });
    const byId = Object.fromEntries(protocols.map(p => [p.id, p]));
    return { ...doc, pdf: BASE + doc.pdf, protocols, byId };
};

export const visibleFor = (p, level) => level === 'als' || !p.alsOnly;
// Red-flag cautions are shown at every level, even inside a Paramedic section.
export const blockVisible = (b, level) => level === 'als' || b.emt || (b.c && b.t !== 'h');

export const POPULATIONS = {
    adult: 'Adult',
    peds: 'Pediatric',
    both: 'Adult & Pediatric',
};

export const matchesPop = (p, pop) => pop === 'all' || p.pop === 'both' || p.pop === pop;

// ---- Search -----------------------------------------------------------------------

// Field shorthand and brand names, so a search finds what the protocols call it.
const SYNONYMS = {
    epi: ['epinephrine'], epipen: ['epinephrine', 'auto-injector'], adrenaline: ['epinephrine'],
    narcan: ['naloxone'], benadryl: ['diphenhydramine'], solumedrol: ['methylprednisolone'],
    'solu-medrol': ['methylprednisolone'], zofran: ['ondansetron'], versed: ['midazolam'],
    ativan: ['lorazepam'], valium: ['diazepam'], toradol: ['ketorolac'], tylenol: ['acetaminophen'],
    motrin: ['ibuprofen'], advil: ['ibuprofen'], nitro: ['nitroglycerin'], ntg: ['nitroglycerin'],
    asa: ['aspirin'], duoneb: ['ipratropium'], atrovent: ['ipratropium'], proventil: ['albuterol'],
    ventolin: ['albuterol'], cardizem: ['diltiazem'], lopressor: ['metoprolol'], cordarone: ['amiodarone'],
    bicarb: ['bicarbonate'], mag: ['magnesium'], txa: ['tranexamic'], d10: ['dextrose'], d50: ['dextrose'],
    sublocade: ['buprenorphine'], suboxone: ['buprenorphine'], bupe: ['buprenorphine'],
    sux: ['succinylcholine'], roc: ['rocuronium'], cyanokit: ['hydroxocobalamin'], '2-pam': ['pralidoxime'],
    duodote: ['pralidoxime', 'atropine'], glucagen: ['glucagon'], levo: ['norepinephrine'], levophed: ['norepinephrine'],
    mi: ['coronary', 'stemi'], stemi: ['stemi', 'coronary'], acs: ['coronary'], chf: ['heart failure'],
    copd: ['copd'], sob: ['respiratory distress', 'shortness of breath', 'dyspnea'],
    od: ['overdose'], ams: ['altered mental status'], loc: ['consciousness'], cva: ['stroke'],
    tia: ['stroke'], befast: ['stroke'], 'be-fast': ['stroke'], gcs: ['glasgow'],
    sz: ['seizure'], hypoglycemia: ['hypoglycemia'], 'low sugar': ['hypoglycemia'], bgl: ['blood glucose', 'blood sugar'],
    sugar: ['glucose', 'blood sugar'], diabetic: ['diabetic'], ob: ['obstetric', 'labor', 'delivery'],
    pregnant: ['pregnancy', 'obstetric', 'labor'], baby: ['newborn', 'neonatal', 'infant'],
    peds: ['pediatric'], kid: ['pediatric'], child: ['pediatric', 'child'], cpr: ['cpr', 'compressions'],
    arrest: ['arrest'], vfib: ['ventricular fibrillation'], 'v-fib': ['ventricular fibrillation'], vf: ['ventricular fibrillation'],
    vtach: ['ventricular tachycardia'], 'v-tach': ['ventricular tachycardia'], svt: ['supraventricular', 'svt'],
    afib: ['atrial fibrillation'], 'a-fib': ['atrial fibrillation'], pea: ['pulseless electrical activity', 'pea'],
    rosc: ['return of spontaneous circulation', 'rosc'], dnr: ['dnr', 'polst'], polst: ['polst'],
    tbi: ['traumatic brain injury'], smr: ['spinal motion restriction'], 'c-spine': ['spinal', 'c-spine'],
    io: ['intraosseous', 'io'], iv: ['iv', 'vascular access'], tq: ['tourniquet'], tourniquet: ['tourniquet'],
    cpap: ['cpap'], bipap: ['bipap', 'cpap'], ett: ['intubation', 'ett'], intubate: ['intubation'],
    rsi: ['rapid sequence', 'resuscitation sequence'], cric: ['cricothyrotomy'], 'needle d': ['needle thoracostomy', 'decompression'],
    decompression: ['thoracostomy', 'decompression'], etco2: ['etco2', 'capnography'], capno: ['capnography'],
    '12 lead': ['12-lead', 'ecg'], '12-lead': ['12-lead', 'ecg'], ekg: ['ecg', 'ekg'], mci: ['mass', 'casualty', 'triage'],
    start: ['start', 'triage'], hazmat: ['hazardous'], sepsis: ['sepsis'], heat: ['hyperthermia', 'heat'],
    cold: ['hypothermia', 'cold'], burn: ['burn'], burns: ['burn'], electrocution: ['electrocution'],
    drowning: ['drowning', 'submersion'], anaphylaxis: ['anaphylaxis'], allergy: ['allergic'], asthma: ['asthma'],
    restraint: ['restraint'], restraints: ['restraint'], psych: ['behavioral'], suicide: ['suicide'], ed: ['excited delirium', 'agitation'],
    agitated: ['agitation', 'agitated', 'combative'], combative: ['combative', 'agitation'], pain: ['pain'],
    vad: ['ventricular assist', 'vad', 'lvad'], lvad: ['lvad', 'ventricular assist'], 'safe haven': ['safe haven'],
};

export const normalize = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[–—]/g, '-');

const tokenize = (q) => normalize(q).split(/[\s,]+/).map(t => t.replace(/^[^a-z0-9]+|[^a-z0-9%]+$/g, '')).filter(Boolean);

// Each search term becomes a set of alternatives: the word itself plus any synonyms.
export const parseQuery = (q) => {
    const words = tokenize(q);
    const groups = [];
    for (let i = 0; i < words.length; i++) {
        const two = i + 1 < words.length ? `${words[i]} ${words[i + 1]}` : null;
        if (two && SYNONYMS[two]) {
            groups.push([two, ...SYNONYMS[two]]);
            i++;
            continue;
        }
        const w = words[i];
        groups.push([w, ...(SYNONYMS[w] || [])]);
    }
    return groups;
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Older iPhones (iOS before 16.4) can't run regex lookbehind, so a word start is
// matched as a captured "start of text or non-letter" group instead.

// Word-start matching: "epi" finds "epinephrine", but "pi" does not.
const termRe = (alts) => new RegExp(`(^|[^a-z0-9])(${alts.map(escapeRe).join('|')})`, 'i');

export const highlightRe = (groups) => {
    const alts = groups.flat().filter(a => a.length > 1 || groups.length === 1);
    if (!alts.length) return null;
    return new RegExp(`(^|[^a-z0-9])(${alts.sort((a, b) => b.length - a.length).map(escapeRe).join('|')})`, 'gi');
};

export const search = (data, query, { level, pop }) => {
    const groups = parseQuery(query);
    if (!groups.length) return [];
    const res = groups.map(termRe);
    const results = [];
    for (const p of data.protocols) {
        if (!visibleFor(p, level) || !matchesPop(p, pop)) continue;
        const blocks = p.blocks.filter(b => blockVisible(b, level));
        const titleHits = res.filter(r => r.test(p.titleLower)).length;
        let score = titleHits * 20;
        const hitBlocks = [];
        // Every term must appear somewhere in the protocol (title or visible text).
        const all = res.every(r => r.test(p.titleLower) || blocks.some(b => r.test(b.plain)));
        if (!all) continue;
        for (const b of blocks) {
            if (b.t === 'h') continue;
            const n = res.filter(r => r.test(b.plain)).length;
            if (n) {
                hitBlocks.push({ b, n });
                score += n * (n === res.length ? 3 : 1);
            }
        }
        if (titleHits === res.length) score += 50;
        hitBlocks.sort((a, b) => b.n - a.n || a.b.i - b.b.i);
        results.push({ p, score, snippets: hitBlocks.slice(0, 3).map(h => h.b) });
    }
    results.sort((a, b) => b.score - a.score || a.p.index - b.p.index);
    return results;
};

// ---- Medications ------------------------------------------------------------------

// Medications named in the protocols. Each is matched by its name and the names in `also`.
export const MEDICATIONS = [
    { name: 'Acetaminophen', also: ['tylenol'] },
    { name: 'Adenosine' },
    { name: 'Albuterol' },
    { name: 'Amiodarone' },
    { name: 'Aspirin' },
    { name: 'Atropine' },
    { name: 'Buprenorphine' },
    { name: 'Calcium chloride' },
    { name: 'Calcium gluconate' },
    { name: 'Cefazolin', also: ['ancef'] },
    { name: 'Dexamethasone' },
    { name: 'Dextrose' },
    { name: 'Diazepam' },
    { name: 'Diltiazem' },
    { name: 'Diphenhydramine' },
    { name: 'Droperidol' },
    { name: 'Epinephrine' },
    { name: 'Etomidate' },
    { name: 'Fentanyl' },
    { name: 'Glucagon' },
    { name: 'Glucose', also: ['oral glucose'] },
    { name: 'Haloperidol' },
    { name: 'Hydrocortisone', also: ['solu-cortef'] },
    { name: 'Hydromorphone' },
    { name: 'Hydroxocobalamin', also: ['cyanokit'] },
    { name: 'Ibuprofen' },
    { name: 'Ipratropium' },
    { name: 'Ketamine' },
    { name: 'Ketorolac' },
    { name: 'Lidocaine' },
    { name: 'Lorazepam' },
    { name: 'Magnesium sulfate', also: ['magnesium'] },
    { name: 'Methylprednisolone' },
    { name: 'Metoprolol' },
    { name: 'Midazolam' },
    { name: 'Morphine' },
    { name: 'Naloxone' },
    { name: 'Nitroglycerin' },
    { name: 'Nitrous oxide' },
    { name: 'Norepinephrine' },
    { name: 'Olanzapine' },
    { name: 'Ondansetron' },
    { name: 'Oxytocin' },
    { name: 'Pralidoxime' },
    { name: 'Prednisone' },
    { name: 'Racemic epinephrine' },
    { name: 'Rocuronium' },
    { name: 'Sodium bicarbonate' },
    { name: 'Succinylcholine' },
    { name: 'Tranexamic acid', also: ['txa'] },
    { name: 'Vecuronium' },
    { name: 'Ziprasidone' },
];

export const medId = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const medRe = (m) => new RegExp(`(^|[^a-z0-9])(${[m.name, ...(m.also || [])].map(escapeRe).join('|')})`, 'i');
export const medHighlightRe = (m) => new RegExp(`(^|[^a-z0-9])(${[m.name, ...(m.also || [])].map(escapeRe).join('|')})`, 'gi');

// Every protocol line that names the medication, grouped by protocol. Figures (dosing
// tables) count too, from their text.
export const medicationLines = (data, med, { level, pop }) => {
    const re = medRe(med);
    const out = [];
    for (const p of data.protocols) {
        if (!visibleFor(p, level) || !matchesPop(p, pop)) continue;
        // For EMTs, only treatment steps count: a drug named in a Paramedic caution or in
        // the pearls is not one an EMT gives.
        const lines = p.blocks.filter(b => b.t !== 'h' && re.test(b.plain) && (level === 'als'
            ? true
            : b.emt && b.sec !== 'pearls'));
        if (lines.length) out.push({ p, lines });
    }
    return out;
};

export const medicationIndex = (data, opts) =>
    MEDICATIONS.map(m => ({ ...m, id: medId(m.name), count: medicationLines(data, m, opts).length }))
        .filter(m => m.count > 0);

// ---- Quick reference cards ---------------------------------------------------------

export const REFERENCE_CARDS = [
    { title: 'START & JumpSTART triage', src: 'p245-1.webp', protocol: 'appendix-assessment-reference' },
    { title: 'MCI triage tags', src: 'p244-1.webp', protocol: '9.1' },
    { title: 'Trauma triage & transport', src: 'p224-1.webp', protocol: '8.2' },
    { title: 'SALT triage, GCS, AVPU & BVM rates', src: 'p246-1.webp', protocol: 'appendix-assessment-reference' },
    { title: 'Pediatric vitals, SpO₂ & EtCO₂', src: 'p247-1.webp', protocol: 'appendix-assessment-reference' },
    { title: 'BE-FAST stroke signs', src: 'p112-1.webp', protocol: '2.23' },
    { title: 'RACE stroke severity scale', src: 'p113-1.webp', protocol: '2.23' },
    { title: 'Rule of Nines (burns)', src: 'p138-1.webp', protocol: '4.0' },
    { title: 'FLACC & Wong-Baker pain scales', src: 'p083-1.webp', protocol: '2.17P' },
    { title: 'APGAR score', src: 'p064-1.webp', protocol: '2.13' },
    { title: 'Newborn resuscitation algorithm', src: 'p067-1.webp', protocol: '2.14' },
    { title: 'Hypothermia stages', src: 'p057-1.webp', protocol: '2.10' },
    { title: 'Spinal assessment flowchart', src: 'p186-1.webp', protocol: '6.0' },
    { title: '12-lead electrode placement', src: 'p190-1.webp', protocol: '6.2' },
    { title: 'Nerve agent dosing – adult', src: 'p059-1.webp', protocol: '2.12A' },
    { title: 'Nerve agent dosing – pediatric', src: 'p061-1.webp', protocol: '2.12P' },
    { title: 'Crashing medical patient flowchart', src: 'p017-1.webp', protocol: '1.3' },
    { title: 'COWS withdrawal scale', src: 'p088-1.webp', protocol: '2.18A-2' },
    { title: 'Ventilator tidal volume chart', src: 'p163-1.webp', protocol: '5.2' },
];

// A card shows only when its figure is in a part of the protocol the chosen level sees.
export const cardVisible = (data, card, level) => {
    const p = data.byId[card.protocol];
    if (!p || !visibleFor(p, level)) return false;
    const fig = p.blocks.find(b => b.t === 'fig' && b.src === card.src);
    return !!fig && blockVisible(fig, level);
};

// Wrap search words in <mark>, touching only text (never inside tags).
export const highlightHtml = (html, re) => {
    if (!re) return html;
    return html.split(/(<[^>]+>)/).map(part => (part.startsWith('<') ? part : part.replace(re, '$1<mark>$2</mark>'))).join('');
};
