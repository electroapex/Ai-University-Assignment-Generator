export type FileCategory =
  | 'source'
  | 'header'
  | 'test'
  | 'config'
  | 'manifest'
  | 'documentation'
  | 'asset'
  | 'generated'
  | 'lockfile'
  | 'environment'
  | 'unknown';

export type ScanStatus = 'queued' | 'scanning' | 'completed' | 'partial' | 'failed';

export interface ScanLimits {
  maxFiles: number;
  maxDirectories: number;
  maxBytes: number;
  maxDepth: number;
  maxFileSizeBytes: number;
}

export const DEFAULT_SCAN_LIMITS: ScanLimits = {
  maxFiles: 50000,
  maxDirectories: 5000,
  maxBytes: 500 * 1024 * 1024,
  maxDepth: 30,
  maxFileSizeBytes: 10 * 1024 * 1024,
};

export interface ScannedFile {
  relativePath: string;
  category: FileCategory;
  extension: string;
  size: number;
  language: string | null;
  includedInDetail: boolean;
  isBinary: boolean;
  isGenerated: boolean;
}

export interface ScannedDirectory {
  relativePath: string;
  fileCount: number;
  isEmpty: boolean;
}

export interface LanguageInfo {
  name: string;
  fileCount: number;
  totalBytes: number;
}

export interface ManifestInfo {
  relativePath: string;
  format: string;
  dependencies: string[];
}

export interface FrameworkEvidence {
  name: string;
  confidence: 'high' | 'medium' | 'low';
  evidence: string[];
}

export interface ProjectRootCandidate {
  relativePath: string;
  confidence: 'high' | 'medium' | 'low';
  evidence: string[];
}

export interface ScanWarning {
  code: string;
  message: string;
  filePath?: string;
}

export interface ScanErrorEntry {
  code: string;
  message: string;
  filePath?: string;
}

export interface ScanSummary {
  totalFiles: number;
  totalDirectories: number;
  totalBytes: number;
  languages: LanguageInfo[];
  manifests: ManifestInfo[];
  frameworkEvidence: FrameworkEvidence[];
}

export interface ScanResult {
  schemaVersion: number;
  projectId: string;
  status: ScanStatus;
  startedAt: string;
  completedAt: string | null;
  summary: ScanSummary;
  roots: ProjectRootCandidate[];
  files: ScannedFile[];
  directories: ScannedDirectory[];
  warnings: ScanWarning[];
  errors: ScanErrorEntry[];
  limits: ScanLimits;
  truncated: boolean;
}

export interface ScanStatusResponse {
  projectId: string;
  status: ScanStatus;
  progress: number;
  filesScanned: number;
  totalFiles: number | null;
  startedAt: string;
  completedAt: string | null;
  truncated: boolean;
}

export interface PaginatedFiles {
  files: ScannedFile[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface DirectoryTree {
  name: string;
  path: string;
  children: DirectoryTree[];
  fileCount: number;
}
