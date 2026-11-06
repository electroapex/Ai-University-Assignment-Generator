import type {
  ScanResult,
  ScanSummary,
  LanguageInfo,
  ScanLimits,
  ScanStatusResponse,
  PaginatedFiles,
  DirectoryTree,
} from './scan-types.js';
import { DEFAULT_SCAN_LIMITS } from './scan-types.js';
import { walkWorkspace } from './file-walker.js';
import { detectManifests } from './manifest-detector.js';
import { detectProjectRoots } from './project-root-detector.js';
import { collectFrameworkEvidence } from './framework-evidence.js';
import { getSourceDir, isValidProjectId } from '../storage.service.js';
import {
  getScanPath,
  writeScanFile,
  writeScanStatus,
  readScanFile,
  getScanStatusPath,
} from '../scan-storage.service.js';
import { detectSecretFiles } from '../path-security.service.js';

const activeScans = new Map<string, boolean>();

export class ScanError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'ScanError';
  }
}

export async function startScan(
  projectId: string,
  limits?: Partial<ScanLimits>,
): Promise<ScanStatusResponse> {
  if (!isValidProjectId(projectId)) {
    throw new ScanError('Invalid project ID', 'INVALID_PROJECT_ID', 400);
  }

  if (activeScans.get(projectId)) {
    throw new ScanError('Scan already in progress for this project', 'SCAN_IN_PROGRESS', 409);
  }

  const mergedLimits: ScanLimits = { ...DEFAULT_SCAN_LIMITS, ...limits };
  const sourceDir = getSourceDir(projectId);

  activeScans.set(projectId, true);
  const startedAt = new Date().toISOString();

  await writeScanStatus(projectId, {
    projectId,
    status: 'scanning',
    progress: 0,
    filesScanned: 0,
    totalFiles: null,
    startedAt,
    completedAt: null,
    truncated: false,
  });

  try {
    const result = await performScan(projectId, sourceDir, mergedLimits);
    await writeScanFile(projectId, result);
    const statusResponse = toStatusResponse(result);
    await writeScanStatus(projectId, statusResponse);
    return statusResponse;
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown error';
    const failedResult: ScanResult = {
      schemaVersion: 1,
      projectId,
      status: 'failed',
      startedAt,
      completedAt: new Date().toISOString(),
      summary: createEmptySummary(),
      roots: [],
      files: [],
      directories: [],
      warnings: [],
      errors: [{ code: 'SCAN_FAILED', message: errorMessage }],
      limits: mergedLimits,
      truncated: false,
    };
    await writeScanFile(projectId, failedResult);
    const statusResponse = toStatusResponse(failedResult);
    await writeScanStatus(projectId, statusResponse);
    return statusResponse;
  } finally {
    activeScans.delete(projectId);
  }
}

function toStatusResponse(result: ScanResult): ScanStatusResponse {
  const isFinished =
    result.status === 'completed' || result.status === 'partial' || result.status === 'failed';

  return {
    projectId: result.projectId,
    status: result.status,
    progress: isFinished ? 100 : 0,
    filesScanned: result.summary.totalFiles,
    totalFiles: result.summary.totalFiles,
    startedAt: result.startedAt,
    completedAt: result.completedAt,
    truncated: result.truncated,
  };
}

export async function getScanStatus(projectId: string): Promise<ScanStatusResponse | null> {
  if (!isValidProjectId(projectId)) {
    throw new ScanError('Invalid project ID', 'INVALID_PROJECT_ID', 400);
  }
  return readScanFile<ScanStatusResponse>(getScanStatusPath(projectId));
}

export async function getScanResult(projectId: string): Promise<ScanResult | null> {
  if (!isValidProjectId(projectId)) {
    throw new ScanError('Invalid project ID', 'INVALID_PROJECT_ID', 400);
  }
  return readScanFile<ScanResult>(getScanPath(projectId));
}

export async function getScanSummary(projectId: string): Promise<ScanSummary | null> {
  const result = await getScanResult(projectId);
  return result?.summary ?? null;
}

export async function getPaginatedFiles(
  projectId: string,
  page: number = 1,
  pageSize: number = 50,
): Promise<PaginatedFiles | null> {
  const result = await getScanResult(projectId);
  if (!result) return null;

  const start = (page - 1) * pageSize;
  const end = start + pageSize;
  const paginatedFiles = result.files.slice(start, end);

  return {
    files: paginatedFiles,
    total: result.files.length,
    page,
    pageSize,
    hasMore: end < result.files.length,
  };
}

