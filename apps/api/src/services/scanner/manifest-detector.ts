import type { ManifestInfo } from './scan-types.js';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const MANIFEST_FORMATS: Record<string, string> = {
  'package.json': 'npm',
  'package-lock.json': 'npm',
  'pnpm-lock.yaml': 'pnpm',
  'yarn.lock': 'yarn',
  'bun.lock': 'bun',
  'pyproject.toml': 'pip',
  'requirements.txt': 'pip',
  'Pipfile': 'pip',
  'poetry.lock': 'poetry',
  'Cargo.toml': 'cargo',
  'Cargo.lock': 'cargo',
  'go.mod': 'go',
  'go.sum': 'go',
  'pom.xml': 'maven',
  'build.gradle': 'gradle',
  'build.gradle.kts': 'gradle',
  'composer.json': 'composer',
  'Gemfile': 'bundler',
  'Gemfile.lock': 'bundler',
  'CMakeLists.txt': 'cmake',
  'Makefile': 'make',
  'Dockerfile': 'docker',
  'docker-compose.yml': 'docker-compose',
  'compose.yaml': 'docker-compose',
};

export async function detectManifests(
  files: Array<{ relativePath: string }>,
  sourceDir: string,
): Promise<ManifestInfo[]> {
  const manifests: ManifestInfo[] = [];
  const manifestPaths = files
    .filter(f => {
      const basename = path.basename(f.relativePath);
      const parts = f.relativePath.split('/');
      return parts.length <= 3 && MANIFEST_FORMATS[basename] !== undefined;
    })
    .map(f => f.relativePath);

  for (const manifestPath of manifestPaths) {
    const basename = path.basename(manifestPath);
    const format = MANIFEST_FORMATS[basename];
    const dependencies = await parseDependencies(sourceDir, manifestPath, basename);
    manifests.push({
      relativePath: manifestPath,
      format,
      dependencies,
    });
  }

  return manifests;
}

async function parseDependencies(
  sourceDir: string,
  manifestPath: string,
  basename: string,
): Promise<string[]> {
  try {
    const fullPath = path.join(sourceDir, manifestPath);
    const content = await fs.readFile(fullPath, 'utf-8');

    switch (basename) {
      case 'package.json':
        return parsePackageJson(content);
      case 'pyproject.toml':
        return parsePyprojectToml(content);
      case 'requirements.txt':
        return parseRequirementsTxt(content);
      case 'Cargo.toml':
        return parseCargoToml(content);
      case 'go.mod':
        return parseGoMod(content);
      case 'pom.xml':
        return parsePomXml(content);
      default:
        return [];
    }
  } catch {
    return [];
  }
}

function parsePackageJson(content: string): string[] {
  try {
    const pkg = JSON.parse(content);
    const deps = Object.keys(pkg.dependencies ?? {});
    const devDeps = Object.keys(pkg.devDependencies ?? {});
    return [...new Set([...deps, ...devDeps])];
  } catch {
    return [];
  }
}

function parsePyprojectToml(content: string): string[] {
  const deps: string[] = [];
  const depSection = content.match(/\[project[\s\S]*?dependencies\s*=\s*\[([\s\S]*?)\]/);
  if (depSection) {
    const matches = depSection[1].matchAll(/["']([^"']+)["']/g);
    for (const match of matches) {
      deps.push(match[1].split(/[><=!~]/)[0].trim());
    }
  }
  return deps;
}

function parseRequirementsTxt(content: string): string[] {
  return content
    .split('\n')
    .filter(line => line.trim() && !line.trim().startsWith('#'))
    .map(line => line.split(/[><=!~;\s]/)[0].trim())
    .filter(Boolean);
}

function parseCargoToml(content: string): string[] {
  const deps: string[] = [];
  const depSection = content.match(/\[dependencies\]([\s\S]*?)(?:\n\[|$)/);
  if (depSection) {
    const matches = depSection[1].matchAll(/^([a-zA-Z0-9_-]+)\s*=/gm);
    for (const match of matches) {
      deps.push(match[1]);
    }
  }
  return deps;
}

function parseGoMod(content: string): string[] {
  const deps: string[] = [];
  const requireSection = content.match(/require\s*\(([\s\S]*?)\)/);
  if (requireSection) {
    const matches = requireSection[1].matchAll(/([a-zA-Z0-9._/-]+)\s+v[^\s]+/g);
    for (const match of matches) {
      deps.push(match[1]);
    }
  } else {
    const singleRequire = content.match(/require\s+([a-zA-Z0-9._/-]+)\s+v[^\s]+/);
    if (singleRequire) {
      deps.push(singleRequire[1]);
    }
  }
  return deps;
}

function parsePomXml(content: string): string[] {
  const deps: string[] = [];
  const matches = content.matchAll(/<artifactId>([^<]+)<\/artifactId>/g);
  for (const match of matches) {
    if (!match[1].startsWith('maven-') && !match[1].startsWith('spring-boot-')) {
      deps.push(match[1]);
    }
  }
  return deps;
}
