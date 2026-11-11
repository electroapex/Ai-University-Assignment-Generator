import yauzl from 'yauzl';
import path from 'node:path';
import type { ProjectStats } from '../../shared/types.js';

export interface ScannedFile {
  path: string;
  size: number;
  ext: string;
  lines: number;
  /** truncated content, only kept for files worth showing to the AI */
  content?: string;
  score: number;
}

export interface ScanResult {
  files: ScannedFile[];
  allPaths: string[];
  ignoredDirs: Record<string, number>;
  stats: ProjectStats;
  rootName: string;
}

const IGNORE_DIRS = new Set([
  'node_modules', '.git', '.svn', '.hg', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', 'target',
  'venv', '.venv', 'env', '__pycache__', '.pytest_cache', '.mypy_cache', 'vendor', '.idea', '.vscode',
  'coverage', 'bin', 'obj', '.gradle', 'Pods', '.dart_tool', '.cache', '.parcel-cache', '.turbo', 'bower_components',
  '__MACOSX', '.terraform', 'storage', 'uploads', '.DS_Store',
]);
// `bin`/`obj`/`storage`/`uploads` are only ignored when they look generated; handled in shouldIgnoreDir.

const TEXT_EXT: Record<string, string> = {
  '.ts': 'TypeScript', '.tsx': 'TypeScript', '.js': 'JavaScript', '.jsx': 'JavaScript', '.mjs': 'JavaScript', '.cjs': 'JavaScript',
  '.py': 'Python', '.java': 'Java', '.kt': 'Kotlin', '.kts': 'Kotlin', '.swift': 'Swift', '.go': 'Go', '.rs': 'Rust',
  '.c': 'C', '.h': 'C', '.cpp': 'C++', '.cc': 'C++', '.cxx': 'C++', '.hpp': 'C++', '.cs': 'C#', '.php': 'PHP', '.rb': 'Ruby',
  '.dart': 'Dart', '.scala': 'Scala', '.lua': 'Lua', '.r': 'R', '.m': 'Objective-C', '.sql': 'SQL', '.sh': 'Shell', '.bat': 'Batch',
  '.ps1': 'PowerShell', '.vue': 'Vue', '.svelte': 'Svelte', '.html': 'HTML', '.htm': 'HTML', '.css': 'CSS', '.scss': 'SCSS',
  '.sass': 'SCSS', '.less': 'CSS', '.ejs': 'HTML', '.hbs': 'HTML', '.pug': 'HTML', '.blade.php': 'PHP',
  '.json': 'JSON', '.yml': 'YAML', '.yaml': 'YAML', '.toml': 'TOML', '.xml': 'XML', '.gradle': 'Gradle', '.ini': 'Config',
  '.md': 'Markdown', '.txt': 'Text', '.env': 'Config', '.prisma': 'Prisma', '.graphql': 'GraphQL', '.gql': 'GraphQL',
  '.proto': 'Protobuf', '.ipynb': 'Jupyter', '.dockerfile': 'Docker', '.cfg': 'Config', '.properties': 'Config',
};
// languages that count as "source code" in stats
const CODE_LANGS = new Set([
  'TypeScript', 'JavaScript', 'Python', 'Java', 'Kotlin', 'Swift', 'Go', 'Rust', 'C', 'C++', 'C#', 'PHP', 'Ruby', 'Dart',
  'Scala', 'Lua', 'R', 'Objective-C', 'SQL', 'Shell', 'Vue', 'Svelte', 'HTML', 'CSS', 'SCSS', 'GraphQL', 'Prisma',
]);
const SKIP_FILES = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|composer\.lock|poetry\.lock|Pipfile\.lock|Gemfile\.lock|Cargo\.lock|go\.sum|\.DS_Store)$|\.min\.(js|css)$|\.map$|\.lock$/i;
const PER_FILE_READ = 400 * 1024; // never read more than this per file
const KEEP_CHARS = 24000; // chars kept per file
const TOTAL_KEEP_CHARS = 120 * 1024 * 1024;

