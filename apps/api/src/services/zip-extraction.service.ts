import { promises as fs } from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { ArchiveLimits, validateArchive } from './archive-validator.service.js';
import { PathSecurityError, validateSafeRelativePath } from './path-security.service.js';
import { createProjectWorkspace, ensureDir } from './storage.service.js';

export interface ExtractionResult {
  files: ExtractedFile[];
  warnings: string[];
}

export interface ExtractedFile {
  relativePath: string;
  size: number;
  extension: string;
}

export class ExtractionError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
    this.name = 'ExtractionError';
  }
}

export async function extractZipSafely(
  zipBuffer: Buffer,
  projectId: string,
  limits: ArchiveLimits = {
    maxEntries: 10000,
    maxTotalSizeBytes: 200 * 1024 * 1024,
    maxFileSizeBytes: 50 * 1024 * 1024,
    maxDepth: 20,
    timeoutMs: 60000,
  },
): Promise<ExtractionResult> {
  if (!projectId || typeof projectId !== 'string') {
    throw new ExtractionError('Invalid project identifier', 'INVALID_PROJECT_ID');
  }

  const entries = validateArchive(zipBuffer, limits);

  const { sourceDir } = createProjectWorkspace(projectId);
  await ensureDir(sourceDir);

  const warnings: string[] = [];
  const extractedFiles: ExtractedFile[] = [];
  const seenPaths = new Set<string>();

  for (const entry of entries) {
    let safePath: string;
    try {
      safePath = validateSafeRelativePath(entry.path, limits.maxDepth);
    } catch (err: unknown) {
      if (err instanceof PathSecurityError) {
        throw new ExtractionError(`Unsafe path in archive: ${err.message}`, 'UNSAFE_PATH');
      }
      throw err;
    }

    if (seenPaths.has(safePath)) {
      warnings.push(`Duplicate path skipped: ${safePath}`);
      continue;
    }
    seenPaths.add(safePath);

    if (entry.isDirectory) {
      await ensureDir(path.join(sourceDir, safePath));
      continue;
    }

    const targetPath = path.join(sourceDir, safePath);
    const resolvedTarget = path.resolve(targetPath);
    const resolvedSource = path.resolve(sourceDir);

    if (!resolvedTarget.startsWith(resolvedSource + path.sep)) {
      throw new ExtractionError(`Path escapes workspace: ${entry.path}`, 'PATH_ESCAPE');
    }

    await ensureDir(path.dirname(targetPath));

    const content = new AdmZip(zipBuffer).readFile(entry.path);
    if (content === null) {
      warnings.push(`Could not read file: ${safePath}`);
      continue;
    }

    await fs.writeFile(targetPath, content);

    extractedFiles.push({
      relativePath: safePath,
      size: entry.size,
      extension: path.extname(safePath).toLowerCase(),
    });
  }

  return { files: extractedFiles, warnings };
}
