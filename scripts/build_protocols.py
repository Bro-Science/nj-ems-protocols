"""Turn the NJ EMS Clinical Practice Protocols PDF into data for the field guide app.

Reads the state PDF and writes, under public/:
  data/index.json       the protocol list (numbers, titles, sections, flags): small, for first paint
  data/p/<id>.json      one protocol's blocks (headings, steps, cautions, figures), loaded when opened
  data/protocols.json   every protocol's blocks, loaded in the background for search
  fig/*.webp            diagrams, tables and charts cropped from the pages
  nj-ems-protocols-<date>.pdf  a copy of the original PDF, for the "Original pages" view
                        (named by version, so phones that saved an older one fetch the new one)

The text is kept word for word; only line wrapping and page breaks are removed.
Diagrams and tables are shown as pictures of the page so nothing in them is lost.

Usage (from the repository root):
  pip install pdfplumber pillow
  python scripts/build_protocols.py path/to/protocols.pdf

Needs pdftoppm (poppler-utils) on the PATH to crop the figures.
"""

import hashlib
import html
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

import pdfplumber
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public')
SOURCE_URL = ('https://www.nj.gov/health/ems/documents/'
              'NEWJERSEYEMSCLINICALPRACTICEPROTOCOLS_GUIDELINES_FINAL8.21.2025v1.pdf')
VERSION = 'v1 8/21/2025'
PDF_NAME = 'nj-ems-protocols-2025-08-21.pdf'   # change with VERSION

FOOTER_TOP = 712          # the "NJ EMS Clinical Practice Protocols ... Page x of 248" footer
FIG_DPI = 200

# Colored bars that open each part of a protocol (fill color -> kind).
BAR_KINDS = {
    (0.0, 0.69, 0.314): 'emt',        # green: EMT (BLS)
    (1.0, 0.0, 0.0): 'als',           # red: Paramedic & MICN (ALS)
    (0.0, 0.69, 0.941): 'cf',         # blue: Communication failure, ALS only
    (0.439, 0.188, 0.627): 'ab',      # purple: ALS & BLS
    (0.741, 0.839, 0.933): 'pearls',  # light blue: pearls
}
CAUTION_FILL = (1.0, 0.753, 0.0)  # yellow-orange highlight behind red flag cautions

# Small icons from the legend, found by the hash of their image data.
ICON_PHONE = 'f24e3fbe'     # Contact Medical Command
ICON_PEDS = '7e07173f'      # Protocol for a pediatric patient
ICON_FLAG = 'ab55bd96'      # Caution information, red flag

SECTIONS = {
    '1': 'General Patient Care',
    '2': 'Medical',
    '3': 'Cardiac',
    '4': 'Trauma',
    '5': 'Airway',
    '6': 'Procedures',
    '7': 'Prerequisite Protocols',
    '8': 'Medical Policies',
    '9': 'Hazmat & MCI',
    'R': 'Reference',
}

# Symbol and Wingdings glyphs that come out as private-use characters.
GLYPHS = {
    '\uf0b7': '•', '\uf0a7': '▪', '\uf0d8': '➢', '\uf0fc': '✓', '\uf0e0': '→',
    '\uf0b3': '≥', '\uf0a3': '≤', '\uf0b0': '°', '\uf06d': 'µ', '\uf0b1': '±',
    '\uf0ae': '→', '\uf0ac': '←', '\uf0ad': '↑', '\uf0af': '↓', '\uf0a8': '■',
    '\uf076': '❖', '\uf0d7': '×', '\uf0bb': '≈', '\uf0b4': '×', '\uf0de': '⇒',
    '\uf0f0': '⇒', '\uf071': '■', '\uf06e': '■', '\uf0a4': '•', '\uf0be': '—',
    '\uf02d': '-', '\uf03c': '<', '\uf03e': '>', '\uf03d': '=', '\uf02b': '+',
}

MARKER_RE = re.compile(r'^(\d{1,2}\.|[a-zA-Z][.)]|[ivx]{1,4}[.)]|[–\-•o▪➢✓❖■→⇒])\s+')
BULLET_CHARS = set('–-•o▪➢✓❖■→⇒')


