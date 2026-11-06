import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseGitHubUrl, downloadGitHubArchive, GitHubError } from '../src/services/github.service';

describe('parseGitHubUrl', () => {
  it('parses a root repository URL', () => {
    const info = parseGitHubUrl('https://github.com/owner/repo');
    expect(info.owner).toBe('owner');
    expect(info.repo).toBe('repo');
    expect(info.isSubdirectory).toBe(false);
  });

  it('parses a repository URL with trailing slash', () => {
    const info = parseGitHubUrl('https://github.com/owner/repo/');
    expect(info.owner).toBe('owner');
    expect(info.repo).toBe('repo');
  });

  it('parses a repository URL with .git suffix', () => {
    const info = parseGitHubUrl('https://github.com/owner/repo.git');
    expect(info.owner).toBe('owner');
    expect(info.repo).toBe('repo.git');
  });

  it('parses a tree URL with branch', () => {
    const info = parseGitHubUrl('https://github.com/owner/repo/tree/main');
    expect(info.owner).toBe('owner');
    expect(info.repo).toBe('repo');
    expect(info.branch).toBe('main');
    expect(info.isSubdirectory).toBe(true);
  });

  it('parses a tree URL with branch and subdirectory path', () => {
    const info = parseGitHubUrl('https://github.com/owner/repo/tree/develop/src/lib');
    expect(info.branch).toBe('develop');
    expect(info.subdirectoryPath).toBe('src/lib');
    expect(info.isSubdirectory).toBe(true);
  });

  it('rejects a malformed URL', () => {
    expect(() => parseGitHubUrl('not-a-url')).toThrow(GitHubError);
  });

  it('rejects a non-GitHub hostname', () => {
    expect(() => parseGitHubUrl('https://gitlab.com/owner/repo')).toThrow(GitHubError);
  });

  it('rejects credentials embedded in the URL', () => {
    expect(() => parseGitHubUrl('https://user:token@github.com/owner/repo')).toThrow(GitHubError);
  });

  it('rejects plain HTTP URLs', () => {
    expect(() => parseGitHubUrl('http://github.com/owner/repo')).toThrow(GitHubError);
  });

  it('rejects URLs with insufficient path segments', () => {
    expect(() => parseGitHubUrl('https://github.com/owner')).toThrow(GitHubError);
  });

  it('rejects URLs with unsupported path segments', () => {
    expect(() => parseGitHubUrl('https://github.com/owner/repo/issues')).toThrow(GitHubError);
  });
});

describe('downloadGitHubArchive', () => {
  const repo = { owner: 'owner', repo: 'repo', branch: 'HEAD', isSubdirectory: false };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the archive buffer on success', async () => {
    const zipData = Buffer.from('fake-zip-data');
    const mockResponse = new Response(zipData, { status: 200 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockResponse));

    const result = await downloadGitHubArchive(repo, 5000);
    expect(result.buffer.length).toBeGreaterThan(0);
    expect(result.actualBranch).toBe('main');
  });

  it('maps 404 to NOT_FOUND', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })));

    await expect(downloadGitHubArchive(repo, 5000)).rejects.toThrow(/not found/i);
  });

  it('maps rate limit headers to RATE_LIMITED', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('', { status: 403, headers: { 'X-RateLimit-Remaining': '0' } }),
      ),
    );

    await expect(downloadGitHubArchive(repo, 5000)).rejects.toThrow(/rate limit/i);
  });

  it('maps 403 without rate limit to FORBIDDEN', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 403 })));

    await expect(downloadGitHubArchive(repo, 5000)).rejects.toThrow(GitHubError);
  });

  it('rejects an empty download', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(new Uint8Array(), { status: 200 })),
    );

    await expect(downloadGitHubArchive(repo, 5000)).rejects.toThrow(/empty/i);
  });

  it('maps a network failure to DOWNLOAD_FAILED', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('fetch failed')),
    );

    await expect(downloadGitHubArchive(repo, 5000)).rejects.toThrow(/download/i);
  });

  it('maps an abort to TIMEOUT', async () => {
    const abortError = Object.assign(new Error('The operation was aborted'), {
      name: 'AbortError',
    });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abortError));

    await expect(downloadGitHubArchive(repo, 5000)).rejects.toThrow(/timed out/i);
  });

  it('rejects subdirectory imports', async () => {
    const subdirRepo = { ...repo, isSubdirectory: true, subdirectoryPath: 'src' };
    await expect(downloadGitHubArchive(subdirRepo, 5000)).rejects.toThrow(/not supported/i);
  });
});
