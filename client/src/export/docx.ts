/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, ImageRun, Packer, PageNumber, Paragraph, ShadingType,
  Table, TableCell, TableOfContents, TableRow, TextRun, WidthType, LevelFormat, VerticalAlign, TabStopType,
} from 'docx';
import type { Block, DocumentModel } from '../../../shared/types';
import { parseRuns } from '../../../shared/richtext';
import { fetchImageDataUrls } from './pdf';
const logoModules = (import.meta as any).glob('../assets/logo/uni-logo.png', { query: '?inline', import: 'default', eager: true });
const UNI_LOGO: string | null = (Object.values(logoModules)[0] as string) ?? null;

const NAVY = '1F3864', ACCENT = 'A67C1F', MUTED = '555555', LINE = 'C9C9C9', SOFT = 'F6EFE0', CODEBG = 'F2F4F8';
const FONT = 'Calibri';

function runs(text: string, base: { size?: number; color?: string; bold?: boolean } = {}): TextRun[] {
  return parseRuns(text).map(r => new TextRun({
    text: r.text,
    bold: r.bold || base.bold,
    italics: r.italic,
    font: r.code ? 'Consolas' : FONT,
    size: r.code ? (base.size ?? 22) - 2 : base.size ?? 22,
    color: r.code ? NAVY : base.color,
    shading: r.code ? { type: ShadingType.CLEAR, fill: CODEBG, color: 'auto' } : undefined,
  }));
}

const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };

function dataUrlToBytes(url: string): { bytes: Uint8Array; type: 'png' | 'jpg' } {
  const [head, b64] = url.split(',');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, type: /jpe?g/.test(head) ? 'jpg' : 'png' };
}
function imageSize(url: string): Promise<{ w: number; h: number }> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve({ w: 1200, h: 700 });
    img.src = url;
  });
}

