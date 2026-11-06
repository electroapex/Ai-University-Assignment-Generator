import { describe, it, expect } from 'vitest';
import { validateSafeRelativePath, PathSecurityError } from '../src/services/path-security.service.js';

describe('path-security.service', () => {
  describe('validateSafeRelativePath', () => {
    it('accepts valid relative paths', () => {
      expect(validateSafeRelativePath('src/index.ts')).toBe('src/index.ts');
      expect(validateSafeRelativePath('README.md')).toBe('README.md');
      expect(validateSafeRelativePath('a/b/c/d.txt')).toBe('a/b/c/d.txt');
    });

    it('rejects null bytes', () => {
      expect(() => validateSafeRelativePath('file\0.txt')).toThrow(PathSecurityError);
    });

    it('rejects absolute paths', () => {
      expect(() => validateSafeRelativePath('/etc/passwd')).toThrow(PathSecurityError);
    });

    it('rejects Windows drive paths', () => {
      expect(() => validateSafeRelativePath('C:\\Windows\\System32')).toThrow(PathSecurityError);
    });

    it('rejects UNC paths', () => {
      expect(() => validateSafeRelativePath('\\\\server\\share')).toThrow(PathSecurityError);
    });

    it('rejects path traversal with ../', () => {
      expect(() => validateSafeRelativePath('../etc/passwd')).toThrow(PathSecurityError);
    });

    it('rejects path traversal in middle of path', () => {
      expect(() => validateSafeRelativePath('src/../../etc/passwd')).toThrow(PathSecurityError);
    });

    it('rejects deeply nested paths exceeding max depth', () => {
      const deepPath = Array(25).fill('dir').join('/');
      expect(() => validateSafeRelativePath(deepPath)).toThrow(PathSecurityError);
    });

    it('accepts paths at max depth boundary', () => {
      const maxDepthPath = Array(20).fill('dir').join('/');
      expect(() => validateSafeRelativePath(maxDepthPath)).not.toThrow();
    });
  });
});
