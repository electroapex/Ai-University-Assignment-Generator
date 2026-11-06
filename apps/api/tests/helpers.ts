import AdmZip from 'adm-zip';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function buildZip(files: Record<string, string | Buffer>): Buffer {
  const zip = new AdmZip();
  for (const [name, content] of Object.entries(files)) {
    zip.addFile(name, Buffer.isBuffer(content) ? content : Buffer.from(content));
  }
  return zip.toBuffer();
}

export function buildEmptyZip(): Buffer {
  return new AdmZip().toBuffer();
}

export async function makeTempStorage(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), 'docgen-test-'));
}

export async function listSubdirs(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries.filter(e => e.isDirectory()).map(e => e.name);
  } catch {
    return [];
  }
}

export async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

export async function removeTemp(dir: string): Promise<void> {
  await fs.rm(dir, { recursive: true, force: true });
}
