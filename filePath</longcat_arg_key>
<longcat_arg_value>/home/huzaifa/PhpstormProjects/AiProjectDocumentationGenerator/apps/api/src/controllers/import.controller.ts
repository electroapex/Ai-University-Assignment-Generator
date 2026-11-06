import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { importFromZip, importFromGitHub, getImportManifest, deleteImportedProject, ImportError } from '../services/import.service';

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

    const displayName = req.body.displayName as string | undefined;
    const result = await importFromZip(req.file.buffer, displayName);

    res.status(201).json({
      projectId: result.projectId,
      manifest: result.manifest,
    });
  } catch (err) {
    if (err instanceof ImportError) {
      res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
      return;
    }
    next(err);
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

    res.status(201).json({
      projectId: result.projectId,
      manifest: result.manifest,
    });
  } catch (err) {
    if (err instanceof ImportError) {
      res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
      return;
    }
    if (err instanceof Error && err.name === 'GitHubError') {
      const githubErr = err as unknown as { code: string; statusCode?: number };
      res.status(githubErr.statusCode || 400).json({ error: { code: githubErr.code, message: err.message } });
      return;
    }
    next(err);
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
    next(err);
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

    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export const zipUploadMiddleware = upload.single('projectZip');
