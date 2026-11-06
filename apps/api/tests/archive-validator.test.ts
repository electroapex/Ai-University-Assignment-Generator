import { describe, it, expect } from 'vitest';
import AdmZip from 'adm-zip';
import { validateArchive, ArchiveValidationError, DEFAULT_ARCHIVE_LIMITS } from '../src/services/archive-validator.service.js';

describe('archive-validator.service', () => {
  describe('validateArchive', () => {
    it('accepts a valid ZIP archive', () => {
      const zip = new AdmZip();
      zip.addFile('hello.txt', Buffer.from('Hello World'));

      const entries = validateArchive(zip.toBuffer());
      expect(entries).toHaveLength(1);
      expect(entries[0].path).toBe('hello.txt');
      expect(entries[0].size).toBeGreaterThan(0);
    });

    it('rejects an empty buffer', () => {
      expect(() => validateArchive(Buffer.alloc(0))).toThrow(ArchiveValidationError);
    });

    it('rejects a non-ZIP buffer', () => {
      expect(() => validateArchive(Buffer.from('not a zip file at all'))).toThrow(ArchiveValidationError);
    });

    it('rejects archives exceeding entry count limit', () => {
      const zip = new AdmZip();
      for (let i = 0; i < 10; i++) {
        zip.addFile(`file${i}.txt`, Buffer.from(`content ${i}`));
      }

      const limits = { ...DEFAULT_ARCHIVE_LIMITS, maxEntries: 5 };
      expect(() => validateArchive(zip.toBuffer(), limits)).toThrow(ArchiveValidationError);
    });

    it('rejects archives exceeding total size limit', () => {
      const zip = new AdmZip();
      zip.addFile('big.txt', Buffer.alloc(2048, 'a'));

      const limits = { ...DEFAULT_ARCHIVE_LIMITS, maxTotalSizeBytes: 1024 };
      expect(() => validateArchive(zip.toBuffer(), limits)).toThrow(ArchiveValidationError);
    });

    it('rejects archives with single file exceeding file size limit', () => {
      const zip = new AdmZip();
      zip.addFile('huge.bin', Buffer.alloc(1024, 'x'));
      zip.addFile('small.txt', Buffer.from('hi'));

      const limits = { ...DEFAULT_ARCHIVE_LIMITS, maxFileSizeBytes: 512 };
      expect(() => validateArchive(zip.toBuffer(), limits)).toThrow(ArchiveValidationError);
    });

    it('counts both files and directories', () => {
      const zip = new AdmZip();
      zip.addFile('dir/', Buffer.alloc(0));
      zip.addFile('dir/file.txt', Buffer.from('content'));
      zip.addFile('root.txt', Buffer.from('root'));
      zip.addFile('dir/sub/', Buffer.alloc(0));

      const entries = validateArchive(zip.toBuffer());
      expect(entries.length).toBeGreaterThanOrEqual(3);

      const dirs = entries.filter(e => e.isDirectory);
      const files = entries.filter(e => !e.isDirectory);
      expect(dirs.length).toBeGreaterThanOrEqual(1);
      expect(files.length).toBeGreaterThanOrEqual(2);
    });
  });
});
