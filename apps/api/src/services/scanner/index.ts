export {
  startScan,
  getScanStatus,
  getScanResult,
  getScanSummary,
  getPaginatedFiles,
  getDirectoryTree,
  getScanWarnings,
  getScanErrors,
  isScanInProgress,
  ScanError,
} from './scan-service.js';
export { walkWorkspace } from './file-walker.js';
export { classifyFile, isBinaryExtension, isGeneratedDir } from './file-classifier.js';
export { detectManifests } from './manifest-detector.js';
export { detectProjectRoots } from './project-root-detector.js';
export { collectFrameworkEvidence } from './framework-evidence.js';
export type {
  ScanResult,
  ScanStatus,
  ScanSummary,
  ScanLimits,
  ScanStatusResponse,
  PaginatedFiles,
  DirectoryTree,
  ScannedFile,
  ScannedDirectory,
  LanguageInfo,
  ManifestInfo,
  FrameworkEvidence,
  ProjectRootCandidate,
  ScanWarning,
  FileCategory,
} from './scan-types.js';
export { DEFAULT_SCAN_LIMITS } from './scan-types.js';