def color_key(c):
    if c is None:
        return None
    if isinstance(c, (int, float)):
        c = (c,)
    if len(c) == 4:  # CMYK, convert roughly
        cc, m, y, k = c
        c = ((1 - cc) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k))
    return tuple(round(float(v), 3) for v in c)


def close(a, b, tol=0.02):
    return a is not None and b is not None and len(a) == len(b) and all(abs(x - y) <= tol for x, y in zip(a, b))


LABELS = [
    (re.compile(r'^EMT,? PARAMEDIC'), 'ab'),
    (re.compile(r'^EMT$'), 'emt'),
    (re.compile(r'^PARAMEDIC'), 'als'),
    (re.compile(r'^COMMUNICATION FAILURE'), 'cf'),
    (re.compile(r'^ONLINE MEDICAL COMMAND ORDER REQUIRED'), 'cf'),
    (re.compile(r'^PEARLS'), 'pearls'),
]


def label_kind(text):
    t = text.strip().upper()
    for rx, k in LABELS:
        if rx.match(t):
            return k
    return None


def bar_kind(fill):
    for k, v in BAR_KINDS.items():
        if close(fill, k):
            return v
    return None


def image_hash(im):
    try:
        data = im['stream'].get_data()
    except Exception:
        return None
    return hashlib.md5(data).hexdigest()[:8]


def clean(text):
    for k, v in GLYPHS.items():
        text = text.replace(k, v)
    text = re.sub(r'[\ue000-\uf8ff]', '•', text)
    return text


def is_bold(ch):
    return 'Bold' in ch['fontname']


def line_html(chars):
    """Text of one line with bold runs in <b>, sub/superscripts kept small."""
    chars = sorted(chars, key=lambda c: c['x0'])
    if not chars:
        return '', ''
    base = max(c['size'] for c in chars)
    out, plain = [], []
    bold = False
    prev = None
    for c in chars:
        t = clean(c['text'])
        if prev is not None and t != ' ' and prev['text'] != ' ' and c['x0'] - prev['x1'] > c['size'] * 0.2:
            out.append(' ')
            plain.append(' ')
        b = is_bold(c) and t.strip() != ''
        if b != bold and t.strip():
            out.append('<b>' if b else '</b>')
            bold = b
        small = c['size'] < base - 2.5
        esc = html.escape(t)
        out.append(f'<sub>{esc}</sub>' if small and t.strip() else esc)
        plain.append(t)
        prev = c
    if bold:
        out.append('</b>')
    h = re.sub(r'\s+', ' ', ''.join(out)).strip()
    h = h.replace('</b><b>', '').replace('</sub><sub>', '')
    h = re.sub(r'</b>(\s*)<b>', r'\1', h)
    p = re.sub(r'\s+', ' ', ''.join(plain)).strip()
    return h, p


def group_lines(chars):
    """Group characters into lines. Bullets, subscripts and superscripts sit a few
    points off the baseline, so lines are clustered on their bottom edge."""
    chars = [c for c in chars if c['text'] != '' and c['bottom'] < FOOTER_TOP + 30]
    lines = []
    for c in sorted(chars, key=lambda c: c['bottom']):
        mid = (c['top'] + c['bottom']) / 2
        ln = next((ln for ln in lines if abs(ln['mid'] - mid) <= 5.5), None)
        if ln is None:
            lines.append({'mid': mid, 'chars': [c]})
        else:
            ln['chars'].append(c)
    # A bullet glyph that sits a little off its text's baseline joins the line to its right.
    lone = [ln for ln in lines if ''.join(c['text'] for c in ln['chars']).strip() in ('o', '•', '\uf0b7', '\uf0a7', '\uf0d8')
            and len([c for c in ln['chars'] if c['text'].strip()]) == 1]
    for ln in lone:
        g = next(c for c in ln['chars'] if c['text'].strip())
        target = min((o for o in lines if o is not ln and o not in lone and abs(o['mid'] - ln['mid']) < 9
                      and min(c['x0'] for c in o['chars']) > g['x1']),
                     key=lambda o: abs(o['mid'] - ln['mid']), default=None)
        if target is not None:
            target['chars'].append(g)
            lines.remove(ln)
    # A line that sits far to the right in its own column (a table) is split on big gaps.
    out = []
    for ln in lines:
        cs = sorted(ln['chars'], key=lambda c: c['x0'])
        cur = [cs[0]]
        for c in cs[1:]:
            if c['x0'] - cur[-1]['x1'] > 40:
                out.append(cur)
                cur = [c]
            else:
                cur.append(c)
        out.append(cur)
    res = []
    for cs in out:
        if all(c['text'].strip() == '' for c in cs):
            continue
        main = [c for c in cs if c['text'].strip()]
        size = max(c['size'] for c in main)
        body = [c for c in main if c['size'] >= size - 0.5]
        res.append({
            'chars': cs,
            'x0': min(c['x0'] for c in main),
            'x1': max(c['x1'] for c in main),
            'top': min(c['top'] for c in body),
            'bottom': max(c['bottom'] for c in body),
            'size': size,
            'bold': all(is_bold(c) for c in body if c['text'].strip() and c['fontname'].find('Wingdings') < 0
                        and c['fontname'].find('Courier') < 0 and c['fontname'].find('Symbol') < 0),
        })
    res.sort(key=lambda l: (round(l['top'] / 3), l['x0']))
    return res


