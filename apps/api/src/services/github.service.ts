import { promises as fs } from 'node:fs';
import { createProjectWorkspace, ensureDir } from './storage.service.js';

export interface GitHubRepoInfo {
  owner: string;
  repo: string;
  branch: string;
  isSubdirectory: boolean;
  subdirectoryPath?: string;
}

export class GitHubError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode?: number,
  ) {
    super(message);
    this.name = 'GitHubError';
  }
}

export function parseGitHubUrl(url: string): GitHubRepoInfo {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new GitHubError('Invalid URL format', 'INVALID_URL');
  }

  if (parsed.protocol !== 'https:') {
    throw new GitHubError('Only HTTPS URLs are allowed', 'NON_HTTPS');
  }

  if (parsed.hostname !== 'github.com') {
    throw new GitHubError('Only GitHub URLs are allowed', 'INVALID_HOST');
  }

  if (parsed.username || parsed.password) {
    throw new GitHubError('Credentials in URL are not allowed', 'CREDENTIALS_IN_URL');
  }

  const pathParts = parsed.pathname.split('/').filter(Boolean);

  if (pathParts.length < 2) {
    throw new GitHubError('Invalid GitHub repository URL', 'INVALID_URL');
  }

  const owner = pathParts[0];
  const repo = pathParts[1];

  if (!owner || !repo) {
    throw new GitHubError('Invalid GitHub repository URL', 'INVALID_URL');
  }

  if (pathParts.length >= 4 && pathParts[2] === 'tree') {
    const branch = pathParts[3];
    const subdirectoryPath = pathParts.slice(4).join('/');
    return { owner, repo, branch, isSubdirectory: true, subdirectoryPath };
  }

  if (pathParts.length > 2 && pathParts[2] !== 'tree') {
    throw new GitHubError(
      'URL contains unsupported path segments. Use format: https://github.com/owner/repository or https://github.com/owner/repository/tree/branch',
      'UNSUPPORTED_URL_FORMAT',
    );
  }

  return { owner, repo, branch: 'HEAD', isSubdirectory: false };
}

export async function downloadGitHubArchive(
  repoInfo: GitHubRepoInfo,
  timeoutMs: number = 30000,
): Promise<{ buffer:Buffer; actualBranch: string }> {
  const { owner, repo, branch, isSubdirectory } = repoInfo;

  if (isSubdirectory) {
    throw new GitHubError(
      'Subdirectory imports are not supported. Please provide the repository root URL or upload a ZIP file containing the subdirectory.',
      'SUBDIR_NOT_SUPPORTED',
      400,
    );
  }

  const archiveUrl = branch === 'HEAD'
    ? `https://api.github.com/repos/${owner}/${repo}/zipball`
    : `https://api.github.com/repos/${owner}/${repo}/zipball/${encodeURIComponent(branch)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(archiveUrl, {
      headers: {
        'User-Agent': 'DocGen-Importer/1.0',
        'Accept': 'application/vnd.github.v3+json',
      },
      redirect: 'follow',
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (response.status === 404) {
      throw new GitHubError(
        `Repository or branch not found: ${owner}/${repo}${branch !== 'HEAD' ? ` (${branch})` : ''}`,
        'NOT_FOUND',
        404,
      );
    }

    if (response.status === 403) {
      const rateLimitRemaining = response.headers.get('X-RateLimit-Remaining');
      if (rateLimitRemaining === '0') {
        throw new GitHubError(
          'GitHub API rate limit exceeded. Please try again later.',
          'RATE_LIMITED',
          429,
        );
      }
      throw new GitHubError('Access denied by GitHub', 'FORBIDDEN', 403);
    }

    if (!response.ok) {
      throw new GitHubError(
        `GitHub request failed with status ${response.status}`,
        'REQUEST_FAILED',
        response.status,
      );
    }

    const finalUrl = response.url;
    if (finalUrl && !finalUrl.includes('github.com') && !finalUrl.includes('githubusercontent.com')) {
      throw new GitHubError('Redirect to unapproved destination', 'REDIRECT_UNAPPROVED');
    }

    const contentLength = response.headers.get('content-length');
    if (contentLength) {
      const size = parseInt(contentLength, 10);
      if (size > 500 * 1024 * 1024) {
        throw new GitHubError('Archive exceeds maximum size limit', 'SIZE_EXCEEDED');
      }
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.length === 0) {
      throw new GitHubError('Downloaded archive is empty', 'EMPTY_ARCHIVE');
    }

    const actualBranch = branch === 'HEAD' ? 'main' : branch;

    return { buffer, actualBranch };
  } catch (err) {
    clearTimeout(timeout);
    if (err instanceof GitHubError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new GitHubError('Download timed out', 'TIMEOUT');
    }
    throw new GitHubError(
      `Failed to download repository: ${err instanceof Error ? err.message : 'Unknown error'}`,
      'DOWNLOAD_FAILED',
    );
  }
}

export async function extractGitHubArchive(
  buffer: Buffer,
  projectId: string,
): Promise<{ files: Array<{ relativePath: string; size: number; extension: string }>; warnings: string[] }> {
  const AdmZip = (await import('adm-zip')).default;
  const zip = new AdmZip(buffer);
  const zipEntries = zip.getEntries();

  if (zipEntries.length === 0) {
    throw new Error('GitHub archive is empty');
  }

  const { sourceDir } = createProjectWorkspace(projectId);
  await ensureDir(sourceDir);

  const warnings: string[] = [];
  const extractedFiles: Array<{ relativePath: string; size: number; extension: string }> = [];
  const seenPaths = new Set<string>();

  for (const entry of zipEntries) {
    let entryName = entry.entryName;

    if (entryName.startsWith('/')) {
      entryName = entryName.slice(1);
    }

    const parts = entryName.split('/');
    if (parts.length > 1) {
      entryName = parts.slice(1).join('/');
    }

    if (!entryName) continue;

    const path = await import('node:path');
    const normalized = path.normalize(entryName);

    if (normalized.startsWith('../') || normalized === '..') {
      warnings.push(`Unsafe path skipped: ${entryName}`);
      continue;
    }

    if (seenPaths.has(normalized)) {
      warnings.push(`Duplicate path skipped: ${normalized}`);
      continue;
    }
    seenPaths.add(normalized);

    if (entry.isDirectory) {
      await ensureDir(path.join(sourceDir, normalized));
      continue;
    }

    const targetPath = path.join(sourceDir, normalized);
    const resolvedTarget = path.resolve(targetPath);
    const resolvedSource = path.resolve(sourceDir);

    if (!resolvedTarget.startsWith(resolvedSource + path.sep)) {
      warnings.push(`Path escapes workspace: ${entryName}`);
      continue;
    }

    await ensureDir(path.dirname(targetPath));

    const content = zip.readFile(entry.entryName);
    if (content === null) {
      warnings.push(`Could not read file: ${normalized}`);
      continue;
    }

    await fs.writeFile(targetPath, content);

    extractedFiles.push({
      relativePath: normalized,
      size: entry.header.size,
      extension: path.extname(normalized).toLowerCase(),
    });
  }

  return { files: extractedFiles, warnings };
}
