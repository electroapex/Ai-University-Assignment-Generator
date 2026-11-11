import fs from 'node:fs';
import { promises as fsp } from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import type { DocumentModel, DocumentListItem, JobState } from '../../shared/types.js';
import type { AnalysisCache } from './analyze.js';

export const dirs = {
  uploads: path.join(config.storage, 'uploads'),
  docs: path.join(config.storage, 'documents'),
  jobs: path.join(config.storage, 'jobs'),
};
for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });

const SAFE_ID = /^[a-zA-Z0-9_-]{6,64}$/;
export const safeId = (id: string) => SAFE_ID.test(id);

async function writeJson(file: string, data: unknown) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  await fsp.writeFile(tmp, JSON.stringify(data));
  await fsp.rename(tmp, file);
}
async function readJson<T>(file: string): Promise<T | null> {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')) as T; } catch { return null; }
}

// ---- jobs ----
export const jobs = new Map<string, JobState>();
export function saveJob(job: JobState) { jobs.set(job.id, job); void writeJson(path.join(dirs.jobs, `${job.id}.json`), job).catch(() => {}); }
export async function loadJob(id: string): Promise<JobState | null> {
  if (!safeId(id)) return null;
  const mem = jobs.get(id);
  if (mem) return mem;
  const disk = await readJson<JobState>(path.join(dirs.jobs, `${id}.json`));
  if (disk && (disk.status === 'running' || disk.status === 'queued')) {
    disk.status = 'error';
    disk.error = 'The server was restarted while this job was running. Please upload the project again.';
  }
  return disk;
}

// ---- documents ----
const docDir = (id: string) => path.join(dirs.docs, id);
export const saveDocument = (doc: DocumentModel) => writeJson(path.join(docDir(doc.id), 'doc.json'), doc);
export async function loadDocument(id: string): Promise<DocumentModel | null> {
  if (!safeId(id)) return null;
  const doc = await readJson<DocumentModel>(path.join(docDir(id), 'doc.json'));
  if (doc?.meta && typeof (doc.meta as any).rollNo !== 'string') (doc.meta as any).rollNo = '';
  if (doc?.meta && typeof (doc.meta as any).subject !== 'string') (doc.meta as any).subject = '';
  return doc;
}
export const saveCache = (id: string, cache: AnalysisCache) => writeJson(path.join(docDir(id), 'analysis.json'), cache);
export async function loadCache(id: string): Promise<AnalysisCache | null> {
  if (!safeId(id)) return null;
  return readJson<AnalysisCache>(path.join(docDir(id), 'analysis.json'));
}
export async function deleteDocument(id: string) {
  if (!safeId(id)) return;
  await fsp.rm(docDir(id), { recursive: true, force: true });
}
export async function listDocuments(): Promise<DocumentListItem[]> {
  const out: DocumentListItem[] = [];
  let names: string[] = [];
  try { names = await fsp.readdir(dirs.docs); } catch { /* none */ }
  for (const n of names) {
    const d = await loadDocument(n);
    if (d) out.push({ id: d.id, title: d.meta.title, subtitle: d.meta.subtitle, createdAt: d.createdAt, updatedAt: d.updatedAt, sections: d.sections.length });
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

// ---- images (screenshots) ----
const imgDir = (docId: string) => path.join(docDir(docId), 'images');
const safeShot = (s: string) => /^[a-z0-9_-]{1,60}$/i.test(s);
export async function saveImage(docId: string, shotId: string, buf: Buffer, mime: string) {
  if (!safeId(docId) || !safeShot(shotId)) throw new Error('bad id');
  await fsp.mkdir(imgDir(docId), { recursive: true });
  await fsp.writeFile(path.join(imgDir(docId), shotId + '.bin'), buf);
  await fsp.writeFile(path.join(imgDir(docId), shotId + '.mime'), mime);
}
export async function loadImage(docId: string, shotId: string): Promise<{ buf: Buffer; mime: string } | null> {
  if (!safeId(docId) || !safeShot(shotId)) return null;
  try {
    return {
      buf: await fsp.readFile(path.join(imgDir(docId), shotId + '.bin')),
      mime: (await fsp.readFile(path.join(imgDir(docId), shotId + '.mime'), 'utf8')) || 'image/png',
    };
  } catch { return null; }
}
export async function deleteImage(docId: string, shotId: string) {
  if (!safeId(docId) || !safeShot(shotId)) return;
  await fsp.rm(path.join(imgDir(docId), shotId + '.bin'), { force: true });
  await fsp.rm(path.join(imgDir(docId), shotId + '.mime'), { force: true });
}