export async function getDirectoryTree(projectId: string): Promise<DirectoryTree | null> {
  const result = await getScanResult(projectId);
  if (!result) return null;

  const root: DirectoryTree = {
    name: '/',
    path: '.',
    children: [],
    fileCount: result.summary.totalFiles,
  };

  for (const dir of result.directories) {
    const parts = dir.relativePath.split('/').filter(Boolean);
    let current = root;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const path = parts.slice(0, i + 1).join('/');
      let child = current.children.find(c => c.name === part);

      if (!child) {
        child = {
          name: part,
          path,
          children: [],
          fileCount: 0,
        };
        current.children.push(child);
      }
      current = child;
    }

    current.fileCount = dir.fileCount;
  }

  for (const file of result.files) {
    const parts = file.relativePath.split('/').filter(Boolean);
    const fileName = parts[parts.length - 1];
    const dirParts = parts.slice(0, -1);

    let current = root;
    for (const part of dirParts) {
      let child = current.children.find(c => c.name === part);
      if (!child) {
        child = {
          name: part,
          path: dirParts.slice(0, dirParts.indexOf(part) + 1).join('/'),
          children: [],
          fileCount: 0,
        };
        current.children.push(child);
      }
      current = child;
    }

    current.children.push({
      name: fileName,
      path: file.relativePath,
      children: [],
      fileCount: 0,
    });
    current.fileCount++;
  }

  sortTree(root);
  return root;
}

export async function getScanWarnings(projectId: string): Promise<ScanResult['warnings'] | null> {
  const result = await getScanResult(projectId);
  return result?.warnings ?? null;
}

export async function getScanErrors(projectId: string): Promise<ScanResult['errors'] | null> {
  const result = await getScanResult(projectId);
  return result?.errors ?? null;
}

async function performScan(
  projectId: string,
  sourceDir: string,
  limits: ScanLimits,
): Promise<ScanResult> {
  const startedAt = new Date().toISOString();

  const walkResult = await walkWorkspace(sourceDir, limits);

  const manifests = await detectManifests(walkResult.files, sourceDir);
  const roots = detectProjectRoots(walkResult.files, walkResult.directories.map(d => d.relativePath));
  const frameworkEvidence = collectFrameworkEvidence(manifests, walkResult.files.map(f => f.relativePath));

  const secretFiles = detectSecretFiles(walkResult.files.map(f => f.relativePath));
  const allWarnings = [...walkResult.warnings];
  for (const secretFile of secretFiles) {
    allWarnings.push({
      code: 'SECRET_FILE',
      message: `Potential secret-bearing file detected: ${secretFile}`,
      filePath: secretFile,
    });
  }

  const languages = computeLanguageStats(walkResult.files);
  const summary: ScanSummary = {
    totalFiles: walkResult.files.length,
    totalDirectories: walkResult.directories.length,
    totalBytes: walkResult.totalBytes,
    languages,
    manifests,
    frameworkEvidence,
  };

  const status = walkResult.truncated ? 'partial' : 'completed';

  return {
    schemaVersion: 1,
    projectId,
    status,
    startedAt,
    completedAt: new Date().toISOString(),
    summary,
    roots,
    files: walkResult.files,
    directories: walkResult.directories,
    warnings: allWarnings,
    errors: walkResult.errors,
    limits,
    truncated: walkResult.truncated,
  };
}

function computeLanguageStats(files: Array<{ language: string | null; size: number }>): LanguageInfo[] {
  const stats = new Map<string, { fileCount: number; totalBytes: number }>();

  for (const file of files) {
    if (!file.language) continue;
    const current = stats.get(file.language) ?? { fileCount: 0, totalBytes: 0 };
    current.fileCount++;
    current.totalBytes += file.size;
    stats.set(file.language, current);
  }

  return Array.from(stats.entries())
    .map(([name, { fileCount, totalBytes }]) => ({ name, fileCount, totalBytes }))
    .sort((a, b) => b.fileCount - a.fileCount);
}

function createEmptySummary(): ScanSummary {
  return {
    totalFiles: 0,
    totalDirectories: 0,
    totalBytes: 0,
    languages: [],
    manifests: [],
    frameworkEvidence: [],
  };
}

function sortTree(node: DirectoryTree): void {
  node.children.sort((a, b) => {
    const aIsDir = b.children.length > 0 || a.children.length === 0;
    const bIsDir = a.children.length > 0 || b.children.length === 0;
    if (aIsDir && !bIsDir) return -1;
    if (!aIsDir && bIsDir) return 1;
    return a.name.localeCompare(b.name);
  });
  for (const child of node.children) {
    sortTree(child);
  }
}

export function isScanInProgress(projectId: string): boolean {
  return activeScans.get(projectId) ?? false;
}
