import { Router, Request, Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { UserModel } from '../db';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { config } from '../config';

const client = new OAuth2Client(config.auth.googleClientId);
const router = Router();

// POST /api/auth/google  — verify Google ID token, return app JWT
router.post('/google', async (req: Request, res: Response) => {
  try {
    const { credential } = req.body;
    if (!credential) return res.status(400).json({ error: 'credential is required' });

    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: config.auth.googleClientId,
    });

    const payload = ticket.getPayload();
    if (!payload) return res.status(401).json({ error: 'Invalid Google token' });

    const { sub: googleId, email, name, picture } = payload;

    let user = await UserModel.findOne({ googleId });
    if (!user) {
      user = await UserModel.create({ googleId, email: email!, name: name!, picture: picture || '' });
    } else {
      user.name = name!;
      user.picture = picture || '';
      await user.save();
    }

    const token = jwt.sign(
      { userId: user._id.toString(), email, name, picture: picture || '' },
      config.auth.jwtSecret,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        picture: user.picture,
      },
    });
  } catch (error: any) {
    console.error('Google auth error:', error);
    res.status(401).json({ error: 'Authentication failed' });
  }
});

// GET /api/auth/me  — return current user from JWT
router.get('/me', authMiddleware, (req: AuthRequest, res: Response) => {
  res.json(req.user);
});

export default router;
