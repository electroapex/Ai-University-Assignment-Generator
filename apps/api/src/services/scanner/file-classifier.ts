import path from 'node:path';
import type { FileCategory } from './scan-types.js';

const EXTENSION_MAP: Record<string, { category: FileCategory; language: string }> = {
  '.c': { category: 'source', language: 'C' },
  '.h': { category: 'header', language: 'C' },
  '.cc': { category: 'source', language: 'C++' },
  '.cpp': { category: 'source', language: 'C++' },
  '.cxx': { category: 'source', language: 'C++' },
  '.hpp': { category: 'header', language: 'C++' },
  '.hh': { category: 'header', language: 'C++' },
  '.hxx': { category: 'header', language: 'C++' },
  '.js': { category: 'source', language: 'JavaScript' },
  '.jsx': { category: 'source', language: 'JavaScript' },
  '.mjs': { category: 'source', language: 'JavaScript' },
  '.cjs': { category: 'source', language: 'JavaScript' },
  '.ts': { category: 'source', language: 'TypeScript' },
  '.tsx': { category: 'source', language: 'TypeScript' },
  '.mts': { category: 'source', language: 'TypeScript' },
  '.cts': { category: 'source', language: 'TypeScript' },
  '.py': { category: 'source', language: 'Python' },
  '.pyi': { category: 'source', language: 'Python' },
  '.java': { category: 'source', language: 'Java' },
  '.cs': { category: 'source', language: 'C#' },
  '.go': { category: 'source', language: 'Go' },
  '.rs': { category: 'source', language: 'Rust' },
  '.php': { category: 'source', language: 'PHP' },
  '.rb': { category: 'source', language: 'Ruby' },
  '.kt': { category: 'source', language: 'Kotlin' },
  '.kts': { category: 'source', language: 'Kotlin' },
  '.swift': { category: 'source', language: 'Swift' },
  '.dart': { category: 'source', language: 'Dart' },
  '.scala': { category: 'source', language: 'Scala' },
  '.lua': { category: 'source', language: 'Lua' },
  '.r': { category: 'source', language: 'R' },
  '.jl': { category: 'source', language: 'Julia' },
  '.ex': { category: 'source', language: 'Elixir' },
  '.exs': { category: 'source', language: 'Elixir' },
  '.erl': { category: 'source', language: 'Erlang' },
  '.hs': { category: 'source', language: 'Haskell' },
  '.clj': { category: 'source', language: 'Clojure' },
  '.fs': { category: 'source', language: 'F#' },
  '.vb': { category: 'source', language: 'Visual Basic' },
  '.groovy': { category: 'source', language: 'Groovy' },
  '.pl': { category: 'source', language: 'Perl' },
  '.sh': { category: 'source', language: 'Shell' },
  '.bash': { category: 'source', language: 'Shell' },
  '.zsh': { category: 'source', language: 'Shell' },
  '.fish': { category: 'source', language: 'Shell' },
  '.ps1': { category: 'source', language: 'PowerShell' },
  '.sql': { category: 'source', language: 'SQL' },
  '.html': { category: 'source', language: 'HTML' },
  '.css': { category: 'source', language: 'CSS' },
  '.scss': { category: 'source', language: 'SCSS' },
  '.sass': { category: 'source', language: 'Sass' },
  '.less': { category: 'source', language: 'Less' },
  '.vue': { category: 'source', language: 'Vue' },
  '.svelte': { category: 'source', language: 'Svelte' },
};

const FILENAME_MAP: Record<string, { category: FileCategory; language: string }> = {
  'Dockerfile': { category: 'config', language: 'Dockerfile' },
  'Makefile': { category: 'config', language: 'Makefile' },
  'CMakeLists.txt': { category: 'config', language: 'CMake' },
  'Jenkinsfile': { category: 'config', language: 'Jenkinsfile' },
  'Gemfile': { category: 'manifest', language: 'Ruby' },
  'Rakefile': { category: 'config', language: 'Ruby' },
  'Procfile': { category: 'config', language: 'Procfile' },
  'Vagrantfile': { category: 'config', language: 'Ruby' },
};

const TEST_PATTERNS = [
  /\.test\.[^.]+$/,
  /\.spec\.[^.]+$/,
  /\.tests\.[^.]+$/,
  /\.specs\.[^.]+$/,
  /_test\.[^.]+$/,
  /_spec\.[^.]+$/,
  /Test\.[^.]+$/,
  /Spec\.[^.]+$/,
  /tests?\//,
  /specs?\//,
  /__tests__\//,
  /__spec__\//,
];