def merge_boxes(boxes, gap=8):
    boxes = [list(b) for b in boxes]
    changed = True
    while changed:
        changed = False
        out = []
        while boxes:
            b = boxes.pop()
            i = 0
            while i < len(boxes):
                o = boxes[i]
                if b[0] - gap < o[2] and o[0] - gap < b[2] and b[1] - gap < o[3] and o[1] - gap < b[3]:
                    b = [min(b[0], o[0]), min(b[1], o[1]), max(b[2], o[2]), max(b[3], o[3])]
                    boxes.pop(i)
                    changed = True
                else:
                    i += 1
            out.append(b)
        boxes = out
    return boxes


def figure_boxes(page):
    """Areas of the page that are pictures, tables or drawings rather than running text."""
    W = page.width
    cands = []
    for im in page.images:
        w, h = im['x1'] - im['x0'], im['bottom'] - im['top']
        if w > 45 and h > 45 or w * h > 4000:
            cands.append((im['x0'], im['top'], im['x1'], im['bottom'], 'img'))
    graphics = []
    for r in page.rects:
        w, h = r['width'], r['height']
        fill = color_key(r.get('non_stroking_color'))
        if r['top'] > FOOTER_TOP:
            continue
        if w > W * 0.6 and h < 30 and r.get('fill'):
            continue  # section bar
        if close(fill, CAUTION_FILL):
            continue  # caution box and the highlight behind its lines
        if w < 1 and h < 1:
            continue
        graphics.append((r['x0'], r['top'], r['x1'], r['bottom']))
    for c in page.curves:
        graphics.append((c['x0'], c['top'], c['x1'], c['bottom']))
    for ln in page.lines:
        if ln['top'] > FOOTER_TOP:
            continue
        graphics.append((ln['x0'], ln['top'], ln['x1'], ln['bottom']))
    clusters = merge_boxes(graphics, gap=6)
    for b in clusters:
        w, h = b[2] - b[0], b[3] - b[1]
        members = [g for g in graphics if g[0] >= b[0] - 1 and g[2] <= b[2] + 1 and g[1] >= b[1] - 1 and g[3] <= b[3] + 1]
        n = len(members)
        # A plain frame around text (a caution or note box) is not a figure: every
        # piece of it lies along the box's edges.
        interior = [g for g in members
                    if g[0] > b[0] + 4 and g[2] < b[2] - 4 and g[1] > b[1] + 4 and g[3] < b[3] - 4]
        spans = [g for g in members if (g[2] - g[0]) < (b[2] - b[0]) - 8 and (g[3] - g[1]) < (b[3] - b[1]) - 8
                 and not (g[0] <= b[0] + 4 or g[2] >= b[2] - 4 or g[1] <= b[1] + 4 or g[3] >= b[3] - 4)]
        if not interior and not spans:
            continue
        if w * h > 9000 and h > 30 and n >= 3:
            cands.append((b[0], b[1], b[2], b[3], 'draw'))
        elif w * h > 20000 and h > 50 and w > 120:
            cands.append((b[0], b[1], b[2], b[3], 'draw'))
    boxes = merge_boxes([c[:4] for c in cands], gap=10)
    return [b for b in boxes if (b[2] - b[0]) > 30 and (b[3] - b[1]) > 20]


