import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { importFromZip, getImportManifest, deleteImportedProject, validateProjectAccess } from '../src/services/import.service';
import { ArchiveValidationError } from '../src/services/archive-validator.service';
import { initializeStorage, getSourceDir } from '../src/services/storage.service';
import { buildEmptyZip, buildZip, makeTempStorage, pathExists, removeTemp } from './helpers';

let storageRoot: string;

beforeAll(async () => {
  storageRoot = await makeTempStorage();
  initializeStorage(storageRoot);
  await fs.mkdir(path.join(storageRoot, 'projects'), { recursive: true });
});

afterAll(async () => {
  await removeTemp(storageRoot);
});

describe('ZIP import', () => {
  it('imports a valid ZIP and writes extracted files', async () => {
    const zip = buildZip({
      'README.md': '# Demo',
      'src/index.ts': 'export const a = 1;',
      'src/utils/helper.ts': 'export const b = 2;',
    });

    const { projectId, manifest } = await importFromZip(zip, 'Demo');

    expect(manifest.importMethod).toBe('zip');
    expect(manifest.projectDisplayName).toBe('Demo');
    expect(manifest.totalFiles).toBe(3);
    expect(manifest.directories).toContain('src');
    expect(manifest.extensions['.ts']).toBe(2);

    const readmePath = path.join(getSourceDir(projectId), 'README.md');
    expect(await pathExists(readmePath)).toBe(true);

    await deleteImportedProject(projectId);
  });

  it('rejects an empty archive', async () => {
    await expect(importFromZip(buildEmptyZip())).rejects.toThrow(ArchiveValidationError);
  });

  it('rejects an invalid ZIP', async () => {
    await expect(importFromZip(Buffer.from('this is not a zip file'))).rejects.toThrow(
      ArchiveValidationError,
    );
  });

  it('rejects an archive exceeding entry limits', async () => {
    const zip = buildZip({ 'a.txt': 'a', 'b.txt': 'b' });

    await expect(
      importFromZip(zip, undefined, {
        maxEntries: 1,
        maxTotalSizeBytes: 1024 * 1024,
        maxFileSizeBytes: 1024 * 1024,
        maxDepth: 20,
        timeoutMs: 60000,
      }),
    ).rejects.toThrow(ArchiveValidationError);
  });

  it('rejects an archive exceeding total extraction size', async () => {
    const zip = buildZip({ 'big.txt': 'x'.repeat(2048) });

    await expect(
      importFromZip(zip, undefined, {
        maxEntries: 100,
        maxTotalSizeBytes: 1024,
        maxFileSizeBytes: 1024 * 1024,
        maxDepth: 20,
        timeoutMs: 60000,
      }),
    ).rejects.toThrow(ArchiveValidationError);
  });

  it('creates isolated workspaces per project', async () => {
    const zipA = buildZip({ 'a.txt': 'a' });
    const zipB = buildZip({ 'b.txt': 'b' });

    const first = await importFromZip(zipA, 'A');
    const second = await importFromZip(zipB, 'B');

    expect(first.projectId).not.toBe(second.projectId);
    expect(await pathExists(path.join(getSourceDir(first.projectId), 'a.txt'))).toBe(true);
    expect(await pathExists(path.join(getSourceDir(first.projectId), 'b.txt'))).toBe(false);
    expect(await pathExists(path.join(getSourceDir(second.projectId), 'b.txt'))).toBe(true);

    await deleteImportedProject(first.projectId);
    await deleteImportedProject(second.projectId);
  });
});

describe('project lifecycle', () => {
  it('retrieves a manifest after import', async () => {
    const zip = buildZip({ 'package.json': '{}' });
    const { projectId } = await importFromZip(zip, 'Lifecycle');

    const manifest = await getImportManifest(projectId);
    expect(manifest).not.toBeNull();
    expect(manifest?.projectId).toBe(projectId);

    await deleteImportedProject(projectId);
  });

  it('deletes an imported project and revokes access', async () => {
    const zip = buildZip({ 'app.ts': 'export {}' });
    const { projectId } = await importFromZip(zip, 'ToDelete');
    expect(await validateProjectAccess(projectId)).toBe(true);

    await deleteImportedProject(projectId);
    expect(await validateProjectAccess(projectId)).toBe(false);
  });

  it('rejects invalid project identifiers', async () => {
    expect(await getImportManifest('../../etc/passwd')).toBeNull();
    expect(await validateProjectAccess('not-a-uuid')).toBe(false);
    await expect(deleteImportedProject('not-a-uuid')).rejects.toThrow();
  });
});
