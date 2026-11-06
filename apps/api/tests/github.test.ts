import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parseGitHubUrl, downloadGitHubArchive, GitHubError } from '../src/services/github.service.js';

describe('github.service', () => {
  describe('parseGitHubUrl', () => {
    it('parses a root repository URL', () => {
      const info = parseGitHubUrl('https://github.com/owner/repo');
      expect(info.owner).toBe('owner');
      expect(info.repo).toBe('repo');
      expect(info.isSubdirectory).toBe(false);
    });

    it('parses a tree URL with branch', () => {
      const info = parseGitHubUrl('https://github.com/owner/repo/tree/main');
      expect(info.branch).toBe('main');
      expect(info.isSubdirectory).toBe(true);
    });

    it('parses a tree URL with branch and subdirectory path', () => {
      const info = parseGitHubUrl('https://github.com/owner/repo/tree/develop/src/lib');
      expect(info.branch).toBe('develop');
      expect(info.subdirectoryPath).toBe('src/lib');
    });

    it('rejects a malformed URL', () => {
      expect(() => parseGitHubUrl('not-a-url')).toThrow(GitHubError);
    });

    it('rejects a non-GitHub hostname', () => {
      expect(() => parseGitHubUrl('https://gitlab.com/owner/repo')).toThrow(GitHubError);
    });

    it('rejects plain HTTP URLs', () => {
      expect(() => parseGitHubUrl('http://github.com/owner/repo')).toThrow(GitHubError);
    });

    it('rejects credentials embedded in URL', () => {
      expect(() => parseGitHubUrl('https://user:token@github.com/owner/repo')).toThrow(GitHubError);
    });

    it('rejects URL with insufficient path segments', () => {
      expect(() => parseGitHubUrl('https://github.com/owner')).toThrow(GitHubError);
    });

    it('rejects unsupported path segments', () => {
      expect(() => parseGitHubUrl('https://github.com/owner/repo/issues')).toThrow(GitHubError);
    });
  });

  describe('downloadGitHubArchive', () => {
    const fetchMock = vi.fn();

    beforeEach(() => {
      global.fetch = fetchMock;
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('downloads archive successfully', async () => {
      const mockZipBuffer = Buffer.from('fake-zip-data');
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        url: 'https://codeload.github.com/owner/repo/zip/refs/heads/main',
        headers: new Headers({ 'content-length': String(mockZipBuffer.length) }),
        arrayBuffer: async () => mockZipBuffer.buffer.slice(
          mockZipBuffer.byteOffset,
          mockZipBuffer.byteOffset + mockZipBuffer.byteLength,
        ),
      });

      const result = await downloadGitHubArchive({
        owner: 'owner',
        repo: 'repo',
        branch: 'main',
        isSubdirectory: false,
      });
      expect(result.buffer.length).toBeGreaterThan(0);
      expect(result.actualBranch).toBe('main');
    });

    it('maps 404 to NOT_FOUND', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 404,
        url: 'https://api.github.com/repos/owner/nonexistent/zipball',
        headers: new Headers(),
        arrayBuffer: async () => new ArrayBuffer(0),
      });

      await expect(downloadGitHubArchive({
        owner: 'owner',
        repo: 'nonexistent',
        branch: 'main',
        isSubdirectory: false,
      })).rejects.toThrow(/not found/i);
    });

    it('maps rate limit to RATE_LIMITED', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 403,
        url: 'https://api.github.com/repos/owner/repo/zipball',
        headers: new Headers({ 'X-RateLimit-Remaining': '0' }),
        arrayBuffer: async () => new ArrayBuffer(0),
      });

      await expect(downloadGitHubArchive({
        owner: 'owner',
        repo: 'repo',
        branch: 'main',
        isSubdirectory: false,
      })).rejects.toThrow(/rate limit/i);
    });

    it('rejects subdirectory imports', async () => {
      await expect(downloadGitHubArchive({
        owner: 'owner',
        repo: 'repo',
        branch: 'main',
        isSubdirectory: true,
        subdirectoryPath: 'src',
      })).rejects.toThrow(/not supported/i);
    });

    it('rejects empty downloads', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        url: 'https://codeload.github.com/owner/repo/zip/refs/heads/main',
        headers: new Headers({ 'content-length': '0' }),
        arrayBuffer: async () => new ArrayBuffer(0),
      });

      await expect(downloadGitHubArchive({
        owner: 'owner',
    repo: 'repo',
        branch: 'main',
        isSubdirectory: false,
      })).rejects.toThrow(/empty/i);
    });

    it('maps network failure to DOWNLOAD_FAILED', async () => {
      fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));

      await expect(downloadGitHubArchive({
        owner: 'owner',
        repo: 'repo',
        branch: 'main',
        isSubdirectory: false,
      })).rejects.toThrow(GitHubError);
    });

    it('maps abort to TIMEOUT', async () => {
      const abortError = new Error('The operation was aborted');
      abortError.name = 'AbortError';
      fetchMock.mockRejectedValueOnce(abortError);

      await expect(downloadGitHubArchive({
        owner: 'owner',
        repo: 'repo',
        branch: 'main',
        isSubdirectory: false,
      })).rejects.toThrow(/timed out/i);
    });
  });
});
