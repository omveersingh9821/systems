import { Router, Response } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { PolicyModel } from '../models/Policy';
import { UserModel } from '../models/User';
import { getEffectivePermissions } from '../services/permissionService';

const router = Router();

async function callerCan(req: AuthRequest, permission: string): Promise<boolean> {
  const caller = await UserModel.findOne({ userId: req.user!.userId });
  if (!caller) return false;
  if (caller.isRootUser) return true;
  const { permissions } = await getEffectivePermissions(req.user!.userId);
  return permissions.includes(permission);
}

function formatPolicy(p: any) {
  return {
    id: p._id.toString(),
    name: p.name,
    description: p.description,
    permissions: p.permissions,
    isSystem: p.isSystem,
  };
}

// GET /policies
router.get('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:policies:view');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const policies = await PolicyModel.find().lean();
    res.json(policies.map(formatPolicy));
  } catch (err) {
    console.error('[policies GET /]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /policies
router.post('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:policies:manage');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const { name, description, permissions } = req.body as {
      name: string;
      description?: string;
      permissions?: string[];
    };

    if (!name) { res.status(400).json({ error: 'name is required' }); return; }

    const policy = await PolicyModel.create({
      name,
      description: description || '',
      permissions: permissions || [],
      isSystem: false,
    });

    res.status(201).json(formatPolicy(policy));
  } catch (err) {
    console.error('[policies POST /]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /policies/:id
router.put('/:id', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:policies:manage');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const existing = await PolicyModel.findById(req.params.id);
    if (!existing) { res.status(404).json({ error: 'Policy not found' }); return; }
    if (existing.isSystem) { res.status(400).json({ error: 'Cannot update system policies' }); return; }

    const { name, description, permissions } = req.body as Partial<{
      name: string;
      description: string;
      permissions: string[];
    }>;

    if (name !== undefined) existing.name = name;
    if (description !== undefined) existing.description = description;
    if (permissions !== undefined) existing.permissions = permissions;
    await existing.save();

    res.json(formatPolicy(existing));
  } catch (err) {
    console.error('[policies PUT /:id]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /policies/:id
router.delete('/:id', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:policies:manage');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const policy = await PolicyModel.findById(req.params.id);
    if (!policy) { res.status(404).json({ error: 'Policy not found' }); return; }
    if (policy.isSystem) { res.status(400).json({ error: 'Cannot delete system policies' }); return; }

    await policy.deleteOne();
    res.json({ message: 'Policy deleted' });
  } catch (err) {
    console.error('[policies DELETE /:id]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
