import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import config from './config';
import { seedDatabase } from './seed';

import permissionsRouter from './routes/permissions';
import usersRouter from './routes/users';
import rolesRouter from './routes/roles';
import groupsRouter from './routes/groups';
import policiesRouter from './routes/policies';

const app = express();

// ── Middleware ─────────────────────────────────────────────────────────────────
app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(express.json());

// ── Routes ─────────────────────────────────────────────────────────────────────
app.use('/api/v1/permissions', permissionsRouter);
app.use('/api/v1/users', usersRouter);
app.use('/api/v1/roles', rolesRouter);
app.use('/api/v1/groups', groupsRouter);
app.use('/api/v1/policies', policiesRouter);

// ── Health check ───────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'auth-service', port: config.port });
});

// ── Boot ───────────────────────────────────────────────────────────────────────
async function start() {
  try {
    await mongoose.connect(config.mongoUri);
    console.log(`[auth-service] MongoDB connected: ${config.mongoUri}`);

    await seedDatabase();

    app.listen(config.port, () => {
      console.log(`[auth-service] Listening on port ${config.port}`);
    });
  } catch (err) {
    console.error('[auth-service] Failed to start:', err);
    process.exit(1);
  }
}

start();