def inside(line, box, frac=0.6):
    cx = (line['x0'] + line['x1']) / 2
    cy = (line['top'] + line['bottom']) / 2
    if not (box[1] - 2 <= cy <= box[3] + 2):
        return False
    ov = max(0, min(line['x1'], box[2]) - max(line['x0'], box[0]))
    return ov >= frac * max(1, line['x1'] - line['x0']) or box[0] <= cx <= box[2]


class Builder:
    def __init__(self, pdf_path):
        self.pdf_path = pdf_path
        self.pdf = pdfplumber.open(pdf_path)
        self.protocols = []
        self.cur = None
        self.figs = []          # (name, page, box)
        self.fig_dir = os.path.join(OUT, 'fig')

    # ---- protocol bookkeeping -------------------------------------------------
    def start(self, title, page, peds_icon=False):
        title = re.sub(r'\s+', ' ', title).strip()
        m = re.match(r'^(\d+)\.\s?(\d+)([AP]?)\s+(.*)$', title)
        if m:
            number = f'{m.group(1)}.{m.group(2)}{m.group(3)}'
            name = m.group(4).strip()
            section = m.group(1)
        else:
            number, name, section = '', title, 'R'
        if self.cur and self.cur['title_raw'] == title:
            return  # the same title repeated on a continuation page
        # A protocol number that repeats for a second part (2.2 Allergic reaction / 2.2 Anaphylaxis).
        base = number or re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')
        pid = base
        n = 2
        while any(p['id'] == pid for p in self.protocols):
            pid = f'{base}-{n}'
            n += 1
        name_t = titlecase(name)
        upper = name.upper()
        if number.endswith('P') or ('PEDIATRIC' in upper and 'ADULT' not in upper) or upper.startswith('NEWBORN') or 'BABY' in upper:
            pop = 'peds'
        elif number.endswith('A') or ('ADULT' in upper and 'PEDIATRIC' not in upper):
            pop = 'adult'
        else:
            pop = 'both'
        self.cur = {
            'id': pid, 'number': number, 'title': name_t, 'title_raw': title,
            'section': section, 'pop': pop, 'pages': [page, page], 'blocks': [],
        }
        self.protocols.append(self.cur)

    def add(self, block, page):
        if not self.cur:
            return
        self.cur['pages'][1] = max(self.cur['pages'][1], page)
        self.cur['blocks'].append(block)

    # ---- per page ------------------------------------------------------------
    def run(self):
        os.makedirs(self.fig_dir, exist_ok=True)
        for f in os.listdir(self.fig_dir):
            os.remove(os.path.join(self.fig_dir, f))
        for pno, page in enumerate(self.pdf.pages, start=1):
            if pno in (1, 3, 4, 5):
                continue  # cover and table of contents
            self.page(pno, page)
        self.finish()

    def page(self, pno, page):
        lines = group_lines(page.chars)
        # Bars and caution highlights
        bars, cautions = [], []
        for r in page.rects:
            fill = color_key(r.get('non_stroking_color'))
            if r['width'] > page.width * 0.6 and 9 <= r['height'] < 30:
                bars.append((r, fill))
            if close(fill, CAUTION_FILL):
                cautions.append((r['x0'], r['top'], r['x1'], r['bottom']))
        icons = []
        for im in page.images:
            h = image_hash(im)
            if h in (ICON_PHONE, ICON_PEDS, ICON_FLAG):
                icons.append((h, im))

        if pno == 2:
            self.start('LEGEND', pno)
        if pno == 245:
            self.start('APPENDIX – ASSESSMENT REFERENCE', pno)

        figs = figure_boxes(page)
        body_area = page.width * (FOOTER_TOP - 40)
        fig_area = sum((b[2] - b[0]) * (b[3] - b[1]) for b in figs)
        if len(figs) >= 5 or fig_area > 0.45 * body_area:
            # A flowchart or chart page: keep it whole, from its first drawing down.
            title_bottom = max([ln['bottom'] for ln in lines if ln['size'] >= 15] or [30])
            top = max(title_bottom + 4, min(b[1] for b in figs))
            figs = [[30, top, page.width - 30, max(b[3] for b in figs)]]
        # Titles inside a figure (the legend table, big charts) stay with the figure.
        flow = []
        fig_items = []
        for b in figs:
            fig_items.append({'kind': 'fig', 'top': b[1], 'box': b, 'text': []})
        for ln in lines:
            if ln['top'] > FOOTER_TOP - 4:
                continue
            host = next((f for f in fig_items if inside(ln, f['box'])), None)
            if host is not None and ln['size'] < 15:
                host['text'].append(line_html(ln['chars'])[1])
                continue
            flow.append({'kind': 'line', 'top': ln['top'], 'ln': ln})
        flow.extend(fig_items)
        flow.sort(key=lambda it: (it['top'], it.get('ln', {}).get('x0', 0)))

        i = 0
        while i < len(flow):
            it = flow[i]
            if it['kind'] == 'fig':
                self.emit_fig(pno, page, it)
                i += 1
                continue
            ln = it['ln']
            h, p = line_html(ln['chars'])
            if not p:
                i += 1
                continue
            # Title bar (16 pt bold); a long title wraps onto a second line.
            if ln['size'] >= 15 and ln['bold']:
                title = p
                j = i + 1
                while j < len(flow) and flow[j]['kind'] == 'line' and flow[j]['ln']['size'] >= 15 \
                        and flow[j]['ln']['top'] - ln['bottom'] < 30:
                    title += ' ' + line_html(flow[j]['ln']['chars'])[1]
                    ln = flow[j]['ln']
                    j += 1
                if pno == 6 or title.upper() in ('PREFACE',):
                    self.start('PREFACE', pno)
                elif pno != 2:
                    self.start(title, pno)
                if self.cur and any(icon[0] == ICON_PEDS and abs(icon[1]['top'] - it['top']) < 20 for icon in icons):
                    self.cur['pop'] = 'peds' if self.cur['pop'] != 'both' else 'both'
                i = j
                continue
            # Section bar
            kind = label_kind(p) if (ln['bold'] and ln['size'] >= 11.5) or p.strip() in ('EMT', 'PARAMEDIC & MICN', 'PEARLS') else None
            if kind:
                self.add({'t': 'h', 'k': kind, 'text': p}, pno)
                i += 1
                continue
            self.add_text_line(pno, ln, h, p, cautions, icons)
            i += 1

    def add_text_line(self, pno, ln, h, p, cautions, icons):
        cy = (ln['top'] + ln['bottom']) / 2
        caution = any(c[1] - 2 <= cy <= c[3] + 2 and c[0] - 2 <= ln['x0'] <= c[2] for c in cautions)
        phone = any(ic[0] == ICON_PHONE and ic[1]['top'] - 8 <= cy <= ic[1]['bottom'] + 8 for ic in icons)
        m = MARKER_RE.match(p)
        blocks = self.cur['blocks'] if self.cur else []
        last = blocks[-1] if blocks else None
        if m:
            marker = m.group(1)
            hm = re.match(r'^(<b>)?' + re.escape(html.escape(marker)) + r'\s*', h)
            if hm:
                h_body = ('<b>' if hm.group(1) else '') + h[hm.end():]
            else:
                h_body = h
            if marker in BULLET_CHARS:
                marker = '•' if marker in 'o•▪■' else ('–' if marker in '–-' else marker)
            body_chars = [c for c in sorted(ln['chars'], key=lambda c: c['x0']) if c['text'].strip()]
            tx = ln['x0']
            seen = ''
            for c in body_chars:
                if len(seen.replace(' ', '')) >= len(marker.replace(' ', '')) and c['x0'] > ln['x0'] + 1:
                    tx = c['x0']
                    break
                seen += c['text']
            block = {'t': 'li', 'm': marker, 'x': round(ln['x0']), 'tx': tx, 'html': h_body,
                     'y': ln['bottom'], 'pg': pno}
            if caution:
                block['c'] = 1
            if phone:
                block['call'] = 1
            self.add(block, pno)
            return
        # Continuation of the previous step or paragraph.
        if last and last.get('t') in ('li', 'p') and last.get('pg') == pno \
                and -6 < ln['top'] - last['y'] < ln['size'] * 0.6 + 4 \
                and ln['x0'] >= last.get('tx', last['x']) - 3 \
                and not (ln['bold'] and not last['html'].rstrip().endswith(('</b>',)) and last['t'] == 'li'
                         and ln['x0'] <= last['x'] + 2):
            last['html'] += ' ' + h
            last['y'] = ln['bottom']
            if caution:
                last['c'] = 1
            if phone:
                last['call'] = 1
            return
        if ln['bold'] and len(p) < 90:
            block = {'t': 'sub', 'html': h, 'x': round(ln['x0']), 'tx': ln['x0'], 'y': ln['bottom'], 'pg': pno}
        else:
            block = {'t': 'p', 'html': h, 'x': round(ln['x0']), 'tx': ln['x0'], 'y': ln['bottom'], 'pg': pno}
        if caution:
            block['c'] = 1
        if phone:
            block['call'] = 1
        self.add(block, pno)

    def emit_fig(self, pno, page, it):
        x0, top, x1, bottom = it['box']
        pad = 4
        x0, top = max(0, x0 - pad), max(0, top - pad)
        x1, bottom = min(page.width, x1 + pad), min(FOOTER_TOP, bottom + pad)
        name = f'p{pno:03d}-{len([f for f in self.figs if f[1] == pno]) + 1}.webp'
        self.figs.append((name, pno, (x0, top, x1, bottom)))
        alt = ' '.join(t for t in it['text'] if t).strip()
        block = {'t': 'fig', 'src': name, 'pg': pno,
                 'w': round(x1 - x0), 'h': round(bottom - top), 'alt': alt}
        if not self.cur:
            return
        self.add(block, pno)

    def render_figs(self):
        tmp = tempfile.mkdtemp()
        try:
            for name, pno, (x0, top, x1, bottom) in self.figs:
                s = FIG_DPI / 72
                base = os.path.join(tmp, 'crop')
                subprocess.run([
                    'pdftoppm', '-r', str(FIG_DPI), '-f', str(pno), '-l', str(pno), '-png', '-singlefile',
                    '-x', str(int(x0 * s)), '-y', str(int(top * s)),
                    '-W', str(int((x1 - x0) * s)), '-H', str(int((bottom - top) * s)),
                    self.pdf_path, base,
                ], check=True)
                with Image.open(base + '.png') as im:
                    im.convert('RGB').save(os.path.join(self.fig_dir, name), 'WEBP', quality=82, method=6)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def finish(self):
        for p in self.protocols:
            for b in p['blocks']:
                b.pop('tx', None)
                for k in ('y', 'pg', 'x'):
                    if k == 'x' and b.get('t') == 'li':
                        continue
                    if k == 'pg' and b.get('t') == 'fig':
                        continue
                    b.pop(k, None)
            # Indent level of each step, from its x position within the protocol.
            xs = sorted({b['x'] for b in p['blocks'] if b.get('t') == 'li'})
            levels = []
            for x in xs:
                if not levels or x - levels[-1] > 8:
                    levels.append(x)
            for b in p['blocks']:
                if b.get('t') == 'li':
                    x = b.pop('x')
                    lvl = max(i for i, lx in enumerate(levels) if x >= lx - 8) if levels else 0
                    if lvl:
                        b['d'] = min(lvl, 4)
            del p['title_raw']
            mark_levels(p)
        self.render_figs()


