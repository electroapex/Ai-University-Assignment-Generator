import type { DocumentModel } from '../../../shared/types';
import { blocksToMarkdown } from '../../../shared/richtext';

export function generateMarkdown(doc: DocumentModel): string {
  const m = doc.meta;
  const head = [
    `# ${m.title}`, '', `_${m.subtitle}_`, '',
    [m.preparedBy && `**Prepared by:** ${m.preparedBy}`, m.organization && `**Organization:** ${m.organization}`, m.rollNo && `**Roll No.:** ${m.rollNo}`, m.subject && `**Subject:** ${m.subject}`].filter(Boolean).join('  \n'),
    '', '## Abstract', '', doc.abstract, '', '## Table of Contents', '',
    ...doc.sections.map((s, i) => `${i + 1}. ${s.title}`), '',
  ];
  const body = doc.sections.map((s, i) => `## ${i + 1}. ${s.title}\n\n${blocksToMarkdown(s.blocks)}`);
  return [...head, ...body].join('\n\n') + '\n';
}
