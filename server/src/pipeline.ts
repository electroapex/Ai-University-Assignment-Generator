import { promises as fsp } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { scanZip } from './scan.js';
import { analyse, buildCache, selectDigest, type AnalysisCache } from './analyze.js';
import { getAI } from './ai.js';
import { SECTIONS, SYSTEM_PROMPT, profilePrompt, sectionPrompt, expandPrompt, targetWords, type SectionDef } from './prompts.js';
import { normalizeBlocks, countWords, blocksToPlain } from './normalize.js';
import { saveJob, saveDocument, saveCache, loadCache, loadDocument } from './store.js';
import { config } from './config.js';
import type { DocumentModel, JobOptions, JobState, Section, JobStep } from '../../shared/types.js';

const nowIso = () => new Date().toISOString();

function update(job: JobState, patch: Partial<JobState>, log?: string) {
  Object.assign(job, patch);
  if (log) { job.log.push(`${new Date().toLocaleTimeString('en-GB')}  ${log}`); if (job.log.length > 200) job.log.shift(); }
  saveJob(job);
}
function setStep(job: JobState, id: string, status: JobStep['status'], detail?: string) {
  const s = job.steps.find(x => x.id === id);
  if (s) { s.status = status; if (detail !== undefined) s.detail = detail; }
}

export function newJob(fileName: string): JobState {
  const steps: JobStep[] = [
    { id: 'scan', label: 'Reading project archive', status: 'pending' },
    { id: 'profile', label: 'Understanding the project', status: 'pending' },
    ...SECTIONS.map(s => ({ id: s.key, label: s.title({}) , status: 'pending' as const })),
    { id: 'finalize', label: 'Assembling document', status: 'pending' },
  ];
  return { id: randomUUID().replace(/-/g, '').slice(0, 20), status: 'queued', progress: 0, stage: 'Queued', steps, log: [], startedAt: nowIso(), fileName };
}

function planSections(profile: any): SectionDef[] {
  return SECTIONS.filter(s => !s.include || s.include(profile));
}

async function genSection(def: SectionDef, profile: any, cache: AnalysisCache, opts: JobOptions, titles: string[], stats: any): Promise<Section> {
  const ai = await getAI();
  const title = def.title(profile);
  const prompt = sectionPrompt(def, profile, cache, opts.depth, titles, stats);
  let blocks = normalizeBlocks(await ai.json({ system: SYSTEM_PROMPT(opts.tone), prompt, task: `section:${def.key}` }), def.key);
  const target = targetWords(def, opts.depth);
  // one corrective pass if the model gave up early (too short or no real structure)
  if (countWords(blocks) < target * 0.55) {
    try {
      const digest = def.budget > 0 ? selectDigest(cache, { pathRe: def.pathRe, contentRe: def.contentRe, boost: def.useDsaFiles ? new Set(cache.analysis.dsaFiles) : undefined, budget: 40000, perFile: def.perFile }) : '';
      const more = normalizeBlocks(await ai.json({ system: SYSTEM_PROMPT(opts.tone), prompt: expandPrompt(def, profile, blocksToPlain(blocks), Math.round(target - countWords(blocks)), digest), task: `expand:${def.key}` }), def.key);
      // keep screenshot ids unique
      let shots = blocks.filter(b => b.type === 'screenshot').length;
      for (const b of more) if (b.type === 'screenshot') { shots++; (b as any).id = `${def.key}-${shots}`; }
      blocks = [...blocks, ...more];
    } catch { /* keep what we have */ }
  }
  if (!blocks.length) throw new Error('AI returned no usable content for this section');
  return { key: def.key, title, blocks, generatedAt: nowIso() };
}