SMALL = {'and', 'or', 'of', 'the', 'for', 'to', 'in', 'a', 'via', 'with', 'on', 'by'}
KEEP = {'COPD', 'BRUE', 'TXA', 'VAD', 'POLST', 'DNR', 'CPAP', 'BIPAP', 'ECG', 'MCI', 'IV', 'PEEP', 'ALS',
        'BLS', 'MICN', 'CTM', '(CPAP/BIPAP)', '(TXA)', '(BRUE)', '(VAD)', '(PEEP)'}


def titlecase(s):
    words = s.split(' ')
    out = []
    for i, w in enumerate(words):
        core = w.strip('()/,')
        if w.upper() in KEEP or core.upper() in KEEP:
            out.append(w.replace('BIPAP', 'BiPAP').replace('CRICTM', 'Cric™'))
            continue
        parts = re.split(r'([/\-(])', w.lower())
        parts = [pt if (pt in SMALL and i > 0) or not pt else pt[0].upper() + pt[1:] for pt in parts]
        out.append(''.join(parts))
    t = ' '.join(out)
    t = re.sub(r'\b(Copd|Txa|Brue|Vad|Polst|Dnr|Cpap|Ecg|Mci|Peep|Iv)\b', lambda m: m.group(1).upper(), t)
    t = t.replace('Bipap', 'BiPAP').replace('Control-Crictm', 'Control-Cric™').replace('Casuality', 'Casualty')
    return t


