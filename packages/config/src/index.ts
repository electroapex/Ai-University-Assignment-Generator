function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const config = {
  api: {
    port: num(process.env.PORT, 3001),
  },
  ai: {
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || 'gemini-2.0-flash',
  },
  storage: {
    path: process.env.STORAGE_PATH || './storage',
  },
  upload: {
    maxFileSizeMb: num(process.env.MAX_UPLOAD_SIZE_MB, 200),
  },
  archive: {
    maxEntries: num(process.env.MAX_ARCHIVE_ENTRIES, 10000),
    maxTotalSizeMb: num(process.env.MAX_EXTRACTED_SIZE_MB, 200),
    maxFileSizeMb: num(process.env.MAX_FILE_SIZE_MB, 50),
    maxDepth: num(process.env.MAX_ARCHIVE_DEPTH, 20),
    timeoutMs: num(process.env.ARCHIVE_TIMEOUT_MS, 60000),
  },
  github: {
    timeoutMs: num(process.env.GITHUB_TIMEOUT_MS, 30000),
  },
  scan: {
    maxFiles: num(process.env.SCAN_MAX_FILES, 50000),
    maxDirectories: num(process.env.SCAN_MAX_DIRECTORIES, 5000),
    maxBytes: num(process.env.SCAN_MAX_BYTES, 500 * 1024 * 1024),
    maxDepth: num(process.env.SCAN_MAX_DEPTH, 30),
    maxFileSizeBytes: num(process.env.SCAN_MAX_FILE_SIZE_BYTES, 10 * 1024 * 1024),
    pageSize: num(process.env.SCAN_PAGE_SIZE, 50),
  },
};
