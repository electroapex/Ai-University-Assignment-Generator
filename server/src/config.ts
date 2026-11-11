import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..', '..');

// Tiny .env loader (works on any Node version, no flags needed). Real environment variables win.
try {
  const raw = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    const v = m[2].replace(/^(['"])(.*)\1$/, '$2');
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
} catch { /* no .env file - rely on real environment */ }

function num(v: string | undefined, d: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
}

const provider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();

export const config = {
  port: num(process.env.PORT, 3002),
  storage: path.resolve(ROOT, process.env.STORAGE_PATH || './storage'),
  clientDist: path.resolve(ROOT, 'client', 'dist'),
  keepUploads: process.env.KEEP_UPLOADS === 'true',
  ai: {
    provider,
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || 'gemini-3-flash-preview',
    fallbackModels: (process.env.AI_FALLBACK_MODELS ?? 'gemini-3.5-flash-lite')
      .split(',').map(s => s.trim()).filter(Boolean),
    maxRetries: num(process.env.AI_MAX_RETRIES, 5),
    // one section can take a while on a free-tier key, so be generous
    timeoutMs: Math.max(num(process.env.AI_TIMEOUT, 180000), 120000),
    minIntervalMs: num(process.env.AI_MIN_INTERVAL_MS, 1200),
    maxInputChars: num(process.env.AI_MAX_INPUT_CHARS, 90000),
  },
};