export async function runJob(job: JobState, zipPath: string, opts: JobOptions): Promise<void> {
  try {
    update(job, { status: 'running', stage: 'Reading project archive', progress: 2 }, `Started: ${job.fileName}`);
    setStep(job, 'scan', 'running');
    const scan = await scanZip(zipPath, msg => {
      job.stage = msg;
      saveJob(job);
    });
    try { const st = await fsp.stat(zipPath); scan.stats.zipSizeBytes = st.size; } catch { /* ignore */ }
    if (!scan.files.length) throw new Error('No readable source files were found in this archive. Is it a project ZIP?');
    const analysis = analyse(scan);
    const cache = buildCache(scan, analysis);
    if (!config.keepUploads) await fsp.rm(zipPath, { force: true }).catch(() => {});
    setStep(job, 'scan', 'done', `${scan.stats.sourceFiles} source files, ${scan.stats.linesOfCode.toLocaleString()} lines`);
    update(job, { progress: 12, stage: 'Understanding the project' }, `Scan complete: ${scan.stats.totalFiles} files (${scan.stats.sourceFiles} source, ${scan.stats.linesOfCode} lines)`);

    const ai = await getAI();
    // ---- profile ----
    setStep(job, 'profile', 'running');
    const profileRaw = await ai.json({
      system: SYSTEM_PROMPT(opts.tone),
      prompt: profilePrompt(analysis, cache, scan.stats, job.fileName || 'project.zip'),
      task: 'profile',
      maxTokens: 4096,
    });
    const profile = (profileRaw && typeof profileRaw === 'object' ? profileRaw : {}) as any;
    profile.name = String(profile.name || scan.rootName || 'Project').slice(0, 80);
    // trust the model's judgement; only derive it from static signals when the field is missing
    profile.hasDsa = typeof profile.hasDsa === 'boolean' ? profile.hasDsa : analysis.dsa.filter(d => d.signals >= 6).length >= 2;
    profile.hasApi = Boolean(profile.hasApi ?? analysis.flags.hasApi);
    profile.hasUi = Boolean(profile.hasUi ?? analysis.flags.hasUi);
    profile.hasDatabase = Boolean(profile.hasDatabase ?? analysis.flags.hasDatabase);
    profile.hasTests = Boolean(profile.hasTests ?? analysis.flags.hasTests);
    cache.profile = profile;
    setStep(job, 'profile', 'done', String(profile.projectType || ''));
    update(job, { progress: 20 }, `Project understood: ${profile.name} (${profile.projectType || 'software project'})`);

    // ---- sections ----
    const plan = planSections(profile);
    const titles = plan.map(s => s.title(profile));
    plan.forEach((def, i) => {
      const st = job.steps.find(s => s.id === def.key);
      if (st) st.label = titles[i];
    });
    for (const s of SECTIONS) if (!plan.includes(s)) setStep(job, s.key, 'skipped');
    const sections: Section[] = [];
    const span = 75;
    for (let i = 0; i < plan.length; i++) {
      const def = plan[i];
      setStep(job, def.key, 'running');
      update(job, { stage: `Writing: ${titles[i]}`, progress: Math.round(20 + (span * i) / plan.length) }, `Writing "${titles[i]}"…`);
      try {
        const sec = await genSection(def, profile, cache, opts, titles, scan.stats);
        sections.push(sec);
        setStep(job, def.key, 'done', `${countWords(sec.blocks)} words`);
      } catch (err: any) {
        const msg = String(err?.message ?? err);
        setStep(job, def.key, 'error', msg.slice(0, 160));
        sections.push({
          key: def.key,
          title: titles[i],
          generatedAt: nowIso(),
          blocks: [{ type: 'callout', title: 'Generation failed', text: `This section could not be generated (${msg.slice(0, 160)}). Use the Regenerate button to try again.` }],
        });
        update(job, {}, `⚠ "${titles[i]}" failed: ${msg.slice(0, 160)}`);
      }
    }

    // ---- finalize ----
    setStep(job, 'finalize', 'running');
    update(job, { stage: 'Assembling document', progress: 96 });
    const now = new Date();
    const doc: DocumentModel = {
      id: job.id,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      meta: {
        title: opts.title?.trim() || String(profile.displayTitle || profile.name),
        subtitle: String(profile.subtitle || profile.summary || '').slice(0, 220),
        documentType: 'Project Documentation',
        preparedBy: opts.preparedBy?.trim() || '',
        organization: opts.organization?.trim() || '',
        rollNo: opts.rollNo?.trim() || '',
        subject: opts.subject?.trim() || '',
        version: '1.0',
        date: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
        techChips: Array.isArray(profile.techChips) ? profile.techChips.map(String).slice(0, 8) : analysis.tech.slice(0, 7).map(t => t.name),
      },
      abstract: String(profile.abstract || profile.summary || ''),
      sections,
      stats: scan.stats,
      images: {},
      depth: opts.depth,
      tone: opts.tone,
    };
    await saveCache(job.id, cache);
    await saveDocument(doc);
    setStep(job, 'finalize', 'done');
    const failed = job.steps.filter(s => s.status === 'error').length;
    update(job, {
      status: 'done', progress: 100, stage: failed ? `Done (${failed} section${failed > 1 ? 's' : ''} need regeneration)` : 'Done',
      documentId: doc.id, finishedAt: nowIso(),
    }, 'Document ready');
  } catch (err: any) {
    console.error('[job] failed', err);
    const msg = String(err?.message ?? err);
    for (const s of job.steps) if (s.status === 'running') s.status = 'error';
    update(job, { status: 'error', error: msg, stage: 'Failed', finishedAt: nowIso() }, `Failed: ${msg}`);
    await fsp.rm(zipPath, { force: true }).catch(() => {});
  }
}

export async function regenerateSection(docId: string, key: string): Promise<Section> {
  const doc = await loadDocument(docId);
  const cache = await loadCache(docId);
  if (!doc || !cache) throw new Error('Document analysis data not found - regeneration is not possible for this document.');
  const def = SECTIONS.find(s => s.key === key);
  if (!def) throw new Error('Unknown section');
  const profile = cache.profile as any;
  const titles = doc.sections.map(s => s.title);
  return genSection(def, profile, cache, { depth: doc.depth, tone: doc.tone }, titles, doc.stats);
}
