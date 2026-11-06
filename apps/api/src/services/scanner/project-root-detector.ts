import path from 'node:path';
import type { ProjectRootCandidate } from './scan-types.js';

const STRONG_ROOT_MARKERS = [
  'package.json',
  'pyproject.toml',
  'requirements.txt',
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
  '.git',
];

const WEAK_ROOT_MARKERS = [
  'README.md',
  'README.rst',
  'README.txt',
];

const MONOREPO_PARENT_DIRS = [
  'apps',
  'packages',
];

function classifyEvidence(
  evidenceFiles: string[],
): ProjectRootCandidate | null {
  if (evidenceFiles.length === 0) return null;

  const hasStrong = evidenceFiles.some(f => STRONG_ROOT_MARKERS.includes(f));
  const confidence = hasStrong ? 'high' : 'medium';

  return {
    relativePath: '.',
    confidence,
    evidence: evidenceFiles.map(f => `Found ${f}`),
  };
}

function evaluateDir(
  relativeDir: string,
  files: Array<{ relativePath: string }>,
): ProjectRootCandidate | null {
  const dirFiles = files.filter(f => f.relativePath.startsWith(relativeDir + '/'));
  const fileNames = new Set(dirFiles.map(f => path.basename(f.relativePath)));

  const allMarkers = [...STRONG_ROOT_MARKERS, ...WEAK_ROOT_MARKERS];
  const found = allMarkers.filter(marker => fileNames.has(marker));

  if (found.length === 0) return null;

  const hasStrong = found.some(marker => STRONG_ROOT_MARKERS.includes(marker));

  return {
    relativePath: relativeDir,
    confidence: hasStrong ? 'high' : 'low',
    evidence: found.map(marker => `Found ${marker}`),
  };
}

export function detectProjectRoots(
  files: Array<{ relativePath: string }>,
  directories: string[],
): ProjectRootCandidate[] {
  const candidates: ProjectRootCandidate[] = [];

  const fileSet = new Set(files.map(f => f.relativePath));
  const rootEvidence = [...STRONG_ROOT_MARKERS, ...WEAK_ROOT_MARKERS].filter(
    marker => fileSet.has(marker),
  );

  const rootCandidate = classifyEvidence(rootEvidence);
  if (rootCandidate) {
    candidates.push(rootCandidate);
  }

  for (const dir of directories) {
    if (dir === '.') continue;
    if (dir.split('/').length > 3) continue;

    const candidate = evaluateDir(dir, files);
    if (candidate) {
      candidates.push(candidate);
    }
  }

  for (const parentDir of MONOREPO_PARENT_DIRS) {
    if (!directories.includes(parentDir)) continue;

    const workspaceDirs = directories.filter(
      d => d.startsWith(parentDir + '/') && d.split('/').length === 2,
    );

    for (const workspaceDir of workspaceDirs) {
      const candidate = evaluateDir(workspaceDir, files);
      if (candidate) {
        candidates.push(candidate);
      }
    }
  }

  candidates.sort((a, b) => {
    if (a.confidence !== b.confidence) {
      const order = { high: 0, medium: 1, low: 2 };
      return order[a.confidence] - order[b.confidence];
    }
    return a.relativePath.localeCompare(b.relativePath);
  });

  return candidates;
}
