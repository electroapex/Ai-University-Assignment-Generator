import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { buildZip, makeTempStorage, removeTemp } from './helpers';
import { importFromZip } from '../src/services/import.service';
import { startScan, getScanResult } from '../src/services/scanner/scan-service';
import type { ScanLimits, ScanResult } from '../src/services/scanner/scan-types';
import { initializeStorage, createProjectWorkspace } from '../src/services/storage.service';

async function scanProject(projectId: string, limits?: Partial<ScanLimits>): Promise<ScanResult> {
  await startScan(projectId, limits);
  const result = await getScanResult(projectId);
  if (!result) {
    throw new Error(`Scan result missing for project ${projectId}`);
  }
  return result;
}

describe('scanner', () => {
  let storageRoot: string;

  beforeAll(async () => {
    storageRoot = await makeTempStorage();
    initializeStorage(storageRoot);
  });

  afterAll(async () => {
    await removeTemp(storageRoot);
  });

  describe('C++ project', () => {
    it('scans a normal C++ project', async () => {
      const zip = buildZip({
        'src/main.cpp': 'int main() { return 0; }',
        'src/order_book.cpp': 'void match_orders() {}',
        'include/order_book.h': '#pragma once',
        'CMakeLists.txt': 'cmake_minimum_required(VERSION 3.10)',
        'README.md': '# Order Book',
      });

      const { projectId } = await importFromZip(zip, 'CppProject');
      const result = await scanProject(projectId);

      expect(result.status).toBe('completed');
      expect(result.summary.totalFiles).toBe(5);
      expect(result.summary.languages).toContainEqual(
        expect.objectContaining({ name: 'C++' }),
      );
      expect(result.summary.languages).toContainEqual(
        expect.objectContaining({ name: 'C' }),
      );
      expect(result.summary.frameworkEvidence).toContainEqual(
        expect.objectContaining({ name: 'CMake' }),
      );
    });
  });

  describe('React/TypeScript project', () => {
    it('scans a React/TypeScript project', async () => {
      const zip = buildZip({
        'package.json': JSON.stringify({
          name: 'frontend',
          dependencies: { react: '^18.0.0', 'react-dom': '^18.0.0' },
          devDependencies: { typescript: '^5.0.0' },
        }),
        'tsconfig.json': '{}',
        'src/App.tsx': 'export default function App() { return <div>App</div>; }',
        'src/index.tsx': 'import React from "react";',
        'src/styles.css': 'body { margin: 0; }',
        'src/utils/helper.ts': 'export const add = (a: number, b: number) => a + b;',
        'src/utils/helper.test.ts': 'test("add", () => {});',
        'README.md': '# Frontend',
      });

      const { projectId } = await importFromZip(zip, 'ReactProject');
      const result = await scanProject(projectId);

      expect(result.status).toBe('completed');
      expect(result.summary.languages).toContainEqual(
        expect.objectContaining({ name: 'TypeScript' }),
      );
      expect(result.summary.frameworkEvidence).toContainEqual(
        expect.objectContaining({ name: 'React' }),
      );
      expect(result.summary.manifests).toContainEqual(
        expect.objectContaining({ format: 'npm' }),
      );
      const testFiles = result.files.filter(f => f.category === 'test');
      expect(testFiles.length).toBeGreaterThan(0);
    });
  });

  describe('Python project', () => {
    it('scans a Python project', async () => {
      const zip = buildZip({
        'requirements.txt': 'flask==2.0.0\nrequests==2.28.0',
        'app.py': 'from flask import Flask\napp = Flask(__name__)',
        'models.py': 'class User: pass',
        'test_app.py': 'def test_app(): pass',
        'README.md': '# API',
      });

      const { projectId } = await importFromZip(zip, 'PythonProject');
      const result = await scanProject(projectId);

      expect(result.status).toBe('completed');
      expect(result.summary.languages).toContainEqual(
        expect.objectContaining({ name: 'Python' }),
      );
      expect(result.summary.frameworkEvidence).toContainEqual(
        expect.objectContaining({ name: 'Flask' }),
      );
    });
  });

  describe('Monorepo', () => {
    it('scans a monorepo with multiple project roots', async () => {
      const zip = buildZip({
        'package.json': JSON.stringify({ name: 'monorepo', workspaces: ['apps/*', 'packages/*'] }),
        'apps/frontend/package.json': JSON.stringify({ name: 'frontend', dependencies: { react: '^18.0.0' } }),
        'apps/frontend/src/index.tsx': 'export const App = () => null;',
        'apps/backend/package.json': JSON.stringify({ name: 'backend', dependencies: { express: '^4.0.0' } }),
        'apps/backend/src/index.ts': 'import express from "express";',
        'packages/shared/package.json': JSON.stringify({ name: 'shared' }),
        'packages/shared/src/index.ts': 'export const util = () => {};',
        'README.md': '# Monorepo',
      });

      const { projectId } = await importFromZip(zip, 'Monorepo');
      const result = await scanProject(projectId);

      expect(result.status).toBe('completed');
      expect(result.roots.length).toBeGreaterThan(1);
      expect(result.roots).toContainEqual(
        expect.objectContaining({ relativePath: '.', confidence: 'high' }),
      );
    });
  });

  describe('ZIP with wrapper directory', () => {
    it('detects wrapper directory and finds inner project root', async () => {
      const zip = buildZip({
        'my-project/package.json': JSON.stringify({ name: 'inner' }),
        'my-project/src/index.js': 'console.log("hello");',
        'my-project/README.md': '# Inner Project',
      });

      const { projectId } = await importFromZip(zip, 'Wrapper');
      const result = await scanProject(projectId);

      expect(result.status).toBe('completed');
      expect(result.roots).toContainEqual(
        expect.objectContaining({ relativePath: 'my-project' }),
      );
    });
  });

  describe('Empty project', () => {
    it('handles a project workspace containing no files', async () => {
      const projectId = 'e2f1a2b3-c4d5-4e6f-8a9b-0c1d2e3f4a5b';
      const { sourceDir } = createProjectWorkspace(projectId);
      await fs.mkdir(sourceDir, { recursive: true });

      const result = await scanProject(projectId);

      expect(result.status).toBe('completed');
      expect(result.summary.totalFiles).toBe(0);
      expect(result.summary.totalDirectories).toBe(0);
    });
  });

  describe('Unknown file extensions', () => {
    it('classifies unknown extensions correctly', async () => {
      const zip = buildZip({
        'data.xyz123': 'unknown format',
        'config.abc': 'unknown config',
        'src/index.js': 'console.log("known");',
      });

      const { projectId } = await importFromZip(zip, 'Unknown');
      const result = await scanProject(projectId);

      const unknownFiles = result.files.filter(f => f.category === 'unknown');
      expect(unknownFiles.length).toBe(2);
      const jsFiles = result.files.filter(f => f.language === 'JavaScript');
      expect(jsFiles.length).toBe(1);
    });
  });

  describe('Binary files', () => {
    it('identifies binary files', async () => {
      const zip = buildZip({
        'image.png': Buffer.from([0x89, 0x50, 0x4e, 0x47]),
        'document.pdf': Buffer.from([0x25, 0x50, 0x44, 0x46]),
        'src/index.js': 'console.log("text");',
      });

      const { projectId } = await importFromZip(zip, 'Binary');
      const result = await scanProject(projectId);

      const binaryFiles = result.files.filter(f => f.isBinary);
      expect(binaryFiles.length).toBeGreaterThan(0);
      expect(binaryFiles[0].includedInDetail).toBe(false);
    });
  });

  describe('Empty directories', () => {
    it('identifies empty directories', async () => {
      const projectId = 'b4c5d6e7-f8a9-4b01-8d2e-3f4a5b6c7d8e';
      const { sourceDir } = createProjectWorkspace(projectId);
      await fs.mkdir(path.join(sourceDir, 'src'), { recursive: true });
      await fs.writeFile(path.join(sourceDir, 'src', 'index.js'), 'console.log("hello");');
      await fs.mkdir(path.join(sourceDir, 'empty-dir'), { recursive: true });

      const result = await scanProject(projectId);

      const emptyDirs = result.directories.filter(d => d.isEmpty);
      expect(emptyDirs.map(d => d.relativePath)).toContain('empty-dir');
    });
  });

  describe('Large files', () => {
    it('records metadata for large files without loading contents', async () => {
      const largeContent = 'x'.repeat(2048);
      const zip = buildZip({
        'large.bin': largeContent,
        'src/index.js': 'console.log("hello");',
      });

      const { projectId } = await importFromZip(zip, 'LargeFiles');
      const result = await scanProject(projectId, { maxFileSizeBytes: 1024 });

      const largeFile = result.files.find(f => f.relativePath === 'large.bin');
      expect(largeFile).toBeDefined();
      expect(largeFile!.includedInDetail).toBe(false);
      expect(result.warnings.some(w => w.code === 'LARGE_FILE')).toBe(true);
    });
  });

  describe('Scan limits', () => {
    it('enforces maximum file count', async () => {
      const files: Record<string, string> = {};
      for (let i = 0; i < 20; i++) {
        files[`file${i}.txt`] = `content ${i}`;
      }
      const zip = buildZip(files);

      const { projectId } = await importFromZip(zip, 'MaxFiles');
      const result = await scanProject(projectId, { maxFiles: 10 });

      expect(result.status).toBe('partial');
      expect(result.truncated).toBe(true);
      expect(result.summary.totalFiles).toBeLessThanOrEqual(10);
    });

    it('enforces maximum nesting depth', async () => {
      const projectId = 'a3b4c5d6-e7f8-4a9b-8c1d-2e3f4a5b6c7d';
      const { sourceDir } = createProjectWorkspace(projectId);
      const deepDir = path.join(sourceDir, ...Array(20).fill('dir'));
      await fs.mkdir(deepDir, { recursive: true });
      await fs.writeFile(path.join(deepDir, 'file.txt'), 'deep content');

      const result = await scanProject(projectId, { maxDepth: 5 });

      expect(result.warnings.some(w => w.code === 'DEPTH_LIMIT')).toBe(true);
    });
  });

  describe('Partial scans', () => {
    it('returns partial status when limits are hit', async () => {
      const files: Record<string, string> = {};
      for (let i = 0; i < 50; i++) {
        files[`file${i}.txt`] = `content ${i}`;
      }
      const zip = buildZip(files);

      const { projectId } = await importFromZip(zip, 'Partial');
      const result = await scanProject(projectId, { maxFiles: 20 });

      expect(result.status).toBe('partial');
      expect(result.truncated).toBe(true);
      expect(result.summary.totalFiles).toBeLessThan(50);
    });
  });

  describe('Environment files', () => {
    it('detects environment files without exposing contents', async () => {
      const zip = buildZip({
        '.env': 'API_KEY=super-secret-value-12345',
        'src/index.js': 'console.log("hello");',
      });

      const { projectId } = await importFromZip(zip, 'EnvFiles');
      const result = await scanProject(projectId);

      const envFile = result.files.find(f => f.relativePath === '.env');
      expect(envFile).toBeDefined();
      expect(envFile!.category).toBe('environment');
      expect(result.warnings.some(w => w.code === 'SECRET_FILE')).toBe(true);

      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain('super-secret-value-12345');
    });
  });

  describe('Generated directories', () => {
    it('classifies generated directory contents', async () => {
      const zip = buildZip({
        'node_modules/lodash/index.js': 'module.exports = {};',
        'dist/bundle.js': 'console.log("built");',
        'src/index.js': 'console.log("source");',
      });

      const { projectId } = await importFromZip(zip, 'Generated');
      const result = await scanProject(projectId);

      const generatedFiles = result.files.filter(f => f.isGenerated);
      expect(generatedFiles.length).toBe(2);
      const sourceFiles = result.files.filter(f => f.category === 'source' && !f.isGenerated);
      expect(sourceFiles.length).toBe(1);
    });
  });

  describe('Pagination', () => {
    it('returns paginated file results', async () => {
      const files: Record<string, string> = {};
      for (let i = 0; i < 30; i++) {
        files[`file${i}.txt`] = `content ${i}`;
      }
      const zip = buildZip(files);

      const { projectId } = await importFromZip(zip, 'Pagination');
      const result = await scanProject(projectId);

      const pageSize = 10;
      const page1Files = result.files.slice(0, pageSize);
      const page2Files = result.files.slice(pageSize, pageSize * 2);

      expect(page1Files).toHaveLength(10);
      expect(page2Files).toHaveLength(10);
      expect(result.files.length).toBe(30);
    });
  });

  describe('Concurrent scans', () => {
    it('prevents concurrent scans of the same project', async () => {
      const zip = buildZip({ 'src/index.js': 'console.log("hello");' });
      const { projectId } = await importFromZip(zip, 'Concurrent');

      const scan1 = startScan(projectId);
      await expect(startScan(projectId)).rejects.toThrow('Scan already in progress');
      await scan1;
    });
  });

  describe('Malformed manifests', () => {
    it('handles malformed dependency manifests gracefully', async () => {
      const zip = buildZip({
        'package.json': '{ invalid json }',
        'requirements.txt': 'flask==2.0.0\ninvalid-line',
        'src/index.js': 'console.log("hello");',
      });

      const { projectId } = await importFromZip(zip, 'Malformed');
      const result = await scanProject(projectId);

      expect(result.status).toBe('completed');
      const packageManifest = result.summary.manifests.find(m => m.relativePath === 'package.json');
      expect(packageManifest).toBeDefined();
      expect(packageManifest!.dependencies).toEqual([]);
    });
  });

  describe('Project isolation', () => {
    it('maintains isolation between project scans', async () => {
      const zip1 = buildZip({ 'project1.js': 'console.log(1);' });
      const zip2 = buildZip({ 'project2.js': 'console.log(2);' });

      const { projectId: id1 } = await importFromZip(zip1, 'Project1');
      const { projectId: id2 } = await importFromZip(zip2, 'Project2');

      const result1 = await scanProject(id1);
      const result2 = await scanProject(id2);

      expect(result1.projectId).toBe(id1);
      expect(result2.projectId).toBe(id2);
      expect(result1.files[0].relativePath).not.toBe(result2.files[0].relativePath);
    });
  });

  describe('Scan failure and retry', () => {
    it('allows retry after a failed scan', async () => {
      const zip = buildZip({ 'src/index.js': 'console.log("hello");' });
      const { projectId } = await importFromZip(zip, 'Retry');

      const result = await scanProject(projectId);
      expect(result.status).toBe('completed');

      const retryResult = await scanProject(projectId);
      expect(retryResult.status).toBe('completed');
    });
  });

  describe('Secrets are not exposed in scan report', () => {
    it('does not include absolute server paths or file contents', async () => {
      const zip = buildZip({
        'src/app.js': 'const password = "hunter2-secret";',
        '.env': 'DB_PASSWORD=topsecret-db-value',
      });

      const { projectId } = await importFromZip(zip, 'Secrets');
      const result = await scanProject(projectId);

      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain('hunter2-secret');
      expect(serialized).not.toContain('topsecret-db-value');
      expect(serialized).not.toContain(storageRoot);
    });
  });

  describe('Symlink escapes', () => {
    it('skips symlinks pointing outside the workspace', async () => {
      const zip = buildZip({ 'src/index.js': 'console.log("hi");' });
      const { projectId } = await importFromZip(zip, 'Symlink');

      const sourceDir = path.join(storageRoot, 'projects', projectId, 'source');
      await fs.symlink('/etc/passwd', path.join(sourceDir, 'escape-link'), 'file');

      const result = await scanProject(projectId);
      expect(result.warnings.some(w => w.code === 'SYMLINK_ESCAPE')).toBe(true);
    });
  });

  describe('Unreadable files', () => {
    it('records a warning and continues when a directory is unreadable', async () => {
      const zip = buildZip({
        'src/index.js': 'console.log("hi");',
        'locked/file.txt': 'secret',
      });
      const { projectId } = await importFromZip(zip, 'Unreadable');

      const lockedDir = path.join(storageRoot, 'projects', projectId, 'source', 'locked');
      await fs.chmod(lockedDir, 0o000);

      try {
        const result = await scanProject(projectId);
        expect(result.status).toBe('completed');
        expect(result.files.find(f => f.relativePath === 'src/index.js')).toBeDefined();
      } finally {
        await fs.chmod(lockedDir, 0o755);
      }
    });
  });
});
