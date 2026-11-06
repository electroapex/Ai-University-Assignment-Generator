const API_BASE = '/api';

export interface ImportManifestResponse {
  projectId: string;
  manifest: ImportManifest;
}

export interface ImportManifest {
  projectId: string;
  importMethod: 'zip' | 'github';
  originalUrl?: string;
  projectDisplayName: string;
  importTimestamp: string;
  totalFiles: number;
  totalBytes: number;
  files: ManifestFileEntry[];
  directories: string[];
  extensions: Record<string, number>;
  importStatus: 'complete' | 'partial';
  warnings: string[];
}

export interface ManifestFileEntry {
  relativePath: string;
  size: number;
  extension: string;
}

export interface ApiError {
  code: string;
  message: string;
}

export async function importFromZip(
  file: File,
  displayName?: string,
  onProgress?: (progress: number) => void,
): Promise<ImportManifestResponse> {
  const formData = new FormData();
  formData.append('projectZip', file);
  if (displayName) {
    formData.append('displayName', displayName);
  }

  const xhr = new XMLHttpRequest();

  return new Promise((resolve, reject) => {
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
      } else {
        try {
          const error = JSON.parse(xhr.responseText) as { error: ApiError };
          reject(new Error(error.error.message));
        } catch {
          reject(new Error(`Import failed with status ${xhr.status}`));
        }
      }
    });

    xhr.addEventListener('error', () => {
      reject(new Error('Network error during import'));
    });

    xhr.addEventListener('timeout', () => {
      reject(new Error('Import timed out'));
    });

    xhr.open('POST', `${API_BASE}/import/zip`);
    xhr.timeout = 300000;
    xhr.send(formData);
  });
}

export async function importFromGitHub(url: string): Promise<ImportManifestResponse> {
  const response = await fetch(`${API_BASE}/import/github`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  if (!response.ok) {
    const error = (await response.json()) as { error: ApiError };
    throw new Error(error.error.message);
  }

  return response.json() as Promise<ImportManifestResponse>;
}

export async function getManifest(projectId: string): Promise<ImportManifest> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/manifest`);

  if (!response.ok) {
    const error = (await response.json()) as { error: ApiError };
    throw new Error(error.error.message);
  }

  return response.json() as Promise<ImportManifest>;
}

export async function deleteProject(projectId: string): Promise<void> {
  const response = await fetch(`${API_BASE}/projects/${projectId}`, {
    method: 'DELETE',
  });

  if (!response.ok && response.status !== 204) {
    const error = (await response.json()) as { error: ApiError };
    throw new Error(error.error.message);
  }
}

export interface ScanStatusResponse {
  projectId: string;
  status: 'queued' | 'scanning' | 'completed' | 'partial' | 'failed';
  progress: number;
  filesScanned: number;
  totalFiles: number | null;
  startedAt: string;
  completedAt: string | null;
  truncated: boolean;
}

export interface ScanSummary {
  totalFiles: number;
  totalDirectories: number;
  totalBytes: number;
  languages: Array<{ name: string; fileCount: number; totalBytes: number }>;
  manifests: Array<{ relativePath: string; format: string; dependencies: string[] }>;
  frameworkEvidence: Array<{ name: string; confidence: string; evidence: string[] }>;
}

export interface ScannedFile {
  relativePath: string;
  category: string;
  extension: string;
  size: number;
  language: string | null;
  includedInDetail: boolean;
  isBinary: boolean;
  isGenerated: boolean;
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

export async function startScan(projectId: string): Promise<ScanStatusResponse> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/scan`, {
    method: 'POST',
  });

  if (!response.ok) {
    const error = (await response.json()) as { error: ApiError };
    throw new Error(error.error.message);
  }

  return response.json() as Promise<ScanStatusResponse>;
}

export async function getScanStatus(projectId: string): Promise<ScanStatusResponse> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/scan/status`);

  if (!response.ok) {
    const error = (await response.json()) as { error: ApiError };
    throw new Error(error.error.message);
  }

  return response.json() as Promise<ScanStatusResponse>;
}

export async function getScanSummary(projectId: string): Promise<ScanSummary> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/scan/summary`);

  if (!response.ok) {
    const error = (await response.json()) as { error: ApiError };
    throw new Error(error.error.message);
  }

  return response.json() as Promise<ScanSummary>;
}

export async function getScanFiles(
  projectId: string,
  page: number = 1,
  pageSize: number = 50,
): Promise<PaginatedFiles> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  const response = await fetch(`${API_BASE}/projects/${projectId}/scan/files?${params}`);

  if (!response.ok) {
    const error = (await response.json()) as { error: ApiError };
    throw new Error(error.error.message);
  }

  return response.json() as Promise<PaginatedFiles>;
}

export async function getScanTree(projectId: string): Promise<DirectoryTree> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/scan/tree`);

  if (!response.ok) {
    const error = (await response.json()) as { error: ApiError };
    throw new Error(error.error.message);
  }

  return response.json() as Promise<DirectoryTree>;
}

export async function getScanWarnings(projectId: string): Promise<Array<{ code: string; message: string; filePath?: string }>> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/scan/warnings`);

  if (!response.ok) {
    const error = (await response.json()) as { error: ApiError };
    throw new Error(error.error.message);
  }

  return response.json();
}

export async function getScanErrors(projectId: string): Promise<Array<{ code: string; message: string; filePath?: string }>> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/scan/errors`);

  if (!response.ok) {
    const error = (await response.json()) as { error: ApiError };
    throw new Error(error.error.message);
  }

  return response.json();
}
