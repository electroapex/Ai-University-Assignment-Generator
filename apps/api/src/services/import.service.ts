import { createProjectWorkspace, ensureDir, generateProjectId, cleanupProject, isValidProjectId } from './storage.service.js';
import { extractZipSafely } from './zip-extraction.service.js';
import { ArchiveLimits, DEFAULT_ARCHIVE_LIMITS } from './archive-validator.service.js';
import { parseGitHubUrl, downloadGitHubArchive, extractGitHubArchive } from './github.service.js';
import { generateManifest, readManifest } from './import-manifest.service.js';

export interface ImportResult {
  projectId: string;
  manifest: Awaited<ReturnType<typeof generateManifest>>;
}

export class ImportError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'ImportError';
  }
}

export async function importFromZip(
  zipBuffer: Buffer,
  displayName?: string,
  limits?: ArchiveLimits,
): Promise<ImportResult> {
  const projectId = generateProjectId();

  try {
    const { projectDir, sourceDir } = createProjectWorkspace(projectId);
    await ensureDir(projectDir);
    await ensureDir(sourceDir);

    const extractionResult = await extractZipSafely(zipBuffer, projectId, limits ?? DEFAULT_ARCHIVE_LIMITS);

    const name = displayName || `project-${projectId.slice(0, 8)}`;

    const manifest = await generateManifest({
      projectId,
      importMethod: 'zip',
      displayName: name,
      files: extractionResult.files,
      warnings: extractionResult.warnings,
    });

    return { projectId, manifest };
  } catch (err) {
    await cleanupProject(projectId).catch(() => {});
    throw err;
  }
}

export async function importFromGitHub(url: string): Promise<ImportResult> {
  const repoInfo = parseGitHubUrl(url);
  const projectId = generateProjectId();

  try {
    const { projectDir, sourceDir } = createProjectWorkspace(projectId);
    await ensureDir(projectDir);
    await ensureDir(sourceDir);

    const { buffer: archiveBuffer } = await downloadGitHubArchive(repoInfo);

    const extractionResult = await extractGitHubArchive(archiveBuffer, projectId);

    const name = `${repoInfo.owner}-${repoInfo.repo}`;

    const manifest = await generateManifest({
      projectId,
      importMethod: 'github',
      originalUrl: url,
      displayName: name,
      files: extractionResult.files,
      warnings: extractionResult.warnings,
    });

    return { projectId, manifest };
  } catch (err) {
    await cleanupProject(projectId).catch(() => {});
    throw err;
  }
}

export async function getImportManifest(projectId: string): Promise<Awaited<ReturnType<typeof generateManifest>> | null> {
  return readManifest(projectId);
}

export async function deleteImportedProject(projectId: string): Promise<void> {
  if (!isValidProjectId(projectId)) {
    throw new ImportError('Invalid project ID', 'INVALID_PROJECT_ID', 400);
  }
  await cleanupProject(projectId);
}

export async function validateProjectAccess(projectId: string): Promise<boolean> {
  if (!isValidProjectId(projectId)) return false;
  const { projectExists } = await import('./storage.service.js');
  return projectExists(projectId);
}
