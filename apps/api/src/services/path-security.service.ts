import path from 'node:path';

export class PathSecurityError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
    this.name = 'PathSecurityError';
  }
}

export function validateSafeRelativePath(
  entryPath: string,
  maxDepth: number = 20,
): string {
  if (entryPath.includes('\0')) {
    throw new PathSecurityError('Path contains null byte', 'NULL_BYTE');
  }

  if (path.isAbsolute(entryPath)) {
    throw new PathSecurityError(`Absolute paths are not allowed: ${entryPath}`, 'ABSOLUTE_PATH');
  }

  if (/^[a-zA-Z]:/.test(entryPath)) {
    throw new PathSecurityError(`Windows drive paths are not allowed: ${entryPath}`, 'WINDOWS_DRIVE');
  }

  if (entryPath.startsWith('\\\\') || entryPath.startsWith('//')) {
    throw new PathSecurityError(`UNC paths are not allowed: ${entryPath}`, 'UNC_PATH');
  }

  const normalized = path.normalize(entryPath);

  if (normalized.startsWith('../') || normalized === '..') {
    throw new PathSecurityError(`Path traversal detected: ${entryPath}`, 'PATH_TRAVERSAL');
  }

  const parts = normalized.split('/');
  const depth = parts.filter(p => p !== '.' && p !== '').length;

  if (depth > maxDepth) {
    throw new PathSecurityError(
      `Path exceeds maximum nesting depth (${maxDepth}): ${entryPath}`,
      'DEPTH_EXCEEDED',
    );
  }

  if (parts.includes('..')) {
    throw new PathSecurityError(`Path traversal detected: ${entryPath}`, 'PATH_TRAVERSAL');
  }

  const resolved = path.resolve('/workspace', normalized);
  const workspaceResolved = path.resolve('/workspace');

  if (!resolved.startsWith(workspaceResolved + path.sep) && resolved !== workspaceResolved) {
    throw new PathSecurityError(`Path escapes workspace: ${entryPath}`, 'PATH_ESCAPE');
  }

  return normalized;
}

export function detectSecretFiles(filePaths: string[]): string[] {
  const secretPatterns = [
    /\.env$/,
    /\.env\.(local|development|production|test)$/,
    /\.env\..*$/,
    /credentials?\.(json|yml|yaml|xml)$/,
    /secret[_-]?(key|token)?\.(json|yml|yaml)$/,
    /id_(rsa|dsa|ed25519|ecdsa)$/,
    /\.pem$/,
    /\.p12$/,
    /\.pfx$/,
    /keystore$/,
    /truststore$/,
    /service[_-]?account\.json$/,
    /[_-]?secrets?\.(json|yml|yaml|properties)$/,
    /\.aws\/credentials$/,
    /\.ssh\/id_/,
  ];

  return filePaths.filter(fp =>
    secretPatterns.some(pattern => pattern.test(fp)),
  );
}
