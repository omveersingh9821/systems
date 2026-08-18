import { Router } from 'express';
import { AuthRequest } from '../middleware/auth';
import { FileModel } from '../db';
import { config } from '../config';

const router = Router();

function mimeCategory(mimeType: string): string {
  if (!mimeType) return 'Other';
  if (mimeType.startsWith('image/')) return 'Images';
  if (mimeType.startsWith('video/')) return 'Videos';
  if (mimeType.startsWith('audio/')) return 'Audio';
  if (mimeType.startsWith('text/') || mimeType.includes('pdf') || mimeType.includes('word') || mimeType.includes('sheet') || mimeType.includes('presentation')) return 'Documents';
  if (mimeType.includes('zip') || mimeType.includes('tar') || mimeType.includes('gzip') || mimeType.includes('rar') || mimeType.includes('7z')) return 'Archives';
  return 'Other';
}

// GET /api/v1/analytics
router.get('/', async (req: AuthRequest, res) => {
  try {
    const userId = req.user!.userId;

    // All non-cancelled files for this user
    const allFiles = await FileModel.find({ userId, status: { $ne: 'CANCELLED' } }).lean();

    // ── Summary stats ────────────────────────────────────────────────────────
    const totalFiles = allFiles.length;
    const totalSize = allFiles.reduce((s, f) => s + (f.size || 0), 0);
    const completedFiles = allFiles.filter(f => f.status === 'COMPLETED');
    const completedSize = completedFiles.reduce((s, f) => s + (f.size || 0), 0);
    const failedCount = allFiles.filter(f => f.status === 'FAILED').length;
    const pausedCount = allFiles.filter(f => f.status === 'PAUSED').length;
    const uploadingCount = allFiles.filter(f => f.status === 'UPLOADING').length;

    // ── By status ────────────────────────────────────────────────────────────
    const statusMap: Record<string, number> = {};
    for (const f of allFiles) {
      statusMap[f.status] = (statusMap[f.status] || 0) + 1;
    }
    const byStatus = Object.entries(statusMap).map(([status, count]) => ({ status, count }));

    // ── By file type (category) ──────────────────────────────────────────────
    const typeMap: Record<string, { count: number; size: number }> = {};
    for (const f of allFiles) {
      const cat = mimeCategory(f.mimeType);
      if (!typeMap[cat]) typeMap[cat] = { count: 0, size: 0 };
      typeMap[cat].count += 1;
      typeMap[cat].size += f.size || 0;
    }
    const byType = Object.entries(typeMap).map(([type, { count, size }]) => ({ type, count, size }));

    // ── Upload trend (last 14 days) ──────────────────────────────────────────
    const now = new Date();
    const dayMs = 86_400_000;
    const trend: Record<string, { count: number; size: number }> = {};
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getTime() - i * dayMs);
      const key = d.toISOString().slice(0, 10); // YYYY-MM-DD
      trend[key] = { count: 0, size: 0 };
    }
    for (const f of allFiles) {
      const key = new Date((f as any).createdAt).toISOString().slice(0, 10);
      if (trend[key]) {
        trend[key].count += 1;
        trend[key].size += f.size || 0;
      }
    }
    const uploadTrend = Object.entries(trend).map(([date, { count, size }]) => ({
      date,
      label: new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      count,
      size,
    }));

    // ── S3 bucket breakdown ──────────────────────────────────────────────────
    // Each storageKey starts with "<bucketLogicalName>/" based on how uploads.ts builds keys.
    // For now map logical bucket names from config to their data.
    const buckets = Object.entries(config.aws.s3).map(([logical, bucketName]) => {
      const bucketFiles = completedFiles.filter(f => f.storageKey.includes(logical) || true); // all in same bucket for now
      return {
        logical,
        bucketName,
        fileCount: completedFiles.length,
        totalSize: completedSize,
      };
    });

    res.json({
      summary: { totalFiles, totalSize, completedFiles: completedFiles.length, completedSize, failedCount, pausedCount, uploadingCount },
      byStatus,
      byType,
      uploadTrend,
      buckets,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
