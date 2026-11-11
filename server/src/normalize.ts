import type { Block } from '../../shared/types.js';
import { stripMarkup } from '../../shared/richtext.js';

const str = (v: unknown): string => (v == null ? '' : typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : Array.isArray(v) ? v.map(str).join(', ') : typeof v === 'object' ? Object.values(v as object).map(str).join(' ') : '');
const clean = (s: string) => s.replace(/\r/g, '').replace(/^#{1,6}\s+/, '').replace(/[ \t]+\n/g, '\n').trim();
const list = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\n+/) : []).map(x => clean(str(x).replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''))).filter(Boolean);

const TYPE_ALIASES: Record<string, Block['type']> = {
  h3: 'h3', h2: 'h3', h4: 'h3', heading: 'h3', subheading: 'h3', subtitle: 'h3', title: 'h3',
  p: 'p', paragraph: 'p', text: 'p', para: 'p',
  bullets: 'bullets', bullet: 'bullets', list: 'bullets', ul: 'bullets', bulleted_list: 'bullets',
  numbered: 'numbered', ol: 'numbered', steps_list: 'numbered', numbered_list: 'numbered',
  table: 'table', callout: 'callout', note: 'callout', tip: 'callout', insight: 'callout', info: 'callout',
  code: 'code', snippet: 'code', pseudocode: 'code', command: 'code',
  flow: 'flow', diagram: 'flow', steps: 'flow', process: 'flow', flowchart: 'flow',
  screenshot: 'screenshot', image: 'screenshot', figure: 'screenshot', picture: 'screenshot',
};

export function normalizeBlocks(raw: unknown, sectionKey: string): Block[] {
  let arr: any[] = [];
  if (Array.isArray(raw)) arr = raw;
  else if (raw && typeof raw === 'object') {
    const o = raw as any;
    arr = Array.isArray(o.blocks) ? o.blocks : Array.isArray(o.content) ? o.content : Array.isArray(o.body) ? o.body : [];
  }
  const out: Block[] = [];
  let shot = 0;
  for (const b of arr) {
    if (typeof b === 'string') { const t = clean(b); if (t) out.push({ type: 'p', text: t }); continue; }
    if (!b || typeof b !== 'object') continue;
    const type = TYPE_ALIASES[String(b.type ?? '').toLowerCase().replace(/[\s-]/g, '_')];
    if (!type) {
      const t = clean(str(b.text ?? b.content));
      if (t) out.push({ type: 'p', text: t });
      continue;
    }
    switch (type) {
      case 'h3': { const t = clean(str(b.text ?? b.title ?? b.content)).replace(/\*\*/g, ''); if (t) out.push({ type: 'h3', text: t }); break; }
      case 'p': { const t = clean(str(b.text ?? b.content)); if (t) out.push({ type: 'p', text: t }); break; }
      case 'bullets': { const items = list(b.items ?? b.list ?? b.text); if (items.length) out.push({ type: 'bullets', items }); break; }
      case 'numbered': { const items = list(b.items ?? b.list ?? b.text); if (items.length) out.push({ type: 'numbered', items }); break; }
      case 'table': {
        const headers = (Array.isArray(b.headers) ? b.headers : Array.isArray(b.columns) ? b.columns : []).map((h: unknown) => clean(str(h)));
        let rows: string[][] = (Array.isArray(b.rows) ? b.rows : []).map((r: unknown) =>
          Array.isArray(r) ? r.map(c => clean(str(c))) : r && typeof r === 'object' ? Object.values(r as object).map(c => clean(str(c))) : [clean(str(r))]);
        if (!headers.length && rows.length) headers.push(...rows.shift()!);
        if (!headers.length || !rows.length) break;
        const n = headers.length;
        rows = rows.filter(r => r.some(Boolean)).map(r => (r.length >= n ? r.slice(0, n) : [...r, ...Array(n - r.length).fill('')]));
        if (rows.length) out.push({ type: 'table', headers, rows, caption: clean(str(b.caption)) || undefined });
        break;
      }
      case 'callout': { const t = clean(str(b.text ?? b.content)); if (t) out.push({ type: 'callout', title: clean(str(b.title)) || undefined, text: t }); break; }
      case 'code': {
        const t = str(b.text ?? b.code ?? b.content).replace(/^```\w*\n?/, '').replace(/\n?```$/, '').replace(/\s+$/, '');
        if (t.trim()) out.push({ type: 'code', text: t.split('\n').slice(0, 30).join('\n'), caption: clean(str(b.caption)) || undefined });
        break;
      }
      case 'flow': {
        const steps = (Array.isArray(b.steps) ? b.steps : Array.isArray(b.items) ? b.items : [])
          .map((s: any) => typeof s === 'string' ? { label: clean(s) } : { label: clean(str(s?.label ?? s?.title ?? s?.name)), detail: clean(str(s?.detail ?? s?.description)) || undefined })
          .filter((s: { label: string }) => s.label).slice(0, 10);
        if (steps.length >= 2) out.push({ type: 'flow', title: clean(str(b.title)) || undefined, steps });
        break;
      }
      case 'screenshot': {
        shot++;
        const title = clean(str(b.title ?? b.caption)) || `Screenshot ${shot}`;
        out.push({
          type: 'screenshot',
          id: `${sectionKey}-${shot}`,
          title,
          instruction: clean(str(b.instruction ?? b.hint ?? b.description)) || 'Capture the relevant screen showing this part of the application.',
          caption: clean(str(b.caption)) || title,
        });
        break;
      }
    }
  }
  return out;
}

export function countWords(blocks: Block[]): number {
  let n = 0;
  const w = (s: string) => (stripMarkup(s).match(/\S+/g) || []).length;
  for (const b of blocks) {
    switch (b.type) {
      case 'h3': case 'p': n += w(b.text); break;
      case 'bullets': case 'numbered': b.items.forEach(i => (n += w(i))); break;
      case 'table': b.headers.forEach(h => (n += w(h))); b.rows.forEach(r => r.forEach(c => (n += w(c)))); break;
      case 'callout': n += w(b.text) + (b.title ? w(b.title) : 0); break;
      case 'flow': b.steps.forEach(s => (n += w(s.label) + (s.detail ? w(s.detail) : 0))); break;
      case 'screenshot': n += 15; break;
      case 'code': break;
    }
  }
  return n;
}

export function blocksToPlain(blocks: Block[]): string {
  return blocks.map(b => {
    switch (b.type) {
      case 'h3': return `## ${b.text}`;
      case 'p': return b.text;
      case 'bullets': case 'numbered': return b.items.map(i => `- ${i}`).join('\n');
      case 'table': return [b.headers.join(' | '), ...b.rows.map(r => r.join(' | '))].join('\n');
      case 'callout': return `${b.title ?? 'Note'}: ${b.text}`;
      case 'flow': return b.steps.map(s => s.label).join(' -> ');
      default: return '';
    }
  }).filter(Boolean).join('\n');
}
