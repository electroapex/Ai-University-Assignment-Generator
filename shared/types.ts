// Shared between server and client. Pure types + tiny helpers, no runtime deps.

export type Depth = 'standard' | 'detailed';
export type Tone = 'academic' | 'professional' | 'technical';

export type Block =
  | { type: 'h3'; text: string }
  | { type: 'p'; text: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'numbered'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][]; caption?: string }
  | { type: 'callout'; title?: string; text: string }
  | { type: 'code'; text: string; caption?: string }
  | { type: 'flow'; title?: string; steps: { label: string; detail?: string }[] }
  | { type: 'screenshot'; id: string; title: string; instruction: string; caption?: string };

export interface Section {
  key: string;
  title: string;
  blocks: Block[];
  generatedAt: string;
}

export interface TitleMeta {
  title: string;
  subtitle: string;
  documentType: string; // e.g. "Project Documentation"
  preparedBy: string;
  organization: string;
  rollNo: string;
  subject: string;
  version: string;
  date: string;
  techChips: string[];
}

export interface ProjectStats {
  totalFiles: number;
  sourceFiles: number;
  linesOfCode: number;
  languages: { name: string; files: number; lines: number }[];
  zipSizeBytes: number;
}

export interface DocumentModel {
  id: string;
  createdAt: string;
  updatedAt: string;
  meta: TitleMeta;
  abstract: string;
  sections: Section[];
  stats: ProjectStats;
  /** screenshot id -> true when an image was uploaded for it */
  images: Record<string, boolean>;
  depth: Depth;
  tone: Tone;
}

export type StepStatus = 'pending' | 'running' | 'done' | 'error' | 'skipped';

export interface JobStep {
  id: string;
  label: string;
  status: StepStatus;
  detail?: string;
}

export interface JobState {
  id: string;
  status: 'queued' | 'running' | 'done' | 'error';
  progress: number; // 0..100
  stage: string;
  steps: JobStep[];
  log: string[];
  error?: string;
  startedAt: string;
  finishedAt?: string;
  documentId?: string;
  fileName?: string;
}

export interface DocumentListItem {
  id: string;
  title: string;
  subtitle: string;
  createdAt: string;
  updatedAt: string;
  sections: number;
}

export interface JobOptions {
  depth: Depth;
  tone: Tone;
  title?: string;
  preparedBy?: string;
  organization?: string;
  rollNo?: string;
  subject?: string;
}
