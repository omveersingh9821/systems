import { Router, Response } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { ensureUser, getEffectivePermissions } from '../services/permissionService';

const router = Router();

// GET /permissions/me
router.get('/me', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId, email, name, picture } = req.user!;
    await ensureUser({ userId, email, name, picture });
    const result = await getEffectivePermissions(userId);
    res.json(result);
  } catch (err) {
    console.error('[permissions/me]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
