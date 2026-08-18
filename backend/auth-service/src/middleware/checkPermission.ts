import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';
import { UserModel } from '../models/User';
import { getEffectivePermissions } from '../services/permissionService';

export async function checkPermission(
  req: AuthRequest,
  res: Response,
  permission: string,
  next: NextFunction
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const user = await UserModel.findOne({ userId: req.user.userId });
  if (!user) {
    res.status(403).json({ error: 'Access denied — user not found in RBAC database' });
    return;
  }

  if (user.isRootUser) {
    next();
    return;
  }

  const { permissions } = await getEffectivePermissions(user.userId);
  if (!permissions.includes(permission)) {
    res.status(403).json({ error: 'Insufficient permissions' });
    return;
  }

  next();
}

/** Returns a middleware function that checks a single permission */
export function requirePermission(permission: string) {
  return (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    return checkPermission(req, res, permission, next);
  };
}