export function extOf(p: string): string {
  const base = path.posix.basename(p).toLowerCase();
  if (base === 'dockerfile') return '.dockerfile';
  if (base.endsWith('.blade.php')) return '.blade.php';
  if (base.startsWith('.env')) return '.env';
  return path.posix.extname(base);
}
export function languageOf(p: string): string | undefined {
  return TEXT_EXT[extOf(p)];
}

function shouldIgnoreDir(seg: string): boolean {
  return IGNORE_DIRS.has(seg);
}

/** Cheap path-only importance score, used both to decide what to keep and later to pick digest files. */
export function pathScore(p: string): number {
  const lower = p.toLowerCase();
  const base = path.posix.basename(lower);
  let s = 0;
  if (/^readme/.test(base)) s += 60;
  if (/^(package\.json|requirements\.txt|pyproject\.toml|pom\.xml|build\.gradle(\.kts)?|composer\.json|go\.mod|cargo\.toml|pubspec\.yaml|gemfile|.*\.csproj)$/.test(base)) s += 50;
  if (/^(main|index|app|server|program|application|startup|manage|wsgi|asgi)\.[a-z]+$/.test(base)) s += 35;
  if (/(^|\/)(routes?|controllers?|api|endpoints?|handlers?|views?)(\/|\.)/.test(lower)) s += 25;
  if (/(^|\/)(models?|schemas?|entities|entity|migrations?|db|database|repositor(y|ies))(\/|\.)/.test(lower)) s += 25;
  if (/(^|\/)(services?|core|engine|domain|logic|lib|utils?|helpers?|algorithms?|structures?|data[-_]?structures?)(\/|\.)/.test(lower)) s += 22;
  if (/(^|\/)(components?|pages?|screens?|hooks?|store|context|features?|layouts?)(\/|\.)/.test(lower)) s += 14;
  if (/(^|\/)(auth|middleware|security|config|settings)(\/|\.)/.test(lower)) s += 14;
  if (/\.env\.example$|^\.env\.sample$|docker-compose|^dockerfile$/.test(base)) s += 20;
  if (/(^|\/)(tests?|__tests__|spec|specs|e2e|cypress)(\/|$)|\.(test|spec)\.[a-z]+$/.test(lower)) s -= 15;
  if (/\.(css|scss|sass|less)$/.test(lower)) s -= 20;
  if (/\.(json|ya?ml|toml|xml|ini|cfg)$/.test(lower) && !/package\.json|pom\.xml|composer\.json/.test(base)) s -= 8;
  if (/\.(md|txt)$/.test(lower) && !/^readme/.test(base)) s -= 5;
  if (/(^|\/)(docs?|examples?|samples?|fixtures?|mocks?|__mocks__|assets|public|static)(\/|$)/.test(lower)) s -= 10;
  const depth = p.split('/').length - 1;
  s -= Math.min(depth, 6);
  return s;
}

function readEntry(zip: yauzl.ZipFile, entry: yauzl.Entry, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    zip.openReadStream(entry, (err, stream) => {
      if (err || !stream) return reject(err ?? new Error('no stream'));
      const chunks: Buffer[] = [];
      let got = 0;
      let done = false;
      stream.on('data', (c: Buffer) => {
        if (done) return;
        got += c.length;
        chunks.push(c);
        if (got >= maxBytes) {
          done = true;
          stream.destroy();
          resolve(Buffer.concat(chunks).subarray(0, maxBytes));
        }
      });
      stream.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks)); } });
      stream.on('close', () => { if (!done) { done = true; resolve(Buffer.concat(chunks)); } });
      stream.on('error', e => { if (!done) { done = true; reject(e); } });
    });
  });
}

