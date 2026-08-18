import { Router } from 'express';
import { AuthRequest } from '../middleware/auth';
import * as fileService from '../services/fileService';

const router = Router();

// POST /api/uploads/initiate
router.post('/initiate', async (req: AuthRequest, res) => {
  try {
    const { name, size, mimeType, folderId } = req.body;
    if (!name || size === undefined || !mimeType) {
      return res.status(400).json({ error: 'name, size, and mimeType are required' });
    }

    const result = await fileService.initiateUpload({
      userId: req.user!.userId,
      name,
      size: Number(size),
      mimeType,
      folderId,
    });

    res.json(result);
  } catch (error: any) {
    console.error('Upload initiate error:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/uploads/:uploadId/complete-multipart
router.post('/:uploadId/complete-multipart', async (req: AuthRequest, res) => {
  try {
    const { parts } = req.body;
    if (!parts || !Array.isArray(parts)) {
      return res.status(400).json({ error: 'parts array is required' });
    }
    const file = await fileService.completeMultipartUpload(req.params.uploadId, parts, req.user!.userId);
    res.json(file);
  } catch (error: any) {
    console.error('Complete multipart error:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/uploads/:uploadId/complete-single
router.post('/:uploadId/complete-single', async (req: AuthRequest, res) => {
  try {
    const file = await fileService.completeSingleUpload(req.params.uploadId, req.user!.userId);
    res.json(file);
  } catch (error: any) {
    console.error('Complete single error:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/uploads/:uploadId/abort
router.post('/:uploadId/abort', async (req: AuthRequest, res) => {
  try {
    await fileService.abortUpload(req.params.uploadId, req.user!.userId);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/uploads/:uploadId/pause
router.post('/:uploadId/pause', async (req: AuthRequest, res) => {
  try {
    const { completedParts } = req.body;
    await fileService.pauseUpload(req.params.uploadId, completedParts || [], req.user!.userId);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/uploads/:uploadId/resume
router.post('/:uploadId/resume', async (req: AuthRequest, res) => {
  try {
    const result = await fileService.resumeUpload(req.params.uploadId, req.user!.userId);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/uploads/:uploadId/status
router.get('/:uploadId/status', async (req: AuthRequest, res) => {
  try {
    const result = await fileService.getUploadStatus(req.params.uploadId, req.user!.userId);
    if (!result) return res.status(404).json({ error: 'Upload not found' });
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/uploads/:uploadId/refresh-part-urls
router.post('/:uploadId/refresh-part-urls', async (req: AuthRequest, res) => {
  try {
    const { partNumbers } = req.body;
    const result = await fileService.refreshPartUrls(req.params.uploadId, partNumbers, req.user!.userId);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
