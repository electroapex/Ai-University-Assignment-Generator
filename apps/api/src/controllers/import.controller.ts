import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { importFromZip, importFromGitHub, getImportManifest, deleteImportedProject, ImportError } from '../services/import.service.js';
import { GitHubError } from '../services/github.service.js';
import { StorageError } from '../services/storage.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 200 * 1024 * 1024,
  },
});

export async function uploadZip(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.file) {
      res.status(400).json({ error: { code: 'MISSING_UPLOAD', message: 'No ZIP file provided' } });
      return;
    }

    const displayName = typeof req.body.displayName === 'string' ? req.body.displayName : undefined;
    const result = await importFromZip(req.file.buffer, displayName);

    res.status(201).json({ projectId: result.projectId, manifest: result.manifest });
  } catch (err) {
    if (err instanceof ImportError) {
      res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
      return;
    }
    if (err instanceof StorageError) {
      res.status(500).json({ error: { code: 'STORAGE_ERROR', message: 'Failed to store project files' } });
      return;
    }
    next(err as Error);
  }
}

export async function importGitHub(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { url } = req.body;

    if (!url || typeof url !== 'string') {
      res.status(400).json({ error: { code: 'MISSING_URL', message: 'GitHub URL is required' } });
      return;
    }

    const result = await importFromGitHub(url);

    res.status(201).json({ projectId: result.projectId, manifest: result.manifest });
  } catch (err) {
    if (err instanceof GitHubError) {
      res.status(err.statusCode || 400).json({ error: { code: err.code, message: err.message } });
      return;
    }
    if (err instanceof ImportError) {
      res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
      return;
    }
    if (err instanceof StorageError) {
      res.status(500).json({ error: { code: 'STORAGE_ERROR', message: 'Failed to store project files' } });
      return;
    }
    next(err as Error);
  }
}

export async function getManifest(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { projectId } = req.params;

    if (!projectId) {
      res.status(400).json({ error: { code: 'MISSING_PROJECT_ID', message: 'Project ID is required' } });
      return;
    }

    const manifest = await getImportManifest(projectId);

    if (!manifest) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Project not found' } });
      return;
    }

    res.json(manifest);
  } catch (err) {
    next(err as Error);
  }
}

export async function deleteProject(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { projectId } = req.params;

    if (!projectId) {
      res.status(400).json({ error: { code: 'MISSING_PROJECT_ID', message: 'Project ID is required' } });
      return;
    }

    await deleteImportedProject(projectId);

    res.status(0).send();
  } catch (err) {
    next(err);
  }
}

export const zipUploadMiddleware = upload.single('projectZip');
