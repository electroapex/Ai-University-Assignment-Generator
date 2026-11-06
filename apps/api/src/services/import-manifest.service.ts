import { promises as fs } from 'node:fs';
import path from 'node:path';
import { getManifestPath, writeManifest } from './storage.service.js';
import { detectSecretFiles } from './path-security.service.js';

export interface ImportManifest {
  projectId: string;
  importMethod: 'zip' | 'github';
  originalUrl?: string;
  projectDisplayName: string;
  importTimestamp: string;
  totalFiles: number;
  totalBytes: number;
  files: ManifestFileEntry[];
  directories: string[];
  extensions: Record<string, number>;
  importStatus: 'complete' | 'partial';
  warnings: string[];
}

export interface ManifestFileEntry {
  relativePath: string;
  size: number;
  extension: string;
}

export async function generateManifest(params: {
  projectId: string;
  importMethod: 'zip' | 'github';
  originalUrl?: string;
  displayName: string;
  files: Array<{ relativePath: string; size: number; extension: string }>;
  warnings: string[];
}): Promise<ImportManifest> {
  const { projectId, importMethod, originalUrl, displayName, files, warnings } = params;

  const extensions: Record<string, number> = {};
  const directories = new Set<string>();
  let totalBytes = 0;

  for (const file of files) {
    totalBytes += file.size;

    const ext = file.extension || 'no-extension';
    extensions[ext] = (extensions[ext] || 0) + 1;

    const dir = path.dirname(file.relativePath);
    if (dir !== '.') {
      directories.add(dir);
    }
  }

  const secretFiles = detectSecretFiles(files.map(f => f.relativePath));
  const allWarnings = [...warnings];
  for (const secretFile of secretFiles) {
    allWarnings.push(`Potential secret-bearing file detected: ${secretFile}`);
  }

  const manifest: ImportManifest = {
    projectId,
    importMethod,
    originalUrl,
    projectDisplayName: displayName,
    importTimestamp: new Date().toISOString(),
    totalFiles: files.length,
    totalBytes,
    files: files.map(f => ({
      relativePath: f.relativePath,
      size: f.size,
      extension: f.extension,
    })),
    directories: Array.from(directories).sort(),
    extensions,
    importStatus: allWarnings.length > 0 ? 'partial' : 'complete',
    warnings: allWarnings,
  };

  await writeManifest(projectId, manifest as unknown as Record<string, unknown>);

  return manifest;
}

export async function readManifest(projectId: string): Promise<ImportManifest | null> {
  try {
    const manifestPath = getManifestPath(projectId);
    const content = await fs.readFile(manifestPath, 'utf-8');
    return JSON.parse(content) as ImportManifest;
  } catch {
    return null;
  }
}
