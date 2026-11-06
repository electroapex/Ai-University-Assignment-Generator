import AdmZip from 'adm-zip';

export interface ArchiveLimits {
  maxEntries: number;
  maxTotalSizeBytes: number;
  maxFileSizeBytes: number;
  maxDepth: number;
  timeoutMs: number;
}

export const DEFAULT_ARCHIVE_LIMITS: ArchiveLimits = {
  maxEntries: 10000,
  maxTotalSizeBytes: 200 * 1024 * 1024,
  maxFileSizeBytes: 50 * 1024 * 1024,
  maxDepth: 20,
  timeoutMs: 60000,
};

export class ArchiveValidationError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
    this.name = 'ArchiveValidationError';
  }
}

export interface ArchiveEntry {
  path: string;
  size: number;
  isDirectory: boolean;
}

export function validateArchive(
  zipBuffer: Buffer,
  limits: ArchiveLimits = DEFAULT_ARCHIVE_LIMITS,
): ArchiveEntry[] {
  if (!zipBuffer || zipBuffer.length === 0) {
    throw new ArchiveValidationError('Archive is empty', 'EMPTY_ARCHIVE');
  }

  let zip: AdmZip;
  try {
    zip = new AdmZip(zipBuffer);
  } catch {
    throw new ArchiveValidationError('Invalid or corrupted ZIP archive', 'INVALID_ZIP');
  }

  const entries = zip.getEntries();
  if (entries.length === 0) {
    throw new ArchiveValidationError('Archive contains no entries', 'EMPTY_ARCHIVE');
  }

  if (entries.length > limits.maxEntries) {
    throw new ArchiveValidationError(
      `Archive exceeds maximum entry count (${limits.maxEntries})`,
      'ENTRY_LIMIT_EXCEEDED',
    );
  }

  let totalSize = 0;
  const validatedEntries: ArchiveEntry[] = [];

  for (const entry of entries) {
    totalSize += entry.header.size;

    if (totalSize > limits.maxTotalSizeBytes) {
      throw new ArchiveValidationError(
        `Archive exceeds maximum total size (${limits.maxTotalSizeBytes} bytes)`,
        'SIZE_LIMIT_EXCEEDED',
      );
    }

    if (entry.header.size > limits.maxFileSizeBytes) {
      throw new ArchiveValidationError(
        `File "${entry.entryName}" exceeds maximum file size (${limits.maxFileSizeBytes} bytes)`,
        'FILE_SIZE_EXCEEDED',
      );
    }

    validatedEntries.push({
      path: entry.entryName,
      size: entry.header.size,
      isDirectory: entry.isDirectory,
    });
  }

  return validatedEntries;
}
