import path from 'node:path';
import { getStorage } from './storage.service.js';

export function getScanDir(projectId: string): string {
  const { projectsRoot } = getStorage();
  return path.join(projectsRoot, projectId, 'scan');
}

export function getScanPath(projectId: string): string {
  return path.join(getScanDir(projectId), 'scan-result.json');
}

export function getScanStatusPath(projectId: string): string {
  return path.join(getScanDir(projectId), 'scan-status.json');
}

export async function writeScanFile(projectId: string, data: unknown): Promise<void> {
  const { writeFileSafe } = await import('./storage.service.js');
  await writeFileSafe(getScanPath(projectId), JSON.stringify(data, null, 2));
}

export async function writeScanStatus(projectId: string, status: unknown): Promise<void> {
  const { writeFileSafe } = await import('./storage.service.js');
  await writeFileSafe(getScanStatusPath(projectId), JSON.stringify(status, null, 2));
}

export async function readScanFile<T>(filePath: string): Promise<T | null> {
  try {
    const { readFileSafe } = await import('./storage.service.js');
    const content = await readFileSafe(filePath);
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}

export async function updateScanStatus(projectId: string, updates: Record<string, unknown>): Promise<void> {
  const status = await readScanFile<Record<string, unknown>>(getScanStatusPath(projectId));
  if (status) {
    await writeScanStatus(projectId, { ...status, ...updates });
  }
}
