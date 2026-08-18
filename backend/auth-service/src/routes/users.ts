import { Router, Response } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requirePermission } from '../middleware/checkPermission';
import { UserModel } from '../models/User';
import { UserModel as _UserModel } from '../models/User';
import { getEffectivePermissions } from '../services/permissionService';

const router = Router();

// Helper: check if caller has permission OR is root
async function callerCan(req: AuthRequest, permission: string): Promise<boolean> {
  const caller = await UserModel.findOne({ userId: req.user!.userId });
  if (!caller) return false;
  if (caller.isRootUser) return true;
  const { permissions } = await getEffectivePermissions(req.user!.userId);
  return permissions.includes(permission);
}

// GET /users
router.get('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:users:view');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const users = await UserModel.find()
      .populate('roleIds')
      .populate('groupIds')
      .lean();

    res.json(users.map(u => ({
      id: u._id.toString(),
      userId: u.userId,
      email: u.email,
      name: u.name,
      picture: u.picture,
      isRootUser: u.isRootUser,
      roleIds: u.roleIds.map((r: any) => r._id?.toString() ?? r.toString()),
      groupIds: u.groupIds.map((g: any) => g._id?.toString() ?? g.toString()),
      roles: u.roleIds,
      groups: u.groupIds,
    })));
  } catch (err) {
    console.error('[users GET /]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /users/:id
router.get('/:id', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:users:view');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const user = await UserModel.findById(req.params.id)
      .populate('roleIds')
      .populate('groupIds')
      .lean();

    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    res.json({
      id: user._id.toString(),
      userId: user.userId,
      email: user.email,
      name: user.name,
      picture: user.picture,
      isRootUser: user.isRootUser,
      roleIds: user.roleIds.map((r: any) => r._id?.toString() ?? r.toString()),
      groupIds: user.groupIds.map((g: any) => g._id?.toString() ?? g.toString()),
      roles: user.roleIds,
      groups: user.groupIds,
    });
  } catch (err) {
    console.error('[users GET /:id]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /users/:id/roles
router.put('/:id/roles', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:users:edit');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const { roleIds } = req.body as { roleIds: string[] };
    if (!Array.isArray(roleIds)) { res.status(400).json({ error: 'roleIds must be an array' }); return; }

    const user = await UserModel.findByIdAndUpdate(
      req.params.id,
      { roleIds },
      { new: true }
    ).populate('roleIds').populate('groupIds').lean();

    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    res.json({
      id: user._id.toString(),
      userId: user.userId,
      email: user.email,
      name: user.name,
      picture: user.picture,
      isRootUser: user.isRootUser,
      roleIds: user.roleIds.map((r: any) => r._id?.toString() ?? r.toString()),
      groupIds: user.groupIds.map((g: any) => g._id?.toString() ?? g.toString()),
      roles: user.roleIds,
      groups: user.groupIds,
    });
  } catch (err) {
    console.error('[users PUT /:id/roles]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /users/:id/groups
router.put('/:id/groups', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:users:edit');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const { groupIds } = req.body as { groupIds: string[] };
    if (!Array.isArray(groupIds)) { res.status(400).json({ error: 'groupIds must be an array' }); return; }

    const user = await UserModel.findByIdAndUpdate(
      req.params.id,
      { groupIds },
      { new: true }
    ).populate('roleIds').populate('groupIds').lean();

    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    res.json({
      id: user._id.toString(),
      userId: user.userId,
      email: user.email,
      name: user.name,
      picture: user.picture,
      isRootUser: user.isRootUser,
      roleIds: user.roleIds.map((r: any) => r._id?.toString() ?? r.toString()),
      groupIds: user.groupIds.map((g: any) => g._id?.toString() ?? g.toString()),
      roles: user.roleIds,
      groups: user.groupIds,
    });
  } catch (err) {
    console.error('[users PUT /:id/groups]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /users/:id/root
router.put('/:id/root', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allowed = await callerCan(req, 'rbac:users:root');
    if (!allowed) { res.status(403).json({ error: 'Insufficient permissions' }); return; }

    const { isRootUser } = req.body as { isRootUser: boolean };
    if (typeof isRootUser !== 'boolean') {
      res.status(400).json({ error: 'isRootUser must be a boolean' });
      return;
    }

    // Prevent a root user from demoting themselves
    const target = await UserModel.findById(req.params.id).lean();
    if (target && target.userId === req.user!.userId && !isRootUser) {
      res.status(400).json({ error: 'You cannot remove your own root access' });
      return;
    }

    const user = await UserModel.findByIdAndUpdate(
      req.params.id,
      { isRootUser },
      { new: true }
    ).populate('roleIds').populate('groupIds').lean();

    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    res.json({
      id: user._id.toString(),
      userId: user.userId,
      email: user.email,
      name: user.name,
      picture: user.picture,
      isRootUser: user.isRootUser,
      roleIds: user.roleIds.map((r: any) => r._id?.toString() ?? r.toString()),
      groupIds: user.groupIds.map((g: any) => g._id?.toString() ?? g.toString()),
      roles: user.roleIds,
      groups: user.groupIds,
    });
  } catch (err) {
    console.error('[users PUT /:id/root]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