ALS_KINDS = ('als', 'cf')


def mark_levels(p):
    """Work out what an EMT sees, once, so the app never has to.

    Every block gets e=1 when it is outside a Paramedic or Communication failure
    section (EMT, shared, Pearls or unlabelled text), and s=<kind> for the section it
    sits in. The protocol gets alsOnly when the state marks it "ALS only" or when all
    of it sits under Paramedic headings, and hiddenForEmt, the number of lines an EMT
    does not see (red-flag cautions are always shown, so they are not counted).
    """
    show, sec = True, None
    for b in p['blocks']:
        if b['t'] == 'h':
            show = b['k'] not in ALS_KINDS
            sec = b['k']
        if show:
            b['e'] = 1
        if sec:
            b['s'] = sec
    blocks = p['blocks']
    first = blocks[0] if blocks else None
    p['alsOnly'] = 'ALS ONLY' in p['title'].upper() or bool(
        first and first['t'] == 'h' and first['k'] in ALS_KINDS
        and not any(b['t'] == 'h' and b['k'] in ('emt', 'ab') for b in blocks))
    p['hiddenForEmt'] = sum(1 for b in blocks if not b.get('e') and not b.get('c') and b['t'] != 'h')


INDEX_FIELDS = ('id', 'number', 'title', 'section', 'pop', 'pages', 'alsOnly', 'hiddenForEmt')


