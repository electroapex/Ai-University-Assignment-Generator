import { promises as fs } from 'node:fs';
import { Dirent } from 'node:fs';
import path from 'node:path';
import type { ScanLimits, ScannedFile, ScannedDirectory, ScanWarning, ScanErrorEntry } from './scan-types.js';
import { classifyFile, isBinaryExtension, isGeneratedPath } from './file-classifier.js';
import { validateSafeRelativePath, PathSecurityError } from '../path-security.service.js';

export interface WalkResult {
  files: ScannedFile[];
  directories: ScannedDirectory[];
  warnings: ScanWarning[];
  errors: ScanErrorEntry[];
  truncated: boolean;
  totalBytes: number;
}

export async function walkWorkspace(
  sourceDir: string,
  limits: ScanLimits,
  onProgress?: (filesScanned: number) => void,
): Promise<WalkResult> {
  const files: ScannedFile[] = [];
  const directories: ScannedDirectory[] = [];
  const warnings: ScanWarning[] = [];
  const errors: ScanErrorEntry[] = [];
  const seenPaths = new Set<string>();
  let truncated = false;
  let totalBytes = 0;
  let fileCount = 0;
  let dirCount = 0;

  async function walk(currentDir: string, depth: number): Promise<void> {
    if (truncated) return;

    if (depth > limits.maxDepth) {
      warnings.push({
        code: 'DEPTH_LIMIT',
        message: `Maximum nesting depth (${limits.maxDepth}) reached at ${currentDir}`,
      });
      return;
    }

    const entries = await fs.readdir(currentDir, { withFileTypes: true }).catch<Dirent[]>(() => []);

    if (entries.length === 0) {
      errors.push({
        code: 'READ_DIR_ERROR',
        message: `Failed to read directory: ${path.relative(sourceDir, currentDir)}`,
        filePath: path.relative(sourceDir, currentDir),
      });
      return;
    }

    for (const entry of entries) {
      if (truncated) return;

      const fullPath = path.join(currentDir, entry.name);
      const relativePath = path.relative(sourceDir, fullPath);

      try {
        validateSafeRelativePath(relativePath);
      } catch (err) {
        if (err instanceof PathSecurityError) {
          warnings.push({
            code: 'PATH_SECURITY',
            message: `Skipped unsafe path: ${err.message}`,
            filePath: relativePath,
          });
          continue;
        }
      }

      if (seenPaths.has(relativePath)) {
        continue;
      }
      seenPaths.add(relativePath);

      if (entry.isSymbolicLink()) {
        const realPath = await fs.realpath(fullPath).catch(() => null);
        if (!realPath || !realPath.startsWith(path.resolve(sourceDir) + path.sep)) {
          warnings.push({
            code: 'SYMLINK_ESCAPE',
            message: 'Symbolic link points outside workspace, skipping',
            filePath: relativePath,
          });
          continue;
        }
      }

      if (entry.isDirectory()) {
        if (dirCount >= limits.maxDirectories) {
          truncated = true;
          warnings.push({
            code: 'DIR_LIMIT',
            message: `Maximum directory count (${limits.maxDirectories}) reached`,
          });
          return;
        }

        dirCount++;

        directories.push({
          relativePath,
          fileCount: 0,
          isEmpty: true,
        });

        await walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        if (fileCount >= limits.maxFiles) {
          truncated = true;
          warnings.push({
            code: 'FILE_LIMIT',
            message: `Maximum file count (${limits.maxFiles}) reached`,
          });
          return;
        }

        if (totalBytes >= limits.maxBytes) {
          truncated = true;
          warnings.push({
            code: 'BYTE_LIMIT',
            message: `Maximum total size (${limits.maxBytes} bytes) reached`,
          });
          return;
        }

        let stats: Awaited<ReturnType<typeof fs.stat>>;
        try {
          stats = await fs.stat(fullPath);
        } catch {
          continue;
        }

        if (stats.size > limits.maxFileSizeBytes) {
          warnings.push({
            code: 'LARGE_FILE',
            message: `File exceeds maximum size (${limits.maxFileSizeBytes} bytes), metadata only`,
            filePath: relativePath,
          });
        }

        const ext = path.extname(entry.name).toLowerCase();
        const { category, language } = classifyFile(relativePath);
        const isBinary = isBinaryExtension(ext);
        const isGenerated = isGeneratedPath(relativePath);

        fileCount++;
        totalBytes += stats.size;

        files.push({
          relativePath,
          category,
          extension: ext,
          size: stats.size,
          language,
          includedInDetail: !isBinary && !isGenerated && stats.size <= limits.maxFileSizeBytes,
          isBinary,
          isGenerated,
        });

        onProgress?.(fileCount);
      }
    }
  }

  await walk(sourceDir, 0);

  for (const directory of directories) {
    const prefix = directory.relativePath === '.' ? '' : directory.relativePath + '/';
    directory.fileCount = files.filter(f => f.relativePath.startsWith(prefix)).length;
    directory.isEmpty = directory.fileCount === 0;
  }

  return { files, directories, warnings, errors, truncated, totalBytes };
}
