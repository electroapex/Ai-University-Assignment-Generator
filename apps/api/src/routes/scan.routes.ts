import { Router } from 'express';
import {
  startScan,
  getScanStatus,
  getScanSummary,
  getPaginatedFiles,
  getDirectoryTree,
  getScanWarnings,
  getScanErrors,
} from '../services/scanner/scan-service.js';
import { ScanError } from '../services/scanner/scan-service.js';

export function createScanRouter(): Router {
  const router = Router();

  router.post('/projects/:projectId/scan', async (req, res) => {
    try {
      const { projectId } = req.params;
      const result = await startScan(projectId);
      res.status(200).json(result);
    } catch (err) {
      if (err instanceof ScanError) {
        res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
        return;
      }
      res.status(500).json({ error: { code: 'SCAN_ERROR', message: 'Failed to start scan' } });
    }
  });

  router.get('/projects/:projectId/scan/status', async (req, res) => {
    try {
      const { projectId } = req.params;
      const status = await getScanStatus(projectId);
      if (!status) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Scan not found' } });
        return;
      }
      res.json(status);
    } catch (err) {
      if (err instanceof ScanError) {
        res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
        return;
      }
      res.status(500).json({ error: { code: 'SCAN_ERROR', message: 'Failed to get scan status' } });
    }
  });

  router.get('/projects/:projectId/scan/summary', async (req, res) => {
    try {
      const { projectId } = req.params;
      const summary = await getScanSummary(projectId);
      if (!summary) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Scan not found' } });
        return;
      }
      res.json(summary);
    } catch (err) {
      if (err instanceof ScanError) {
        res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
        return;
      }
      res.status(500).json({ error: { code: 'SCAN_ERROR', message: 'Failed to get scan summary' } });
    }
  });

  router.get('/projects/:projectId/scan/files', async (req, res) => {
    try {
      const { projectId } = req.params;
      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const pageSize = Math.min(200, Math.max(1, parseInt(req.query.pageSize as string) || 50));
      const result = await getPaginatedFiles(projectId, page, pageSize);
      if (!result) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Scan not found' } });
        return;
      }
      res.json(result);
    } catch (err) {
      if (err instanceof ScanError) {
        res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
        return;
      }
      res.status(500).json({ error: { code: 'SCAN_ERROR', message: 'Failed to get files' } });
    }
  });

  router.get('/projects/:projectId/scan/tree', async (req, res) => {
    try {
      const { projectId } = req.params;
      const tree = await getDirectoryTree(projectId);
      if (!tree) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Scan not found' } });
        return;
      }
      res.json(tree);
    } catch (err) {
      if (err instanceof ScanError) {
        res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
        return;
      }
      res.status(500).json({ error: { code: 'SCAN_ERROR', message: 'Failed to get directory tree' } });
    }
  });

  router.get('/projects/:projectId/scan/warnings', async (req, res) => {
    try {
      const { projectId } = req.params;
      const warnings = await getScanWarnings(projectId);
      if (!warnings) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Scan not found' } });
        return;
      }
      res.json(warnings);
    } catch (err) {
      if (err instanceof ScanError) {
        res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
        return;
      }
      res.status(500).json({ error: { code: 'SCAN_ERROR', message: 'Failed to get warnings' } });
    }
  });

  router.get('/projects/:projectId/scan/errors', async (req, res) => {
    try {
      const { projectId } = req.params;
      const errors = await getScanErrors(projectId);
      if (!errors) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Scan not found' } });
        return;
      }
      res.json(errors);
    } catch (err) {
      if (err instanceof ScanError) {
        res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
        return;
      }
      res.status(500).json({ error: { code: 'SCAN_ERROR', message: 'Failed to get errors' } });
    }
  });

  return router;
}
