import { Router, Response } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { GroupModel } from '../models/Group';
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

function formatGroup(g: any) {
  return {
    id: g._id.toString(),
    name: g.name,
    description: g.description,
    policyIds: (g.policyIds as any[]).map((p: any) => p._id?.toString() ?? p.toString()),
    policies: g.policyIds,
    memberIds: g.memberIds,
    isSystem: g.isSystem,
  };
}

// GET /groups
router.get('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:groups:view');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const groups = await GroupModel.find().populate('policyIds').lean();
    res.json(groups.map(formatGroup));
  } catch (err) {
    console.error('[groups GET /]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /groups
router.post('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:groups:manage');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const { name, description, policyIds, memberIds } = req.body as {
      name: string;
      description?: string;
      policyIds?: string[];
      memberIds?: string[];
    };

    if (!name) { res.status(400).json({ error: 'name is required' }); return; }

    const group = await GroupModel.create({
      name,
      description: description || '',
      policyIds: policyIds || [],
      memberIds: memberIds || [],
      isSystem: false,
    });

    const populated = await GroupModel.findById(group._id).populate('policyIds').lean();
    res.status(201).json(formatGroup(populated!));
  } catch (err) {
    console.error('[groups POST /]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /groups/:id
router.put('/:id', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:groups:manage');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const existing = await GroupModel.findById(req.params.id);
    if (!existing) { res.status(404).json({ error: 'Group not found' }); return; }

    const { name, description, policyIds, memberIds } = req.body as Partial<{
      name: string;
      description: string;
      policyIds: string[];
      memberIds: string[];
    }>;

    if (name !== undefined) existing.name = name;
    if (description !== undefined) existing.description = description;
    if (policyIds !== undefined) existing.policyIds = policyIds as any;
    if (memberIds !== undefined) existing.memberIds = memberIds;
    await existing.save();

    const populated = await GroupModel.findById(existing._id).populate('policyIds').lean();
    res.json(formatGroup(populated!));
  } catch (err) {
    console.error('[groups PUT /:id]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /groups/:id
router.delete('/:id', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:groups:manage');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const group = await GroupModel.findById(req.params.id);
    if (!group) { res.status(404).json({ error: 'Group not found' }); return; }
    if (group.isSystem) { res.status(400).json({ error: 'Cannot delete system groups' }); return; }

    await group.deleteOne();
    res.json({ message: 'Group deleted' });
  } catch (err) {
    console.error('[groups DELETE /:id]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /groups/:id/members
router.put('/:id/members', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:groups:manage');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const { memberIds } = req.body as { memberIds: string[] };
    if (!Array.isArray(memberIds)) { res.status(400).json({ error: 'memberIds must be an array' }); return; }

    const group = await GroupModel.findByIdAndUpdate(
      req.params.id,
      { memberIds },
      { new: true }
    ).populate('policyIds').lean();

    if (!group) { res.status(404).json({ error: 'Group not found' }); return; }

    res.json(formatGroup(group));
  } catch (err) {
    console.error('[groups PUT /:id/members]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
