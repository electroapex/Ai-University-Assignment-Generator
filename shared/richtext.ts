// Tiny inline markup: **bold**, *italic*, `code`. Used by preview, PDF and DOCX so all three agree.
export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
}

export function parseRuns(input: string): Run[] {
  const s = String(input ?? '');
  const runs: Run[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) runs.push({ text: s.slice(last, m.index) });
    const tok = m[0];
    if (tok.startsWith('**')) runs.push({ text: tok.slice(2, -2), bold: true });
    else if (tok.startsWith('`')) runs.push({ text: tok.slice(1, -1), code: true });
    else runs.push({ text: tok.slice(1, -1), italic: true });
    last = m.index + tok.length;
  }
  if (last < s.length) runs.push({ text: s.slice(last) });
  return runs.length ? runs : [{ text: '' }];
}

export function stripMarkup(input: string): string {
  return parseRuns(input).map(r => r.text).join('');
}

export function blocksToMarkdown(blocks: import('./types').Block[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case 'h3': out.push(`### ${b.text}`); break;
      case 'p': out.push(b.text); break;
      case 'bullets': out.push(b.items.map(i => `- ${i}`).join('\n')); break;
      case 'numbered': out.push(b.items.map((i, n) => `${n + 1}. ${i}`).join('\n')); break;
      case 'table': {
        const esc = (x: string) => String(x).replace(/\|/g, '\\|').replace(/\n/g, ' ');
        out.push([
          `| ${b.headers.map(esc).join(' | ')} |`,
          `| ${b.headers.map(() => '---').join(' | ')} |`,
          ...b.rows.map(r => `| ${r.map(esc).join(' | ')} |`),
        ].join('\n'));
        if (b.caption) out.push(`*${b.caption}*`);
        break;
      }
      case 'callout': out.push(`> **${b.title || 'Note'}** — ${b.text}`); break;
      case 'code': out.push('```\n' + b.text + '\n```'); break;
      case 'flow': out.push((b.title ? `**${b.title}**\n\n` : '') + b.steps.map((s, i) => `${i + 1}. **${s.label}**${s.detail ? ` — ${s.detail}` : ''}`).join('\n')); break;
      case 'screenshot': out.push(`> 📷 **Screenshot:** ${b.title} — ${b.instruction}`); break;
    }
  }
  return out.join('\n\n');
}
