/* eslint-disable @typescript-eslint/no-explicit-any */
// Builds a pdfmake document definition from the DocumentModel.
// Pure function (no DOM / no pdfmake import) so it can be rendered in the browser AND tested in Node.
import type { Block, DocumentModel } from '../../../shared/types';
import { parseRuns } from '../../../shared/richtext';

export const COLORS = {
  navy: '#1F3864',
  accent: '#A67C1F',
  accentSoft: '#F6EFE0',
  ink: '#222222',
  muted: '#555555',
  line: '#C9C9C9',
  zebra: '#E8ECF4',
  codeBg: '#F2F4F8',
  tint1: '#E8ECF4',
  tint2: '#F6EFE0',
};

export const PAGE = { w: 595.28, h: 841.89, mx: 56, my: 64 };
const CW = Math.floor(PAGE.w - PAGE.mx * 2); // content width = 483

// Characters Courier (WinAnsi) cannot draw -> ASCII equivalents
function monoSafe(s: string): string {
  return s
    .replace(/[→⇒➜]/g, '->').replace(/[←]/g, '<-').replace(/[↔]/g, '<->')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...')
    .replace(/[≤]/g, '<=').replace(/[≥]/g, '>=').replace(/[≠]/g, '!=')
    .replace(/\t/g, '  ')
    .replace(/[^\x09\x0A\x20-\x7E -ÿ•–—]/g, '?');
}

// Roboto (bundled with pdfmake) has no arrows/check marks/emoji; map them so nothing renders as a empty box.
export function pdfSafe(s: string): string {
  return String(s)
    .replace(/\s*(?:->|=>|\u2192|\u21D2|\u279C|\u27F6|\u2794|\u21E8)\s*/g, ' \u203A ')
    .replace(/[\u2713\u2714\u2705]/g, '\u2022').replace(/[\u2717\u2718\u274C]/g, '\u00D7')
    .replace(/[\u2605\u2606]/g, '*').replace(/[\u25B6\u25BA\u25B8]/g, '\u203A').replace(/\u2190/g, '\u2039')
    .replace(/[\u2191]/g, '^').replace(/[\u2193]/g, 'v').replace(/\u2194/g, '<>')
    .replace(/[\u2018\u2019]/g, '\u2019').replace(/\u00A0/g, ' ')
    // anything still outside the glyph ranges Roboto covers is dropped (emoji, symbols)
    .replace(/[^\u0009\u000A\u0020-\u024F\u0370-\u03FF\u0400-\u04FF\u2010-\u2027\u2030-\u203A\u20AC\u2122\u2212\u2248\u2260\u2264\u2265\u221E\u25CF\u25CB\u25A0]/g, '')
    .replace(/ {2,}/g, ' ');
}
function deepSafe(node: any): any {
  if (Array.isArray(node)) return node.map(deepSafe);
  if (node && typeof node === 'object') {
    const mono = node.font === 'Mono' || node.style === 'code';
    const out: any = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === 'text' && typeof v === 'string') out[k] = mono ? v : pdfSafe(v);
      else if (k === 'image') out[k] = v;
      else out[k] = deepSafe(v);
    }
    return out;
  }
  return node;
}

function runs(text: string, base: any = {}): any[] {
  return parseRuns(text).map(r => {
    const o: any = { text: r.text, ...base };
    if (r.bold) o.bold = true;
    if (r.italic) o.italics = true;
    if (r.code) Object.assign(o, { font: 'Mono', fontSize: (base.fontSize || 10) - 1.1, background: COLORS.codeBg, color: COLORS.navy, text: monoSafe(r.text) });
    return o;
  });
}

