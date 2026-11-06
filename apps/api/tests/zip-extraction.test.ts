import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { extractZipSafely, ExtractionError } from '../src/services/zip-extraction.service';
import { ArchiveValidationError } from '../src/services/archive-validator.service';
import { initializeStorage } from '../src/services/storage.service';

describe('zip-extraction.service', () => {
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'zip-extraction-test-'));
    initializeStorage(tempDir);
  });

  afterAll(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('extracts a valid ZIP archive', async () => {
    const AdmZip = (await import('adm-zip')).default;
    const zip = new AdmZip();
    zip.addFile('README.md', Buffer.from('# Test Project'));
    zip.addFile('src/index.ts', Buffer.from('export const a = 1;'));
    zip.addFile('src/utils/helper.ts', Buffer.from('export const b = 2;'));
    const buffer = zip.toBuffer();

    const projectId = 'valid-zip-test';
    const result = await extractZipSafely(buffer, projectId);

    expect(result.files).toHaveLength(3);
    expect(result.files[0].relativePath).toBe('README.md');
    expect(result.files[0].size).toBeGreaterThan(0);
    expect(result.warnings).toHaveLength(0);
  });

  it('rejects an empty ZIP archive', async () => {
    const AdmZip = (await import('adm-zip')).default;
    const zip = new AdmZip();
    const buffer = zip.toBuffer();

    await expect(extractZipSafely(buffer, 'empty-zip-test')).rejects.toThrow(ArchiveValidationError);
  });

  it('rejects a non-ZIP buffer', async () => {
    const buffer = Buffer.from('this is not a zip file');
    await expect(extractZipSafely(buffer, 'non-zip-test')).rejects.toThrow(ArchiveValidationError);
  });

  it('rejects null byte in path', async () => {
    const AdmZip = (await import('adm-zip')).default;
    const zip = new AdmZip();
    zip.addFile('file\0.txt', Buffer.from('content'));
    const buffer = zip.toBuffer();

    await expect(extractZipSafely(buffer, 'null-byte-test')).rejects.toThrow(ExtractionError);
  });

  it('rejects archives exceeding max entries', async () => {
    const AdmZip = (await import('adm-zip')).default;
    const zip = new AdmZip();
    for (let i = 0; i < 100; i++) {
      zip.addFile(`file${i}.txt`, Buffer.from(`content ${i}`));
    }
    const buffer = zip.toBuffer();

    await expect(
      extractZipSafely(buffer, 'max-entries-test', {
        maxEntries: 50,
        maxTotalSizeBytes: 1024 * 1024,
        maxFileSizeBytes: 1024 * 1024,
        maxDepth: 20,
        timeoutMs: 60000,
      }),
    ).rejects.toThrow(ArchiveValidationError);
  });

  it('rejects archives exceeding total size limit', async () => {
    const AdmZip = (await import('adm-zip')).default;
    const zip = new AdmZip();
    zip.addFile('large.txt', Buffer.alloc(1024 * 1024, 'a'));
    const buffer = zip.toBuffer();

    await expect(
      extractZipSafely(buffer, 'max-size-test', {
        maxEntries: 100,
        maxTotalSizeBytes: 512 * 1024,
        maxFileSizeBytes: 1024 * 1024,
        maxDepth: 20,
        timeoutMs: 60000,
      }),
    ).rejects.toThrow(ArchiveValidationError);
  });

  it('rejects individual files exceeding max file size', async () => {
    const AdmZip = (await import('adm-zip')).default;
    const zip = new AdmZip();
    zip.addFile('huge.txt', Buffer.alloc(1024 * 1024, 'b'));
    const buffer = zip.toBuffer();

    await expect(
      extractZipSafely(buffer, 'max-file-size-test', {
        maxEntries: 100,
        maxTotalSizeBytes: 1024 * 1024,
        maxFileSizeBytes: 512 * 1024,
        maxDepth: 20,
        timeoutMs: 60000,
      }),
    ).rejects.toThrow(ArchiveValidationError);
  });

  it('rejects deeply nested paths', async () => {
    const AdmZip = (await import('adm-zip')).default;
    const zip = new AdmZip();
    const deepPath = Array(30).fill('dir').join('/') + '/file.txt';
    zip.addFile(deepPath, Buffer.from('deep'));
    const buffer = zip.toBuffer();

    await expect(
      extractZipSafely(buffer, 'deep-nesting-test', {
        maxEntries: 100,
        maxTotalSizeBytes: 1024 * 1024,
        maxFileSizeBytes: 1024 * 1024,
        maxDepth: 10,
        timeoutMs: 60000,
      }),
    ).rejects.toThrow(ExtractionError);
  });

  it('creates directory entries for folders', async () => {
    const AdmZip = (await import('adm-zip')).default;
    const zip = new AdmZip();
    zip.addFile('src/', Buffer.alloc(0));
    zip.addFile('src/index.ts', Buffer.from('export {}'));
    const buffer = zip.toBuffer();

    const result = await extractZipSafely(buffer, 'directory-test');
    expect(result.files).toHaveLength(1);
    expect(result.files[0].relativePath).toBe('src/index.ts');
  });

  it('handles Windows drive letter paths', async () => {
    const AdmZip = (await import('adm-zip')).default;
    const zip = new AdmZip();
    zip.addFile('C:\\Windows\\system32\\file.txt', Buffer.from('content'));
    const buffer = zip.toBuffer();

    await expect(extractZipSafely(buffer, 'windows-drive-test')).rejects.toThrow(ExtractionError);
  });
});
