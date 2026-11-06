import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { importFromZip, importFromGitHub, getImportManifest, deleteImportedProject } from '../src/services/import.service';
import { initializeStorage } from '../src/services/storage.service';

describe('Import Service', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'import-test-'));
    initializeStorage(tempDir);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
    vi.unstubAllGlobals();
  });

  describe('ZIP Import', () => {
    it('imports a valid ZIP archive', async () => {
      const zip = new AdmZip();
      zip.addFile('README.md', Buffer.from('# Test Project'));
      zip.addFile('src/index.ts', Buffer.from('export const main = () => {};'));
      zip.addFile('package.json', Buffer.from('{"name":"test"}'));

      const zipBuffer = zip.toBuffer();
      const result = await importFromZip(zipBuffer, 'TestProject');

      expect(result.projectId).toBeDefined();
      expect(result.manifest.projectDisplayName).toBe('TestProject');
      expect(result.manifest.totalFiles).toBe(3);
      expect(result.manifest.importMethod).toBe('zip');
      expect(result.manifest.importStatus).toBe('complete');
    });

    it('rejects an empty ZIP archive', async () => {
      const zip = new AdmZip();
      const zipBuffer = zip.toBuffer();

      await expect(importFromZip(zipBuffer)).rejects.toThrow();
    });

    it('rejects an invalid ZIP buffer', async () => {
      const invalidBuffer = Buffer.from('this is not a zip file');
      await expect(importFromZip(invalidBuffer)).rejects.toThrow();
    });

    it('rejects ZIP exceeding entry limit', async () => {
      const zip = new AdmZip();
      for (let i = 0; i < 100; i++) {
        zip.addFile(`file${i}.txt`, Buffer.from(`content ${i}`));
      }
      const zipBuffer = zip.toBuffer();

      await expect(
        importFromZip(zipBuffer, undefined, {
          maxEntries: 50,
          maxTotalSizeBytes: 1024 * 1024,
          maxFileSizeBytes: 1024 * 1024,
          maxDepth: 20,
          timeoutMs: 60000,
        }),
      ).rejects.toThrow();
    });

    it('rejects ZIP exceeding total size limit', async () => {
      const zip = new AdmZip();
      zip.addFile('large.bin', Buffer.alloc(2048, 'a'));
      const zipBuffer = zip.toBuffer();

      await expect(
        importFromZip(zipBuffer, undefined, {
          maxEntries: 100,
          maxTotalSizeBytes: 1024,
          maxFileSizeBytes: 1024 * 1024,
          maxDepth: 20,
          timeoutMs: 60000,
        }),
      ).rejects.toThrow();
    });

    it('cleans up workspace on failed import', async () => {
      const invalidBuffer = Buffer.from('invalid');

      await expect(importFromZip(invalidBuffer)).rejects.toThrow();

      const projectsDir = path.join(tempDir, 'projects');
      const dirs = await fs.readdir(projectsDir);
      expect(dirs).toHaveLength(0);
    });
  });

  describe('GitHub Import', () => {
    it('imports from a valid GitHub URL', async () => {
      const zip = new AdmZip();
      zip.addFile('README.md', Buffer.from('# GH Project'));
      const zipBuffer = zip.toBuffer();

      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        url: 'https://codeload.github.com/owner/repo/zip/refs/heads/main',
        headers: new Headers({ 'content-length': String(zipBuffer.length) }),
        arrayBuffer: async () => zipBuffer.buffer.slice(zipBuffer.byteOffset, zipBuffer.byteOffset + zipBuffer.byteLength),
      }));

      const result = await importFromGitHub('https://github.com/owner/repo');

      expect(result.projectId).toBeDefined();
      expect(result.manifest.importMethod).toBe('github');
      expect(result.manifest.originalUrl).toBe('https://github.com/owner/repo');
    });

    it('rejects malformed GitHub URL', async () => {
      await expect(importFromGitHub('not-a-url')).rejects.toThrow();
    });

    it('rejects non-GitHub hostname', async () => {
      await expect(importFromGitHub('https://gitlab.com/owner/repo')).rejects.toThrow();
    });

    it('rejects GitHub URL with credentials', async () => {
      await expect(importFromGitHub('https://user:pass@github.com/owner/repo')).rejects.toThrow();
    });

    it('handles 404 from GitHub', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        headers: new Headers(),
      }));

      await expect(importFromGitHub('https://github.com/owner/nonexistent')).rejects.toThrow();
    });

    it('handles rate limit from GitHub', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        headers: new Headers({ 'X-RateLimit-Remaining': '0' }),
      }));

      await expect(importFromGitHub('https://github.com/owner/repo')).rejects.toThrow();
    });

    it('handles network timeout', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

      await expect(importFromGitHub('https://github.com/owner/repo')).rejects.toThrow();
    });

    it('cleans up workspace on failed GitHub import', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        headers: new Headers(),
      }));

      await expect(importFromGitHub('https://github.com/owner/nonexistent')).rejects.toThrow();

      const projectsDir = path.join(tempDir, 'projects');
      const dirs = await fs.readdir(projectsDir);
      expect(dirs).toHaveLength(0);
    });
  });

  describe('Manifest Operations', () => {
    it('retrieves manifest after import', async () => {
      const zip = new AdmZip();
      zip.addFile('test.txt', Buffer.from('test'));
      const zipBuffer = zip.toBuffer();

      const { projectId } = await importFromZip(zipBuffer, 'TestProject');
      const manifest = await getImportManifest(projectId);

      expect(manifest).not.toBeNull();
      expect(manifest?.projectDisplayName).toBe('TestProject');
    });

    it('returns null for non-existent project', async () => {
      const manifest = await getImportManifest('non-existent-id');
      expect(manifest).toBeNull();
    });
  });

  describe('Project Deletion', () => {
    it('deletes an imported project', async () => {
      const zip = new AdmZip();
      zip.addFile('test.txt', Buffer.from('test'));
      const zipBuffer = zip.toBuffer();

      const { projectId } = await importFromZip(zipBuffer);
      await deleteImportedProject(projectId);

      const manifest = await getImportManifest(projectId);
      expect(manifest).toBeNull();
    });
  });

  describe('Workspace Isolation', () => {
    it('creates isolated workspaces per project', async () => {
      const zip1 = new AdmZip();
      zip1.addFile('file1.txt', Buffer.from('project1'));
      const zipBuffer1 = zip1.toBuffer();

      const zip2 = new AdmZip();
      zip2.addFile('file2.txt', Buffer.from('project2'));
      const zipBuffer2 = zip2.toBuffer();

      const result1 = await importFromZip(zipBuffer1, 'Project1');
      const result2 = await importFromZip(zipBuffer2, 'Project2');

      expect(result1.projectId).not.toBe(result2.projectId);

      const projectsDir = path.join(tempDir, 'projects');
      const dirs = await fs.readdir(projectsDir);
      expect(dirs).toHaveLength(2);
    });
  });
});