export async function generateDocxBlob(doc: DocumentModel, opts: { showEmptyPlaceholders: boolean }): Promise<Blob> {
  const images = await fetchImageDataUrls(doc);
  const sizes: Record<string, { w: number; h: number }> = {};
  await Promise.all(Object.entries(images).map(async ([k, v]) => { sizes[k] = await imageSize(v); }));

  const numberingConfigs: any[] = [];
  let listCounter = 0;
  let figureNo = 0;
  let tableNo = 0;

  const body: (Paragraph | Table | TableOfContents)[] = [];
  const spacer = (after = 120) => new Paragraph({ spacing: { after }, children: [] });

  function blockToDocx(b: Block): (Paragraph | Table)[] {
    switch (b.type) {
      case 'h3':
        return [new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 220, after: 90 }, keepNext: true, children: [new TextRun({ text: b.text, bold: true, color: NAVY, size: 26, font: FONT })] })];
      case 'p':
        return [new Paragraph({ spacing: { after: 130, line: 300 }, children: runs(b.text) })];
      case 'bullets':
        return b.items.map(i => new Paragraph({ numbering: { reference: 'bullets', level: 0 }, spacing: { after: 50, line: 290 }, children: runs(i) }));
      case 'numbered': {
        const ref = `num-${++listCounter}`;
        numberingConfigs.push({ reference: ref, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] });
        return b.items.map(i => new Paragraph({ numbering: { reference: ref, level: 0 }, spacing: { after: 50, line: 290 }, children: runs(i) }));
      }
      case 'table': {
        const n = b.headers.length;
        const mk = (t: string, head: boolean, zebra: boolean) => new TableCell({
          width: { size: Math.floor(100 / n), type: WidthType.PERCENTAGE },
          shading: head ? { type: ShadingType.CLEAR, fill: NAVY, color: 'auto' } : zebra ? { type: ShadingType.CLEAR, fill: 'F6F8FB', color: 'auto' } : undefined,
          margins: { top: 70, bottom: 70, left: 110, right: 110 },
          borders: { top: noBorder, left: noBorder, right: noBorder, bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE } },
          children: [new Paragraph({ spacing: { line: 260 }, children: runs(t, { size: 18, color: head ? 'FFFFFF' : undefined, bold: head }) })],
        });
        const out: (Paragraph | Table)[] = [new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({ tableHeader: true, cantSplit: true, children: b.headers.map(h => mk(h, true, false)) }),
            ...b.rows.map((r, ri) => new TableRow({ cantSplit: true, children: r.map(c => mk(c, false, ri % 2 === 1)) })),
          ],
        })];
        out.push(b.caption
          ? new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60, after: 200 }, children: [new TextRun({ text: `Table ${++tableNo}: ${b.caption}`, italics: true, size: 18, color: MUTED, font: FONT })] })
          : spacer(160));
        return out;
      }
      case 'callout':
        return [new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [new TableRow({ cantSplit: true, children: [new TableCell({
            shading: { type: ShadingType.CLEAR, fill: SOFT, color: 'auto' },
            margins: { top: 120, bottom: 120, left: 200, right: 160 },
            borders: { top: noBorder, bottom: noBorder, right: noBorder, left: { style: BorderStyle.SINGLE, size: 24, color: ACCENT } },
            children: [
              ...(b.title ? [new Paragraph({ spacing: { after: 50 }, children: [new TextRun({ text: b.title.toUpperCase(), bold: true, size: 16, color: ACCENT, font: FONT })] })] : []),
              new Paragraph({ children: runs(b.text, { size: 21, color: NAVY }) }),
            ],
          })] })],
        }), spacer(160)];
      case 'code': {
        const lines = b.text.replace(/\t/g, '  ').split('\n');
        return [new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [new TableRow({ cantSplit: lines.length < 30, children: [new TableCell({
            shading: { type: ShadingType.CLEAR, fill: CODEBG, color: 'auto' },
            margins: { top: 110, bottom: 110, left: 180, right: 140 },
            borders: { top: noBorder, bottom: noBorder, right: noBorder, left: { style: BorderStyle.SINGLE, size: 18, color: NAVY } },
            children: lines.map(l => new Paragraph({ spacing: { line: 250 }, children: [new TextRun({ text: l || ' ', font: 'Consolas', size: 17, color: NAVY })] })),
          })] })],
        }), ...(b.caption ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60, after: 200 }, children: [new TextRun({ text: b.caption, italics: true, size: 18, color: MUTED, font: FONT })] })] : [spacer(160)])];
      }
      case 'flow': {
        const steps = b.steps;
        const perRow = steps.length <= 4 ? steps.length : Math.ceil(steps.length / Math.ceil(steps.length / 4));
        const out: (Paragraph | Table)[] = [];
        if (b.title) out.push(new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: b.title, bold: true, size: 19, color: MUTED, font: FONT })] }));
        for (let i = 0; i < steps.length; i += perRow) {
          const chunk = steps.slice(i, i + perRow);
          const cells: TableCell[] = [];
          chunk.forEach((s, k) => {
            cells.push(new TableCell({
              width: { size: Math.floor(86 / perRow), type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, fill: 'EDF2FC', color: 'auto' },
              margins: { top: 100, bottom: 100, left: 110, right: 90 }, borders: noBorders,
              children: [
                new Paragraph({ children: [new TextRun({ text: String(i + k + 1), bold: true, size: 16, color: ACCENT, font: FONT })] }),
                new Paragraph({ children: [new TextRun({ text: s.label, bold: true, size: 19, color: NAVY, font: FONT })] }),
                ...(s.detail ? [new Paragraph({ children: [new TextRun({ text: s.detail, size: 16, color: MUTED, font: FONT })] })] : []),
              ],
            }));
            if (k < chunk.length - 1) cells.push(new TableCell({
              width: { size: Math.floor(14 / Math.max(1, perRow - 1)), type: WidthType.PERCENTAGE }, borders: noBorders, verticalAlign: VerticalAlign.CENTER,
              children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '▶', color: ACCENT, size: 18, font: 'Segoe UI Symbol' })] })],
            }));
          });
          out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ cantSplit: true, children: cells })] }));
          out.push(spacer(70));
        }
        out.push(spacer(100));
        return out;
      }
      case 'screenshot': {
        const img = images[b.id];
        figureNo++;
        const caption = new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 220 }, children: [new TextRun({ text: `Figure ${figureNo}: ${b.caption || b.title}`, italics: true, size: 18, color: MUTED, font: FONT })] });
        if (img) {
          const { bytes, type } = dataUrlToBytes(img);
          const { w, h } = sizes[b.id] || { w: 1200, h: 700 };
          const maxW = 600, maxH = 430;
          const scale = Math.min(maxW / w, maxH / h, 1);
          return [new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, children: [new ImageRun({ type, data: bytes, transformation: { width: Math.round(w * scale), height: Math.round(h * scale) } })] }), caption];
        }
        if (!opts.showEmptyPlaceholders) { figureNo--; return []; }
        const dashed = { style: BorderStyle.DASHED, size: 6, color: '98A8C4' };
        return [new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [new TableRow({ cantSplit: true, height: { value: 3000, rule: 'atLeast' as any }, children: [new TableCell({
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: 'FAFBFD', color: 'auto' },
            margins: { top: 300, bottom: 300, left: 400, right: 400 },
            borders: { top: dashed, bottom: dashed, left: dashed, right: dashed },
            children: [
              new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [new TextRun({ text: 'SCREENSHOT PLACEHOLDER', bold: true, size: 16, color: ACCENT, font: FONT })] }),
              new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [new TextRun({ text: b.title, bold: true, size: 24, color: NAVY, font: FONT })] }),
              new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: b.instruction, italics: true, size: 19, color: MUTED, font: FONT })] }),
            ],
          })] })],
        }), caption];
      }
    }
    return [];
  }

  // ---- cover ----
  const m = doc.meta;
  const cover: (Paragraph | Table)[] = [];
  if (UNI_LOGO) {
    const { bytes } = dataUrlToBytes(UNI_LOGO);
    cover.push(new Paragraph({ spacing: { after: 240 }, children: [new ImageRun({ data: bytes, transformation: { width: 240, height: 57 }, type: 'png' })] }));
  }
  cover.push(
    new Paragraph({ spacing: { before: UNI_LOGO ? 1800 : 2400, after: 120 }, children: [new TextRun({ text: (m.documentType || 'Project Documentation').toUpperCase(), bold: true, size: 20, color: ACCENT, characterSpacing: 60, font: FONT })] }),
    new Paragraph({ border: { top: { style: BorderStyle.SINGLE, size: 24, color: ACCENT, space: 1 } }, spacing: { after: 240 }, children: [] }),
    new Paragraph({ spacing: { after: 240, line: 240 }, children: [new TextRun({ text: m.title, bold: true, size: m.title.length > 40 ? 52 : 64, color: NAVY, font: FONT })] }),
    new Paragraph({ spacing: { after: 360 }, children: [new TextRun({ text: m.subtitle, size: 28, color: MUTED, font: FONT })] }),
  );
  if (m.techChips.length) cover.push(new Paragraph({ spacing: { after: 1800 }, children: [new TextRun({ text: m.techChips.join('   •   '), bold: true, size: 19, color: ACCENT, font: FONT })] }));
  const metaRows = ([['Prepared by', m.preparedBy], ['Organization', m.organization], ['Roll No.', m.rollNo], ['Subject', m.subject]] as [string, string][]).filter(r => r[1]?.trim());
  if (metaRows.length) {
    cover.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: metaRows.map(([k, v]) => new TableRow({ children: [
        new TableCell({ width: { size: 28, type: WidthType.PERCENTAGE }, borders: { ...noBorders, top: { style: BorderStyle.SINGLE, size: 4, color: LINE }, bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE } }, margins: { top: 90, bottom: 90, left: 0, right: 100 }, children: [new Paragraph({ children: [new TextRun({ text: k.toUpperCase(), bold: true, size: 16, color: MUTED, font: FONT })] })] }),
        new TableCell({ width: { size: 72, type: WidthType.PERCENTAGE }, borders: { ...noBorders, top: { style: BorderStyle.SINGLE, size: 4, color: LINE }, bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE } }, margins: { top: 90, bottom: 90, left: 0, right: 0 }, children: [new Paragraph({ children: [new TextRun({ text: v, bold: true, size: 26, color: NAVY, font: FONT })] })] }),
      ] })),
    }));
  }

  // ---- front matter ----
  const front: (Paragraph | Table | TableOfContents)[] = [
    new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: 'Abstract', bold: true, size: 40, color: NAVY, font: FONT })] }),
    new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: ACCENT, space: 4 } }, spacing: { after: 200 }, children: [] }),
    new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { after: 300, line: 300 }, children: runs(doc.abstract || m.subtitle) }),
    new Paragraph({ spacing: { before: 200, after: 100 }, children: [new TextRun({ text: 'Table of Contents', bold: true, size: 40, color: NAVY, font: FONT })] }),
    new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: ACCENT, space: 4 } }, spacing: { after: 160 }, children: [] }),
    new TableOfContents('Contents', { hyperlink: true, headingStyleRange: '1-1' }),
  ];

  // ---- chapters ----
  doc.sections.forEach((sec, i) => {
    body.push(new Paragraph({
      heading: HeadingLevel.HEADING_1, keepNext: true, pageBreakBefore: i === 0,
      spacing: { before: i === 0 ? 0 : 380, after: 150 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 10, color: ACCENT, space: 4 } },
      children: [new TextRun({ text: `${i + 1}.  `, bold: true, size: 40, color: ACCENT, font: FONT }), new TextRun({ text: sec.title, bold: true, size: 40, color: NAVY, font: FONT })],
    }));
    for (const b of sec.blocks) body.push(...blockToDocx(b));
  });

  const pageProps = { page: { margin: { top: 1300, bottom: 1200, left: 1250, right: 1250 } } };
  const file = new Document({
    creator: m.preparedBy || 'DocForge', title: m.title, description: m.subtitle,
    features: { updateFields: true },
    styles: {
      default: { document: { run: { font: FONT, size: 22, color: '243040' } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 40, bold: true, color: NAVY, font: FONT }, paragraph: { spacing: { before: 380, after: 150 }, outlineLevel: 0 } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 26, bold: true, color: NAVY, font: FONT }, paragraph: { spacing: { before: 220, after: 90 }, outlineLevel: 1 } },
      ],
    },
    numbering: {
      config: [
        { reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.START, style: { paragraph: { indent: { left: 540, hanging: 270 } }, run: { color: ACCENT } } }] },
        ...numberingConfigs,
      ],
    },
    sections: [
      { properties: { page: { margin: { top: 1300, bottom: 1200, left: 1400, right: 1250 } } }, children: cover },
      {
        properties: pageProps,
        headers: { default: new Header({ children: [new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: 9300 }], border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE, space: 4 } }, children: [new TextRun({ text: m.title, size: 16, color: MUTED, font: FONT }), new TextRun({ text: `\t${m.documentType}`, size: 16, color: MUTED, font: FONT })] })] }) },
        footers: { default: new Footer({ children: [new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: 9300 }], children: [new TextRun({ text: m.organization, size: 16, color: MUTED, font: FONT }), new TextRun({ children: ['\tPage ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES], size: 16, color: MUTED, font: FONT })] })] }) },
        children: [...body],
      },
    ],
  });
  return Packer.toBlob(file);
}
