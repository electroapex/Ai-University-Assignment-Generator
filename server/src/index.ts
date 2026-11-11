import express from 'express';
import Busboy from 'busboy';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { dirs, loadJob, saveJob, loadDocument, saveDocument, listDocuments, deleteDocument, saveImage, loadImage, deleteImage, safeId } from './store.js';
import { newJob, runJob, regenerateSection } from './pipeline.js';
import type { DocumentModel, JobOptions } from '../../shared/types.js';

const app = express();
app.disable('x-powered-by');

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.get('/api/config', (_req, res) => res.json({
  provider: config.ai.provider,
  model: config.ai.provider === 'mock' ? 'mock' : config.ai.model,
  ready: config.ai.provider === 'mock' || Boolean(config.ai.apiKey),
}));

// ---------- upload: streamed straight to disk, no size limit ----------
app.post('/api/jobs', (req, res) => {
  let bb: ReturnType<typeof Busboy>;
  try {
    bb = Busboy({ headers: req.headers, limits: { files: 1, fileSize: Infinity } });
  } catch {
    return res.status(400).json({ error: 'Expected a multipart/form-data upload' });
  }
  const fields: Record<string, string> = {};
  let fileName = 'project.zip';
  let tmpPath = '';
  let written: Promise<void> | null = null;
  let gotFile = false;
  let failed = false;
  const job = newJob(fileName);

  bb.on('field', (name, val) => { fields[name] = val; });
  bb.on('file', (_name, stream, info) => {
    gotFile = true;
    fileName = info.filename || fileName;
    job.fileName = fileName;
    tmpPath = path.join(dirs.uploads, `${job.id}.zip`);
    const out = fs.createWriteStream(tmpPath);
    written = new Promise<void>((resolve, reject) => {
      out.on('finish', resolve);
      out.on('error', reject);
      stream.on('error', reject);
    });
    written.catch(() => { failed = true; });
    stream.pipe(out);
  });
  bb.on('error', () => { failed = true; if (!res.headersSent) res.status(400).json({ error: 'Upload failed' }); });
  req.on('aborted', () => { failed = true; if (tmpPath) fs.rm(tmpPath, { force: true }, () => {}); });
  bb.on('close', async () => {
    try {
      if (!gotFile || !written) return res.status(400).json({ error: 'No file received' });
      await written;
      if (failed) throw new Error('write failed');
      const opts: JobOptions = {
        depth: fields.depth === 'detailed' ? 'detailed' : 'standard',
        tone: (['academic', 'professional', 'technical'].includes(fields.tone) ? fields.tone : 'professional') as JobOptions['tone'],
        title: fields.title, preparedBy: fields.preparedBy, organization: fields.organization, rollNo: fields.rollNo, subject: fields.subject,
      };
      saveJob(job);
      res.status(201).json({ jobId: job.id });
      void runJob(job, tmpPath, opts);
    } catch (e: any) {
      if (tmpPath) fs.rm(tmpPath, { force: true }, () => {});
      if (!res.headersSent) res.status(500).json({ error: 'Could not store the uploaded file: ' + String(e?.message ?? e) });
    }
  });
  req.pipe(bb);
});

app.get('/api/jobs/:id', async (req, res) => {
  const job = await loadJob(req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json(job);
});

// ---------- documents ----------
app.get('/api/documents', async (_req, res) => res.json(await listDocuments()));
app.get('/api/documents/:id', async (req, res) => {
  const d = await loadDocument(req.params.id);
  if (!d) return res.status(404).json({ error: 'Document not found' });
  res.json(d);
});
app.put('/api/documents/:id', express.json({ limit: '25mb' }), async (req, res) => {
  const existing = await loadDocument(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Document not found' });
  const body = req.body as Partial<DocumentModel>;
  const next: DocumentModel = {
    ...existing,
    meta: body.meta ?? existing.meta,
    abstract: body.abstract ?? existing.abstract,
    sections: body.sections ?? existing.sections,
    images: body.images ?? existing.images,
    updatedAt: new Date().toISOString(),
  };
  await saveDocument(next);
  res.json({ ok: true, updatedAt: next.updatedAt });
});
app.delete('/api/documents/:id', async (req, res) => { await deleteDocument(req.params.id); res.json({ ok: true }); });

const regenerating = new Set<string>();
app.post('/api/documents/:id/sections/:key/regenerate', async (req, res) => {
  const lock = `${req.params.id}:${req.params.key}`;
  if (regenerating.has(lock)) return res.status(409).json({ error: 'Already regenerating this section' });
  regenerating.add(lock);
  try {
    const sec = await regenerateSection(req.params.id, req.params.key);
    res.json(sec);
  } catch (e: any) {
    res.status(500).json({ error: String(e?.message ?? e) });
  } finally { regenerating.delete(lock); }
});

// ---------- screenshots ----------
app.put('/api/documents/:id/images/:shot', express.raw({ type: () => true, limit: '100mb' }), async (req, res) => {
  try {
    if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Empty image' });
    await saveImage(req.params.id, req.params.shot, req.body, String(req.headers['content-type'] || 'image/png'));
    res.json({ ok: true });
  } catch (e: any) { res.status(400).json({ error: String(e?.message ?? e) }); }
});
app.get('/api/documents/:id/images/:shot', async (req, res) => {
  const img = await loadImage(req.params.id, req.params.shot);
  if (!img) return res.status(404).end();
  res.type(img.mime).set('Cache-Control', 'no-cache').send(img.buf);
});
app.delete('/api/documents/:id/images/:shot', async (req, res) => { await deleteImage(req.params.id, req.params.shot); res.json({ ok: true }); });

// ---------- built client ----------
if (fs.existsSync(config.clientDist)) {
  app.use(express.static(config.clientDist));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
}

void safeId;
const server = app.listen(config.port, () => {
  console.log(`\n  DocForge API ready on http://localhost:${config.port}`);
  console.log(`  AI provider: ${config.ai.provider}${config.ai.provider === 'gemini' ? ` (${config.ai.model})` : ''}${config.ai.apiKey || config.ai.provider === 'mock' ? '' : '  ⚠ AI_API_KEY missing'}`);
  if (fs.existsSync(config.clientDist)) console.log(`  Serving web app from ${config.clientDist}`);
  console.log('');
});
// big uploads on slow links must never be cut by Node's default timeouts
server.requestTimeout = 0;
server.headersTimeout = 0;
server.timeout = 0;
server.keepAliveTimeout = 65000;
