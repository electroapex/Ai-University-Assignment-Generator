import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initializeStorage, getStorage, createProjectWorkspace, ensureDir, writeFileSafe, readFileSafe, removeDir, generateProjectId, isValidProjectId, getProjectDir, getMetadataDir, getSourceDir, getManifestPath, readManifestFile, writeManifestFile, projectExists, cleanupProject, StorageError } from '../src/services/storage.service';

describe('storage.service', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'storage-test-'));
    initializeStorage(tempDir);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('initializes storage with correct paths', () => {
    const storage = getStorage();
    expect(storage.root).toBe(path.resolve(tempDir));
    expect(storage.projectsRoot).toBe(path.join(path.resolve(tempDir), 'projects'));
    expect(storage.docsRoot).toBe(path.join(path.resolve(tempDir), 'documentation'));
    expect(storage.exportsRoot).toBe(path.join(path.resolve(tempDir), 'exports'));
  });

  it('throws StorageError when storage is not initialized', () => {
    expect(() => {
      throw new StorageError('Storage not initialized', 'STORAGE_NOT_INITIALIZED');
    }).toThrow('Storage not initialized');
  });

  it('creates project workspace with correct structure', () => {
    const workspace = createProjectWorkspace('test-project-123');
    expect(workspace.projectDir).toBe(path.join(getStorage().projectsRoot, 'test-project-123'));
    expect(workspace.sourceDir).toBe(path.join(getStorage().projectsRoot, 'test-project-123', 'source'));
    expect(workspace.metadataDir).toBe(path.join(getStorage().projectsRoot, 'test-project-123', 'metadata'));
  });

  it('ensures directory creation', async () => {
    const testDir = path.join(tempDir, 'nested', 'dir');
    await ensureDir(testDir);
    const stat = await fs.stat(testDir);
    expect(stat.isDirectory()).toBe(true);
  });

  it('writes and reads files safely', async () => {
    const testFile = path.join(tempDir, 'test.txt');
    await writeFileSafe(testFile, 'hello world');
    const content = await readFileSafe(testFile);
    expect(content).toBe('hello world');
  });

  it('removes directories recursively', async () => {
    const testDir = path.join(tempDir, 'to-remove');
    await ensureDir(testDir);
    await writeFileSafe(path.join(testDir, 'file.txt'), 'content');
    await removeDir(testDir);
    await expect(fs.access(testDir)).rejects.toThrow();
  });

  it('generates valid UUID project IDs', () => {
    const id = generateProjectId();
    expect(isValidProjectId(id)).toBe(true);
  });

  it('validates project IDs correctly', () => {
    expect(isValidProjectId('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(isValidProjectId('invalid')).toBe(false);
    expect(isValidProjectId('')).toBe(false);
    expect(isValidProjectId('../../../etc/passwd')).toBe(false);
  });

  it('returns correct project directories', () => {
    const projectId = 'test-project';
    expect(getProjectDir(projectId)).toBe(path.join(getStorage().projectsRoot, projectId));
    expect(getMetadataDir(projectId)).toBe(path.join(getStorage().projectsRoot, projectId, 'metadata'));
    expect(getSourceDir(projectId)).toBe(path.join(getStorage().projectsRoot, projectId, 'source'));
  });

  it('returns correct manifest path', () => {
    const projectId = 'test-project';
    expect(getManifestPath(projectId)).toBe(path.join(getStorage().projectsRoot, projectId, 'metadata', 'import-manifest.json'));
  });

  it('writes and reads manifest files', async () => {
    const projectId = 'manifest-test';
    const manifest = { projectId, name: 'Test Project' };
    await writeManifestFile(projectId, manifest);
    const read = await readManifestFile(projectId);
    expect(read).toEqual(manifest);
  });

  it('checks project existence', async () => {
    const projectId = 'existence-test';
    expect(await projectExists(projectId)).toBe(false);
    const workspace = createProjectWorkspace(projectId);
    await ensureDir(workspace.projectDir);
    expect(await projectExists(projectId)).toBe(true);
  });

  it('cleans up project directories', async () => {
    const projectId = 'cleanup-test';
    const workspace = createProjectWorkspace(projectId);
    await ensureDir(workspace.projectDir);
    await writeFileSafe(path.join(workspace.projectDir, 'file.txt'), 'content');
    await cleanupProject(projectId);
    expect(await projectExists(projectId)).toBe(false);
  });
});
