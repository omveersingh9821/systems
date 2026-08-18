import { Router } from 'express';
import { AuthRequest } from '../middleware/auth';
import { FileModel, UploadSessionModel } from '../db';
import * as s3Service from '../services/s3Service';

const router = Router();

// GET /api/files
router.get('/', async (req: AuthRequest, res) => {
  try {
    const { folderId } = req.query;
    const files = await FileModel.find({
      userId: req.user!.userId,
      folderId: folderId ? String(folderId) : null,
      status: { $ne: 'CANCELLED' },
    }).sort({ createdAt: -1 });
    res.json(files);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/files/:id
router.get('/:id', async (req: AuthRequest, res) => {
  try {
    const file = await FileModel.findById(req.params.id);
    if (!file || file.userId !== req.user!.userId) return res.status(404).json({ error: 'File not found' });
    res.json(file);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/files/:id/download-url
router.get('/:id/download-url', async (req: AuthRequest, res) => {
  try {
    const file = await FileModel.findById(req.params.id);
    if (!file || file.userId !== req.user!.userId) return res.status(404).json({ error: 'File not found' });
    if (file.status !== 'COMPLETED') return res.status(400).json({ error: 'File is not ready for download' });

    const url = await s3Service.createPresignedDownloadUrl(file.storageKey, file.name);
    res.json({ url });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/files/:id
router.patch('/:id', async (req: AuthRequest, res) => {
  try {
    const file = await FileModel.findById(req.params.id);
    if (!file || file.userId !== req.user!.userId) return res.status(404).json({ error: 'File not found' });

    const { name, folderId } = req.body;
    const updated = await FileModel.findByIdAndUpdate(
      req.params.id,
      {
        ...(name ? { name } : {}),
        ...(folderId !== undefined ? { folderId: folderId || null } : {}),
      },
      { new: true }
    );
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/files/:id
router.delete('/:id', async (req: AuthRequest, res) => {
  try {
    const file = await FileModel.findById(req.params.id);
    if (!file || file.userId !== req.user!.userId) return res.status(404).json({ error: 'File not found' });

    try {
      await s3Service.deleteObject(file.storageKey);
    } catch {}

    await UploadSessionModel.deleteOne({ fileId: file._id.toString() });
    await FileModel.findByIdAndDelete(req.params.id);

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
