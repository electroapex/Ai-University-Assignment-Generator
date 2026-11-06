import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { importFromZip, deleteImportedProject } from '../src/services/import.service';
import { generateManifest } from '../src/services/import-manifest.service';
import { initializeStorage, getStorage } from '../src/services/storage.service';
import { buildZip, makeTempStorage, removeTemp } from './helpers';

let storageRoot: string;

beforeAll(async () => {
  storageRoot = await makeTempStorage();
  initializeStorage(storageRoot);
});

afterAll(async () => {
  await removeTemp(storageRoot);
});

describe('import manifest', () => {
  it('records deterministic facts about a clean import', async () => {
    const zip = buildZip({
      'index.js': 'console.log(1)',
      'lib/util.js': 'export {}',
      'styles.css': 'body {}',
    });

    const { projectId, manifest } = await importFromZip(zip, 'Clean');

    expect(manifest.importStatus).toBe('complete');
    expect(manifest.warnings).toHaveLength(0);
    expect(manifest.totalFiles).toBe(3);
    expect(manifest.totalBytes).toBeGreaterThan(0);
    expect(manifest.extensions['.js']).toBe(2);
    expect(manifest.extensions['.css']).toBe(1);
    expect(manifest.directories).toEqual(['lib']);
    expect(manifest.importTimestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    await deleteImportedProject(projectId);
  });

  it('does not expose absolute server paths or file contents', async () => {
    const zip = buildZip({ 'secret.txt': 'top-secret-value' });
    const { projectId, manifest } = await importFromZip(zip, 'Paths');

    const serialized = JSON.stringify(manifest);
    expect(serialized).not.toContain(storageRoot);
    expect(serialized).not.toContain('top-secret-value');
    expect(manifest).not.toHaveProperty('rootDir');

    await deleteImportedProject(projectId);
  });

  it('flags secret-bearing files without exposing their contents', async () => {
    const zip = buildZip({
      '.env': 'API_KEY=super-secret',
      'src/app.ts': 'export {}',
    });

    const { projectId, manifest } = await importFromZip(zip, 'Secrets');

    expect(manifest.importStatus).toBe('partial');
    expect(manifest.warnings.some(w => w.includes('.env'))).toBe(true);
    expect(JSON.stringify(manifest)).not.toContain('super-secret');

    await deleteImportedProject(projectId);
  });

  it('persists the manifest inside the project workspace', async () => {
    const zip = buildZip({ 'a.txt': 'a' });
    const { projectId } = await importFromZip(zip, 'Persist');

    const manifestPath = path.join(getStorage().projectsRoot, projectId, 'metadata', 'import-manifest.json');
    expect(await fs.readFile(manifestPath, 'utf-8')).toContain('"projectId"');

    await deleteImportedProject(projectId);
  });

  it('returns an empty manifest for a project with no files', async () => {
    const manifest = await generateManifest({
      projectId: '00000000-0000-0000-0000-0000000000ff',
      importMethod: 'zip',
      displayName: 'Empty',
      files: [],
      warnings: [],
    });

    expect(manifest.totalFiles).toBe(0);
    expect(manifest.totalBytes).toBe(0);
    expect(manifest.directories).toHaveLength(0);
    expect(manifest.importStatus).toBe('complete');
  });
});
