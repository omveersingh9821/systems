import { Router } from 'express';
import { authMiddleware } from '../middleware/auth';
import authRoutes      from './auth';
import uploadRoutes    from './uploads';
import fileRoutes      from './files';
import folderRoutes    from './folders';
import analyticsRoutes from './analytics';

const router = Router();

// ── Public ────────────────────────────────────────────────────────────────────
router.use('/auth', authRoutes);

// ── Protected (JWT required) ──────────────────────────────────────────────────
router.use('/uploads',   authMiddleware, uploadRoutes);
router.use('/files',     authMiddleware, fileRoutes);
router.use('/folders',   authMiddleware, folderRoutes);
router.use('/analytics', authMiddleware, analyticsRoutes);

export default router;
