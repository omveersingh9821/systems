import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';
import { UserModel } from '../models/User';

export async function requireRoot(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const user = await UserModel.findOne({ userId: req.user.userId });
  if (!user || !user.isRootUser) {
    res.status(403).json({ error: 'Root access required' });
    return;
  }

  next();
}