function colWidths(headers: string[], rows: string[][]): number[] {
  // pdfmake fixed widths exclude cell padding (7 left + 7 right), so reserve it up front
  const total = CW - headers.length * 14 - 1;
  const w = headers.map((h, i) => {
    const longest = Math.max(h.length, ...rows.map(r => Math.min((r[i] || '').length, 70)));
    return Math.max(9, Math.sqrt(longest) * 6 + longest * 0.35);
  });
  const sum = w.reduce((a, b) => a + b, 0);
  const min = Math.min(44, total / headers.length - 4);
  let widths = w.map(x => Math.max(min, Math.round((total * x) / sum)));
  const diff = total - widths.reduce((a, b) => a + b, 0);
  const idx = widths.indexOf(Math.max(...widths));
  widths[idx] += diff;
  return widths;
}

export interface BuildOptions {
  images: Record<string, string>; // screenshot id -> data URL
  showEmptyPlaceholders: boolean;
  showAbstract?: boolean;
  showToc?: boolean;
  logo?: string | null;
}

export function buildDocDefinition(doc: DocumentModel, opts: BuildOptions): any {
  const { meta } = doc;
  let figureNo = 0;
  let tableNo = 0;

  // ---------- blocks ----------
  function blockToPdf(b: Block): any[] {
    switch (b.type) {
      case 'h3':
        return [{ text: b.text, style: 'h3', headlineLevel: 2 }];
      case 'p':
        return [{ text: runs(b.text), style: 'p' }];
      case 'bullets':
        return [{ ul: b.items.map(i => ({ text: runs(i), style: 'li' })), markerColor: COLORS.accent, margin: [10, 0, 0, 8] }];
      case 'numbered':
        return [{ ol: b.items.map(i => ({ text: runs(i), style: 'li' })), markerColor: COLORS.accent, margin: [10, 0, 0, 8] }];
      case 'table': {
        const widths = colWidths(b.headers, b.rows);
        const out: any[] = [{
          table: {
            headerRows: 1, dontBreakRows: true, widths,
            body: [
              b.headers.map(h => ({ text: runs(h, { bold: true, color: '#FFFFFF' }), style: 'th' })),
              ...b.rows.map(r => r.map(c => ({ text: runs(c), style: 'td' }))),
            ],
          },
          layout: {
            hLineWidth: (i: number, node: any) => (i === 0 || i === node.table.body.length ? 0.9 : i === 1 ? 0 : 0.4),
            vLineWidth: () => 0,
            hLineColor: (i: number, node: any) => (i === node.table.body.length ? COLORS.navy : COLORS.line),
            paddingLeft: () => 7, paddingRight: () => 7, paddingTop: () => 4.5, paddingBottom: () => 4.5,
            fillColor: (row: number) => (row === 0 ? COLORS.navy : row % 2 === 0 ? COLORS.zebra : null),
          },
          margin: [0, 2, 0, b.caption ? 3 : 10],
        }];
        if (b.caption) out.push({ text: `Table ${++tableNo}: ${b.caption}`, style: 'caption', margin: [0, 0, 0, 10] });
        return b.rows.length <= 8 ? [{ unbreakable: true, stack: out }] : out;
      }
      case 'callout':
        return [{
          table: { widths: ['*'], body: [[{ stack: [
            ...(b.title ? [{ text: b.title.toUpperCase(), style: 'calloutTitle' }] : []),
            { text: runs(b.text, { fontSize: 10 }), style: 'calloutText' },
          ], margin: [4, 2, 4, 2] }]] },
          unbreakable: true,
          layout: {
            hLineWidth: () => 0, vLineWidth: (i: number) => (i === 0 ? 3.5 : 0), vLineColor: () => COLORS.accent,
            fillColor: () => COLORS.accentSoft, paddingLeft: () => 12, paddingRight: () => 12, paddingTop: () => 8, paddingBottom: () => 8,
          },
          margin: [0, 4, 0, 12],
        }];
      case 'code': {
        const lines = monoSafe(b.text).split('\n');
        const out: any[] = [{
          unbreakable: lines.length <= 32,
          table: { widths: ['*'], body: [[{ text: lines.join('\n'), style: 'code', preserveLeadingSpaces: true }]] },
          layout: {
            hLineWidth: () => 0.5, vLineWidth: (i: number) => (i === 0 ? 3 : 0.5), hLineColor: () => COLORS.line, vLineColor: (i: number) => (i === 0 ? COLORS.navy : COLORS.line),
            fillColor: () => COLORS.codeBg, paddingLeft: () => 10, paddingRight: () => 10, paddingTop: () => 8, paddingBottom: () => 8,
          },
          margin: [0, 2, 0, b.caption ? 3 : 10],
        }];
        if (b.caption) out.push({ text: monoSafe(b.caption), style: 'caption', margin: [0, 0, 0, 10] });
        return out;
      }
      case 'flow': {
        const steps = b.steps;
        const perRow = steps.length <= 4 ? steps.length : Math.ceil(steps.length / Math.ceil(steps.length / 4));
        const rows: any[] = [];
        for (let i = 0; i < steps.length; i += perRow) {
          const chunk = steps.slice(i, i + perRow);
          const cells: any[] = [];
          const widths: any[] = [];
          chunk.forEach((s, k) => {
            const n = i + k + 1;
            cells.push({
              stack: [
                { text: String(n), style: 'flowNo' },
                { text: s.label, style: 'flowLabel' },
                ...(s.detail ? [{ text: s.detail, style: 'flowDetail' }] : []),
              ],
            });
            widths.push('*');
            if (k < chunk.length - 1) { cells.push({ text: '→', style: 'flowArrow' }); widths.push(16); }
          });
          // pad the last row so boxes keep the same width as the full rows
          for (let pad = chunk.length; pad < perRow; pad++) { cells.push({ text: '' }); widths.push(16); cells.push({ text: '' }); widths.push('*'); }
          rows.push({
            table: { widths, body: [cells] },
            layout: {
              hLineWidth: (i2: number, node: any) => (i2 === 0 || i2 === node.table.body.length ? 0 : 0),
              vLineWidth: () => 0,
              fillColor: (_r: number, _n: any, c: number) => (c % 2 === 0 && cells[c]?.stack ? COLORS.tint1 : null),
              paddingLeft: (c: number) => (c % 2 === 0 ? 7 : 0), paddingRight: (c: number) => (c % 2 === 0 ? 7 : 0), paddingTop: () => 8, paddingBottom: () => 8,
            },
            margin: [0, 0, 0, 5],
          });
        }
        return [{
          unbreakable: true,
          stack: [
            ...(b.title ? [{ text: b.title, style: 'flowTitle' }] : []),
            { stack: rows, margin: [0, 2, 0, 9] },
          ],
        }];
      }
      case 'screenshot': {
        const img = opts.images[b.id];
        figureNo++;
        const cap = { text: `Figure ${figureNo}: ${b.caption || b.title}`, style: 'caption', margin: [0, 4, 0, 12] };
        if (img) {
          return [{ unbreakable: true, stack: [{ image: img, fit: [CW, 330], alignment: 'center' }, cap] }];
        }
        if (!opts.showEmptyPlaceholders) { figureNo--; return []; }
        return [{
          unbreakable: true,
          stack: [{
            table: { widths: ['*'], body: [[{
              stack: [
                { text: 'SCREENSHOT PLACEHOLDER', style: 'phLabel' },
                { text: b.title, style: 'phTitle' },
                { text: b.instruction, style: 'phText' },
              ], margin: [0, 34, 0, 34], alignment: 'center',
            }]] },
            layout: {
              hLineWidth: () => 1, vLineWidth: () => 1, hLineColor: () => '#98A8C4', vLineColor: () => '#98A8C4',
              hLineStyle: () => ({ dash: { length: 4, space: 3 } }), vLineStyle: () => ({ dash: { length: 4, space: 3 } }),
              fillColor: () => '#FAFBFD', paddingLeft: () => 24, paddingRight: () => 24,
            },
          }, cap],
        }];
      }
    }
    return [];
  }

  // ---------- title page ----------
  const chips = meta.techChips.filter(Boolean);
  const titleSize = meta.title.length > 46 ? 27 : meta.title.length > 30 ? 31 : 36;
  // details table rows: fixed order, empty values are skipped (rule 4)
  const metaRows: any[][] = [];
  const addMetaRow = (k: string, v: string) => {
    if (!v || !v.trim()) return; // skip empty/whitespace rows (rule 4)
    metaRows.push([
      { text: k.toUpperCase(), style: 'metaKey', margin: [0, 0, 0, 0] },
      { text: v, style: 'metaVal', margin: [6, 0, 0, 0] }, // rule 8: 6pt left margin on values
    ]);
  };
  addMetaRow('Prepared by', meta.preparedBy);
  addMetaRow('Roll No.', meta.rollNo);
  addMetaRow('Subject', meta.subject);
  addMetaRow('Organization', meta.organization);

  const logo = opts.logo;
  const titleTop = 195;

  const titlePage: any[] = [
    {
      canvas: [
        // left brand bar
        { type: 'rect', x: 0, y: 0, w: 14, h: PAGE.h, color: COLORS.navy },
        { type: 'rect', x: 14, y: 0, w: 4, h: PAGE.h, color: COLORS.accent },
        // geometric decoration, top right
        { type: 'polyline', closePath: true, color: COLORS.tint1, points: [{ x: PAGE.w, y: 0 }, { x: PAGE.w - 330, y: 0 }, { x: PAGE.w, y: 330 }] },
        { type: 'polyline', closePath: true, color: COLORS.tint2, points: [{ x: PAGE.w, y: 0 }, { x: PAGE.w - 210, y: 0 }, { x: PAGE.w, y: 210 }] },
        { type: 'polyline', closePath: true, color: COLORS.accent, points: [{ x: PAGE.w, y: 0 }, { x: PAGE.w - 100, y: 0 }, { x: PAGE.w, y: 100 }] },
        { type: 'polyline', closePath: true, color: COLORS.navy, points: [{ x: PAGE.w, y: 0 }, { x: PAGE.w - 46, y: 0 }, { x: PAGE.w, y: 46 }] },
        // bottom rule
        { type: 'line', x1: 72, y1: PAGE.h - 62, x2: PAGE.w - 56, y2: PAGE.h - 62, lineWidth: 0.6, lineColor: COLORS.line },
      ],
      absolutePosition: { x: 0, y: 0 },
    },
  ];
  titlePage.push({ text: (meta.documentType || 'Project Documentation').toUpperCase(), style: 'coverLabel', characterSpacing: 3, absolutePosition: { x: 72, y: 165 } });
  titlePage.push({ canvas: [{ type: 'rect', x: 0, y: 0, w: 54, h: 4, color: COLORS.accent }], absolutePosition: { x: 72, y: 187 } });
  titlePage.push({
    stack: [
      { text: meta.title, fontSize: titleSize, bold: true, color: COLORS.navy, lineHeight: 1.12 },
      { text: meta.subtitle, fontSize: 13.5, color: COLORS.muted, lineHeight: 1.35, margin: [0, 16, 0, 0] },
      ...(chips.length ? [{ text: chips.join('   •   '), fontSize: 9.5, color: COLORS.accent, bold: true, margin: [0, 26, 0, 0], lineHeight: 1.5 }] : []),
    ],
    absolutePosition: { x: 72, y: titleTop }, width: PAGE.w - 72 - 80,
  });
  // university logo - rounded, centered in the empty middle space
  if (logo) {
    const box = 140;
    const x = (PAGE.w - box) / 2;
    const y = 395;
    titlePage.push({ image: logo, fit: [box - 10, box - 10], absolutePosition: { x: x + 5, y: y + 5 } });
    titlePage.push({ text: 'University Of Sargodha', fontSize: 14, bold: true, color: COLORS.navy, alignment: 'center', absolutePosition: { x: 72, y: y + box + 14 }, width: PAGE.w - 144 });
    titlePage.push({ text: 'Department Of Information Technology', fontSize: 11.5, bold: true, color: COLORS.muted, alignment: 'center', absolutePosition: { x: 72, y: y + box + 34 }, width: PAGE.w - 144 });
  }
  // ---------- details table (normal flow) ----------
  if (metaRows.length) {
    // restructure: estimate the wrapped height of every row so the table always ends a fixed
    // gap above the footer band, i.e. it stays inside the free space of the title page only
    const FOOTER_BAND = PAGE.h - 62; // cover bottom rule
    const GAP_ABOVE_FOOTER = 36;
    const rowEstimate = (v: string) => {
      const wrappedLines = Math.max(1, Math.ceil(v.length / 36)); // ~36 chars fit the value column at 12.5pt
      return 16 + wrappedLines * 19.5; // padding 8+8 + 12.5pt text at lineHeight 1.3 (measured ~19.3pt/line)
    };
    let tableHeight = 2.8; // top rule 1.8pt + bottom rule 1pt
    for (const r of metaRows) tableHeight += rowEstimate(String(r[1].text));
    const spacerTopFlow = Math.max(80, FOOTER_BAND - GAP_ABOVE_FOOTER - tableHeight - PAGE.my);
    titlePage.push({ text: '', margin: [0, spacerTopFlow, 0, 0] } as any);
    // ONE real pdfmake table, normal flow, centred, no absolutePosition, no background canvas (rules 1-2, 6)
    titlePage.push({
      table: { widths: [112, '*'], body: metaRows },
      layout: {
        // design v3: info-card — navy top/bottom border (1.2pt), hairline separators in line colour,
        // faint outer side borders so table looks like a real card, tinted label column, no divider
        hLineWidth: (i: number, node: any) => (i === 0 || i === node.table.body.length ? 1.2 : 0.4),
        hLineColor: (i: number, node: any) => (i === 0 || i === node.table.body.length ? COLORS.navy : COLORS.line),
        vLineWidth: (i: number) => (i === 0 || i === 2 ? 0.6 : (i === 1 ? 0.6 : 0)),
        vLineColor: () => COLORS.line,
        paddingLeft: () => 14,
        paddingRight: () => 14,
        paddingTop: () => 10,
        paddingBottom: () => 10,
        fillColor: (_row: number, _node: any, col: number) => (col === 0 ? COLORS.tint1 : null),
      },
      // rule 6: table ~390pt wide, centred (46pt left/right inside the 483pt content width)
      margin: [46, 0, 46, 0],
      // rule 10: rows must not split across pages
      unbreakable: true,
      // page break rides ON the table so no invisible filler node can spill onto a blank page
      pageBreak: 'after',
    } as any);
  } else {
    titlePage.push({ text: '', pageBreak: 'after' });
  }



  // ---------- optional front matter ----------
  const s = doc.stats;
  const tile = (value: string, label: string) => ({
    stack: [{ text: value, style: 'tileNo' }, { text: label.toUpperCase(), style: 'tileLabel' }], alignment: 'center',
  });
  const langs = s.languages.length;
  const glance = {
    table: { widths: ['*', '*', '*', '*'], body: [[
      tile(s.sourceFiles.toLocaleString('en-US'), 'Source files'),
      tile(s.linesOfCode >= 10000 ? `${(s.linesOfCode / 1000).toFixed(1)}k` : s.linesOfCode.toLocaleString('en-US'), 'Lines of code'),
      tile(String(langs), langs === 1 ? 'Language' : 'Languages'),
      tile(String(doc.sections.length), 'Chapters'),
    ]] },
    layout: { hLineWidth: () => 0, vLineWidth: (i: number) => (i === 0 || i === 4 ? 0 : 0.6), vLineColor: () => COLORS.tint2, fillColor: () => COLORS.tint1, paddingTop: () => 12, paddingBottom: () => 12 },
    margin: [0, 6, 0, 18],
  };
  const front: any[] = [];
  if (opts.showAbstract) {
    front.push({ text: 'Abstract', style: 'frontH', margin: [0, 0, 0, 6] });
    front.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: CW, y2: 0, lineWidth: 1.2, lineColor: COLORS.accent }], margin: [0, 0, 0, 10] });
    front.push({ text: runs(doc.abstract || meta.subtitle), style: 'p', alignment: 'justify' });
    front.push(glance);
  }
  if (opts.showToc) {
    front.push({ text: 'Table of Contents', style: 'frontH', margin: [0, 16, 0, 6] });
    front.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: CW, y2: 0, lineWidth: 1.2, lineColor: COLORS.accent }], margin: [0, 0, 0, 6] });
    front.push({
      table: {
        widths: [26, '*', 30],
        body: doc.sections.map((sec, i) => [
          { text: String(i + 1).padStart(2, '0'), style: 'tocNo' },
          { text: sec.title, style: 'tocTitle', linkToDestination: `sec-${sec.key}` },
          { text: [{ pageReference: `sec-${sec.key}` }], style: 'tocPage', alignment: 'right' },
        ]),
      },
      layout: {
        hLineWidth: () => 0.6, vLineWidth: () => 0, hLineColor: () => COLORS.line,
        hLineStyle: () => ({ dash: { length: 1, space: 2.5 } }),
        paddingTop: () => 5.2, paddingBottom: () => 5.2, paddingLeft: () => 0, paddingRight: () => 0,
      },
    });
  }

  // ---------- chapters ----------
  const body: any[] = [];
  doc.sections.forEach((sec, i) => {
    const heading: any = {
      headlineLevel: 1,
      unbreakable: true,
      firstChapter: i === 0,
      stack: [
        {
          columns: [
            { text: String(i + 1).padStart(2, '0'), style: 'h1No', width: 38 },
            { text: sec.title, style: 'h1', id: `sec-${sec.key}` },
          ],
        },
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: CW, y2: 0, lineWidth: 1.2, lineColor: COLORS.accent }], margin: [0, 5, 0, 12] },
      ],
      margin: [0, i === 0 ? 0 : 20, 0, 0],
      ...(i === 0 && front.length ? { pageBreak: 'before' } : {}),
    };
    body.push(heading);
    for (const b of sec.blocks) body.push(...blockToPdf(b));
  });

  return {
    pageSize: 'A4',
    pageMargins: [PAGE.mx, PAGE.my, PAGE.mx, PAGE.my],
    info: { title: pdfSafe(meta.title), subject: pdfSafe(meta.subtitle), author: pdfSafe(meta.preparedBy || meta.organization || '') || undefined, creator: 'DocForge' },
    defaultStyle: { font: 'Roboto', fontSize: 10, color: COLORS.ink, lineHeight: 1.3 },
    header: (page: number) => {
      if (page === 1) return null;
      return {
        margin: [PAGE.mx, 26, PAGE.mx, 0],
        stack: [
          { columns: [{ text: pdfSafe(meta.title), style: 'head' }, { text: pdfSafe(meta.documentType || 'Project Documentation'), style: 'head', alignment: 'right' }] },
          { canvas: [{ type: 'line', x1: 0, y1: 4, x2: CW, y2: 4, lineWidth: 0.5, lineColor: COLORS.line }] },
        ],
      };
    },
    footer: (page: number, pages: number) => {
      if (page === 1) return null;
      return {
        margin: [PAGE.mx, 22, PAGE.mx, 0],
        columns: [
          { text: meta.organization, style: 'head' },
          { text: `Page ${page} of ${pages}`, style: 'head', alignment: 'right' },
        ],
      };
    },
    pageBreakBefore: (node: any, following: any[], _next: any[], previous: any[]) => {
      if (!previous.length) return false;
      if (node.firstChapter) return false; // never add a blank page between the cover and chapter 1
      if (node.headlineLevel === 1) return following.length < 3 && node.pageBreak !== 'before';
      if (node.headlineLevel === 2) return following.length < 2;
      return false;
    },
    content: deepSafe([...titlePage, ...front, ...body]),
    styles: {
      coverLabel: { fontSize: 10, bold: true, color: COLORS.accent },
      metaKey: { fontSize: 8.5, bold: true, color: COLORS.accent, characterSpacing: 1.4, alignment: 'left', margin: [0, 0, 0, 2] }, // design v3: tracked gold label inside tinted column
      metaVal: { fontSize: 12.5, color: COLORS.navy, bold: true, alignment: 'left', lineHeight: 1.25 }, // design v3: 12.5pt bold navy value
      frontH: { fontSize: 20, bold: true, color: COLORS.navy },
      h1No: { fontSize: 20, bold: true, color: COLORS.accent },
      h1: { fontSize: 20, bold: true, color: COLORS.navy },
      h3: { fontSize: 12.5, bold: true, color: COLORS.navy, margin: [0, 10, 0, 5] },
      p: { margin: [0, 0, 0, 6], lineHeight: 1.34 },
      li: { margin: [0, 0, 0, 2], lineHeight: 1.3 },
      th: { fontSize: 9, color: '#FFFFFF', bold: true },
      td: { fontSize: 9, lineHeight: 1.25 },
      caption: { fontSize: 8.5, italics: true, color: COLORS.muted, alignment: 'center' },
      calloutTitle: { fontSize: 8, bold: true, color: COLORS.accent, margin: [0, 0, 0, 3] },
      calloutText: { fontSize: 10, color: COLORS.navy, lineHeight: 1.35 },
      code: { font: 'Mono', fontSize: 8.4, lineHeight: 1.28, color: COLORS.navy },
      flowTitle: { fontSize: 9.5, bold: true, color: COLORS.muted, margin: [0, 2, 0, 5] },
      flowNo: { fontSize: 8, bold: true, color: COLORS.accent, margin: [0, 0, 0, 2] },
      flowLabel: { fontSize: 9.5, bold: true, color: COLORS.navy, lineHeight: 1.2 },
      flowDetail: { fontSize: 8.2, color: COLORS.muted, margin: [0, 2, 0, 0], lineHeight: 1.2 },
      flowArrow: { fontSize: 13, color: COLORS.accent, bold: true, alignment: 'center', margin: [0, 8, 0, 0] },
      phLabel: { fontSize: 8, bold: true, color: COLORS.accent, margin: [0, 0, 0, 6] },
      phTitle: { fontSize: 12, bold: true, color: COLORS.navy, margin: [0, 0, 0, 5] },
      phText: { fontSize: 9.5, color: COLORS.muted, italics: true, lineHeight: 1.35 },
      tileNo: { fontSize: 20, bold: true, color: COLORS.navy },
      tileLabel: { fontSize: 7.5, bold: true, color: COLORS.muted, margin: [0, 2, 0, 0] },
      tocNo: { fontSize: 10, bold: true, color: COLORS.accent },
      tocTitle: { fontSize: 11, color: COLORS.navy },
      tocPage: { fontSize: 10.5, color: COLORS.muted },
      head: { fontSize: 8, color: COLORS.muted },
    },
  };
}

// JetBrains Mono (bundled TTF) - pdfmake's browser build has no built-in Courier
export const MONO_FONT = { normal: 'Mono-Regular.ttf', bold: 'Mono-Bold.ttf', italics: 'Mono-Regular.ttf', bolditalics: 'Mono-Bold.ttf' };
