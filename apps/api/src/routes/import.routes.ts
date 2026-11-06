import { Router } from 'express';
import {
  uploadZip,
  importGitHub,
  getManifest,
  deleteProject,
  zipUploadMiddleware,
} from '../controllers/import.controller.js';

export function createImportRouter(): Router {
  const router = Router();

  router.post('/import/zip', zipUploadMiddleware, uploadZip);
  router.post('/import/github', importGitHub);
  router.get('/projects/:projectId/manifest', getManifest);
  router.delete('/projects/:projectId', deleteProject);

  return router;
}
