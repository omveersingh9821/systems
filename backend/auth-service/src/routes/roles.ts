import { Router, Response } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { RoleModel } from '../models/Role';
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

// GET /roles
router.get('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:roles:view');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const roles = await RoleModel.find().populate('policyIds').lean();
    res.json(roles.map(r => ({
      id: r._id.toString(),
      name: r.name,
      description: r.description,
      policyIds: r.policyIds.map((p: any) => p._id?.toString() ?? p.toString()),
      policies: r.policyIds,
      isSystem: r.isSystem,
    })));
  } catch (err) {
    console.error('[roles GET /]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /roles
router.post('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:roles:manage');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const { name, description, policyIds } = req.body as {
      name: string;
      description: string;
      policyIds: string[];
    };

    if (!name) { res.status(400).json({ error: 'name is required' }); return; }

    const role = await RoleModel.create({ name, description: description || '', policyIds: policyIds || [], isSystem: false });
    const populated = await RoleModel.findById(role._id).populate('policyIds').lean();

    res.status(201).json({
      id: populated!._id.toString(),
      name: populated!.name,
      description: populated!.description,
      policyIds: (populated!.policyIds as any[]).map((p: any) => p._id?.toString() ?? p.toString()),
      policies: populated!.policyIds,
      isSystem: populated!.isSystem,
    });
  } catch (err) {
    console.error('[roles POST /]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /roles/:id
router.put('/:id', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:roles:manage');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const existing = await RoleModel.findById(req.params.id);
    if (!existing) { res.status(404).json({ error: 'Role not found' }); return; }

    const { name, description, policyIds } = req.body as Partial<{
      name: string;
      description: string;
      policyIds: string[];
    }>;

    if (name !== undefined) existing.name = name;
    if (description !== undefined) existing.description = description;
    if (policyIds !== undefined) existing.policyIds = policyIds as any;
    await existing.save();

    const populated = await RoleModel.findById(existing._id).populate('policyIds').lean();
    res.json({
      id: populated!._id.toString(),
      name: populated!.name,
      description: populated!.description,
      policyIds: (populated!.policyIds as any[]).map((p: any) => p._id?.toString() ?? p.toString()),
      policies: populated!.policyIds,
      isSystem: populated!.isSystem,
    });
  } catch (err) {
    console.error('[roles PUT /:id]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /roles/:id
router.delete('/:id', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:roles:manage');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const role = await RoleModel.findById(req.params.id);
    if (!role) { res.status(404).json({ error: 'Role not found' }); return; }
    if (role.isSystem) { res.status(400).json({ error: 'Cannot delete system roles' }); return; }

    await role.deleteOne();
    res.json({ message: 'Role deleted' });
  } catch (err) {
    console.error('[roles DELETE /:id]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
