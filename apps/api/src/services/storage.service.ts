import { promises as fs } from 'node:fs';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';

export interface StoragePaths {
  root: string;
  projectsRoot: string;
  docsRoot: string;
  exportsRoot: string;
}

let storageInstance: StoragePaths | null = null;

export class StorageError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

export function initializeStorage(basePath: string): StoragePaths {
  const root = path.resolve(basePath);
  storageInstance = {
    root,
    projectsRoot: path.join(root, 'projects'),
    docsRoot: path.join(root, 'documentation'),
    exportsRoot: path.join(root, 'exports'),
  };
  return storageInstance;
}

export function getStorage(): StoragePaths {
  if (!storageInstance) {
    throw new StorageError('Storage not initialized', 'STORAGE_NOT_INITIALIZED');
  }
  return storageInstance;
}

export function createProjectWorkspace(projectId: string): {
  projectDir: string;
  sourceDir: string;
  metadataDir: string;
} {
  const { projectsRoot } = getStorage();
  const projectDir = path.join(projectsRoot, projectId);
  const sourceDir = path.join(projectDir, 'source');
  const metadataDir = path.join(projectDir, 'metadata');

  return { projectDir, sourceDir, metadataDir };
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function writeFileSafe(filePath: string, content: string | Buffer): Promise<void> {
  const dir = path.dirname(filePath);
  await ensureDir(dir);
  await fs.writeFile(filePath, content);
}

export async function readFileSafe(filePath: string): Promise<string> {
  return fs.readFile(filePath, 'utf-8');
}

export async function removeDir(dirPath: string): Promise<void> {
  await fs.rm(dirPath, { recursive: true, force: true });
}

export function generateProjectId(): string {
  return uuidv4();
}

export function isValidProjectId(projectId: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId);
}

export function getProjectDir(projectId: string): string {
  const { projectsRoot } = getStorage();
  return path.join(projectsRoot, projectId);
}

export function getMetadataDir(projectId: string): string {
  return path.join(getProjectDir(projectId), 'metadata');
}

export function getSourceDir(projectId: string): string {
  return path.join(getProjectDir(projectId), 'source');
}

export function getManifestPath(projectId: string): string {
  return path.join(getMetadataDir(projectId), 'import-manifest.json');
}

export async function readManifestFile(projectId: string): Promise<Record<string, unknown>> {
  const manifestPath = getManifestPath(projectId);
  const content = await readFileSafe(manifestPath);
  return JSON.parse(content);
}

export async function writeManifest(projectId: string, manifest: Record<string, unknown>): Promise<void> {
  const manifestPath = getManifestPath(projectId);
  await writeFileSafe(manifestPath, JSON.stringify(manifest, null, 2));
}

export async function writeManifestFile(projectId: string, manifest: Record<string, unknown>): Promise<void> {
  await writeManifest(projectId, manifest);
}

export async function projectExists(projectId: string): Promise<boolean> {
  try {
    await fs.access(getProjectDir(projectId));
    return true;
  } catch {
    return false;
  }
}

export async function cleanupProject(projectId: string): Promise<void> {
  await removeDir(getProjectDir(projectId));
}