const GENERATED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  'vendor',
  'target',
  '__pycache__',
  '.next',
  '.nuxt',
  '.turbo',
  '.parcel-cache',
  '.cache',
  '.pytest_cache',
  '.mypy_cache',
  '.tox',
  '.venv',
  'venv',
  '.idea',
  '.vscode',
  '.vs',
  'tmp',
  'temp',
]);

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.ico', '.icns', '.webp',
  '.svg', '.eot', '.ttf', '.woff', '.woff2', '.otf',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.zip', '.tar', '.gz', '.bz2', '.xz', '.7z', '.rar',
  '.exe', '.dll', '.so', '.dylib', '.a', '.lib', '.o', '.obj',
  '.class', '.jar', '.war', '.ear',
  '.db', '.sqlite', '.sqlite3',
  '.mp3', '.mp4', '.avi', '.mov', '.wmv', '.flv', '.wav',
  '.wasm', '.pyc', '.pyo',
]);

const ENV_FILES = new Set([
  '.env',
  '.env.local',
  '.env.development',
  '.env.production',
  '.env.test',
  '.env.staging',
]);

const LOCKFILE_PATTERNS = [
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lock',
  'Cargo.lock',
  'go.sum',
  'composer.lock',
  'Gemfile.lock',
  'poetry.lock',
  'Pipfile.lock',
  'yarn.lock',
];

const MANIFEST_FILES = new Set([
  'package.json',
  'pyproject.toml',
  'requirements.txt',
  'Pipfile',
  'Cargo.toml',
  'go.mod',
  'pom.xml',
  'build.gradle',
  'build.gradle.kts',
  'composer.json',
  'Gemfile',
  'CMakeLists.txt',
  'Makefile',
  'Dockerfile',
  'docker-compose.yml',
  'compose.yaml',
]);

const DOC_EXTENSIONS = new Set([
  '.md', '.markdown', '.rst', '.txt', '.adoc', '.org',
]);

const ASSET_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.ico', '.webp', '.svg',
  '.css', '.scss', '.sass', '.less',
  '.mp3', '.mp4', '.avi', '.mov', '.wav',
]);

export function classifyFile(relativePath: string): { category: FileCategory; language: string | null } {
  const basename = path.basename(relativePath);
  const ext = path.extname(basename).toLowerCase();

  if (ENV_FILES.has(basename) || ENV_FILES.has(ext)) {
    return { category: 'environment', language: null };
  }

  if (LOCKFILE_PATTERNS.includes(basename)) {
    return { category: 'lockfile', language: null };
  }

  if (MANIFEST_FILES.has(basename)) {
    return { category: 'manifest', language: null };
  }

  const dirParts = relativePath.split('/');
  const dirSegments = dirParts.slice(0, -1);

  if (dirSegments.some(segment => GENERATED_DIRS.has(segment))) {
    const extInfo = EXTENSION_MAP[ext];
    if (extInfo) {
      return { category: 'generated', language: extInfo.language };
    }
    return { category: 'generated', language: null };
  }

  for (const pattern of TEST_PATTERNS) {
    if (pattern.test(relativePath)) {
      const extInfo = EXTENSION_MAP[ext];
      if (extInfo) {
        return { category: 'test', language: extInfo.language };
      }
    }
  }

  const filenameInfo = FILENAME_MAP[basename];
  if (filenameInfo) {
    return filenameInfo;
  }

  if (DOC_EXTENSIONS.has(ext)) {
    return { category: 'documentation', language: null };
  }

  if (ASSET_EXTENSIONS.has(ext)) {
    return { category: 'asset', language: null };
  }

  if (BINARY_EXTENSIONS.has(ext)) {
    return { category: 'asset', language: null };
  }

  const extInfo = EXTENSION_MAP[ext];
  if (extInfo) {
    return extInfo;
  }

  if (ext) {
    return { category: 'unknown', language: null };
  }

  return { category: 'unknown', language: null };
}

export function isBinaryExtension(extension: string): boolean {
  return BINARY_EXTENSIONS.has(extension.toLowerCase());
}

export function isGeneratedDir(dirName: string): boolean {
  return GENERATED_DIRS.has(dirName);
}

export function isGeneratedPath(relativePath: string): boolean {
  return relativePath
    .split('/')
    .slice(0, -1)
    .some(segment => GENERATED_DIRS.has(segment));
}
