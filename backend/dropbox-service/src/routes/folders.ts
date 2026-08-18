import { Router } from 'express';
import { AuthRequest } from '../middleware/auth';
import { FolderModel, FileModel } from '../db';

const router = Router();

// GET /api/folders
router.get('/', async (req: AuthRequest, res) => {
  try {
    const { parentId } = req.query;
    const folders = await FolderModel.find({
      userId: req.user!.userId,
      parentId: parentId ? String(parentId) : null,
    }).sort({ name: 1 });
    res.json(folders);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/folders
router.post('/', async (req: AuthRequest, res) => {
  try {
    const { name, parentId } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });

    const folder = await FolderModel.create({
      userId: req.user!.userId,
      name,
      parentId: parentId || null,
    });
    res.json(folder);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/folders/:id/contents
router.get('/:id/contents', async (req: AuthRequest, res) => {
  try {
    const folderId = req.params.id;
    const userId = req.user!.userId;
    const [folders, files] = await Promise.all([
      FolderModel.find({ userId, parentId: folderId }).sort({ name: 1 }),
      FileModel.find({ userId, folderId, status: { $ne: 'CANCELLED' } }).sort({ createdAt: -1 }),
    ]);
    res.json({ folders, files });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/folders/:id
router.patch('/:id', async (req: AuthRequest, res) => {
  try {
    const folder = await FolderModel.findById(req.params.id);
    if (!folder || folder.userId !== req.user!.userId) return res.status(404).json({ error: 'Folder not found' });

    const { name, parentId } = req.body;
    const updated = await FolderModel.findByIdAndUpdate(
      req.params.id,
      {
        ...(name ? { name } : {}),
        ...(parentId !== undefined ? { parentId: parentId || null } : {}),
      },
      { new: true }
    );
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/folders/:id
router.delete('/:id', async (req: AuthRequest, res) => {
  try {
    const folder = await FolderModel.findById(req.params.id);
    if (!folder || folder.userId !== req.user!.userId) return res.status(404).json({ error: 'Folder not found' });

    await FolderModel.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