function looksBinary(buf: Buffer): boolean {
  const n = Math.min(buf.length, 4000);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

export async function scanZip(
  zipPath: string,
  onProgress?: (msg: string) => void,
): Promise<ScanResult> {
  const zip: yauzl.ZipFile = await new Promise((resolve, reject) =>
    yauzl.open(zipPath, { lazyEntries: true, autoClose: false, decodeStrings: true, strictFileNames: false }, (e, z) =>
      e || !z ? reject(e ?? new Error('Cannot open zip - is it a valid .zip file?')) : resolve(z)),
  );

  // Pass 1 walks the central directory only (cheap even for GB-sized zips full of node_modules).
  const entries: yauzl.Entry[] = [];
  await new Promise<void>((resolve, reject) => {
    zip.on('entry', (e: yauzl.Entry) => { entries.push(e); zip.readEntry(); });
    zip.on('end', () => resolve());
    zip.on('error', reject);
    zip.readEntry();
  });
  const reader = zip;
  const byName = new Map<string, yauzl.Entry>(entries.map(e => [e.fileName, e]));

  const norm = (n: string) => n.replace(/\\/g, '/');
  const live = entries.filter(e => !e.fileName.endsWith('/'));
  // strip single common top-level folder
  const firstSegs = new Set(live.map(e => norm(e.fileName).split('/')[0]));
  const hasSingleRoot = firstSegs.size === 1 && live.every(e => norm(e.fileName).includes('/'));
  const rootName = hasSingleRoot ? [...firstSegs][0] : '';
  const rel = (n: string) => (hasSingleRoot ? norm(n).split('/').slice(1).join('/') : norm(n));

  const ignoredDirs: Record<string, number> = {};
  const files: ScannedFile[] = [];
  const allPaths: string[] = [];
  let keptChars = 0;
  let processed = 0;
  const langAgg = new Map<string, { files: number; lines: number }>();
  let totalFiles = 0;
  let sourceFiles = 0;
  let loc = 0;

  for (const e of live) {
    const p = rel(e.fileName);
    if (!p) continue;
    const segs = p.split('/');
    const bad = segs.slice(0, -1).find(shouldIgnoreDir);
    if (bad) { ignoredDirs[bad] = (ignoredDirs[bad] || 0) + 1; continue; }
    totalFiles++;
    allPaths.push(p);
    if (SKIP_FILES.test(p)) continue;
    const lang = languageOf(p);
    if (!lang) continue;

    processed++;
    if (processed % 200 === 0) onProgress?.(`Scanned ${processed} files...`);

    const size = e.uncompressedSize;
    let buf: Buffer;
    try {
      buf = await readEntry(reader, byName.get(e.fileName) ?? e, Math.min(size || PER_FILE_READ, PER_FILE_READ));
    } catch { continue; }
    if (looksBinary(buf)) continue;
    const text = buf.toString('utf8');
    const lines = text ? text.split('\n').length : 0;
    const score = pathScore(p);
    const f: ScannedFile = { path: p, size, ext: extOf(p), lines, score };
    if (CODE_LANGS.has(lang)) {
      sourceFiles++;
      loc += lines;
      const a = langAgg.get(lang) ?? { files: 0, lines: 0 };
      a.files++; a.lines += lines; langAgg.set(lang, a);
    }
    if (score > -12 && keptChars < TOTAL_KEEP_CHARS) {
      f.content = text.slice(0, KEEP_CHARS);
      keptChars += f.content.length;
    }
    files.push(f);
  }
  reader.close();

  const languages = [...langAgg.entries()]
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.lines - a.lines)
    .slice(0, 8);

  onProgress?.(`Scan finished: ${totalFiles} files, ${sourceFiles} source files, ${loc} lines`);
  return {
    files,
    allPaths,
    ignoredDirs,
    rootName,
    stats: { totalFiles, sourceFiles, linesOfCode: loc, languages, zipSizeBytes: 0 },
  };
}