def write_data(doc):
    """index.json (small, read at start-up), p/<id>.json (one protocol, read when
    opened) and protocols.json (everything, read in the background for search)."""
    data = os.path.join(OUT, 'data')
    shutil.rmtree(os.path.join(data, 'p'), ignore_errors=True)
    os.makedirs(os.path.join(data, 'p'), exist_ok=True)
    dump = lambda obj, path: json.dump(obj, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    meta = {k: v for k, v in doc.items() if k != 'protocols'}
    index = []
    for p in doc['protocols']:
        entry = {k: p[k] for k in INDEX_FIELDS}
        # Figures and whether an EMT sees them, for the reference cards.
        figs = {b['src']: 1 if (b.get('e') or b.get('c')) else 0 for b in p['blocks'] if b['t'] == 'fig'}
        if figs:
            entry['figs'] = figs
        index.append(entry)
        dump(p, os.path.join(data, 'p', f"{p['id']}.json"))
    dump({**meta, 'protocols': index}, os.path.join(data, 'index.json'))
    dump(doc, os.path.join(data, 'protocols.json'))


def main():
    if len(sys.argv) < 2:
        sys.exit('usage: build_protocols.py path/to/protocols.pdf')
    src = sys.argv[1]
    b = Builder(src)
    b.run()
    os.makedirs(os.path.join(OUT, 'data'), exist_ok=True)
    doc = {
        'source': 'New Jersey EMS Clinical Practice Protocols & Guidelines',
        'version': VERSION,
        'url': SOURCE_URL,
        'pages': len(b.pdf.pages),
        'pdf': PDF_NAME,
        'sections': SECTIONS,
        # Size of the optional offline download (figures + PDF), shown in Settings.
        'extrasBytes': os.path.getsize(src) + sum(
            os.path.getsize(os.path.join(b.fig_dir, f)) for f in os.listdir(b.fig_dir)),
        'protocols': b.protocols,
    }
    write_data(doc)
    dst = os.path.join(OUT, PDF_NAME)
    for old in os.listdir(OUT):
        if old.endswith('.pdf') and old != PDF_NAME:
            os.remove(os.path.join(OUT, old))
    if not (os.path.exists(dst) and os.path.samefile(src, dst)):
        shutil.copyfile(src, dst)
    print(f'{len(b.protocols)} protocols, {len(b.figs)} figures')


if __name__ == '__main__':
    main()
