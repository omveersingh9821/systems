/**
 * Database layer — multi-provider entry point.
 *
 * config.databases keys ARE the provider names:
 *   { "mongodb": { "uri": "..." }, "postgres": { "uri": "..." } }
 *
 * connectDB() reads every key and boots the matching provider.
 *
 * To add a new provider:
 *   1. Implement src/db/providers/<provider>/
 *   2. Add a case for it in connectDB() below
 *   3. Add its model exports here if needed
 */

import { config } from '../config';

export async function connectDB(): Promise<void> {
  const { databases } = config;

  if (databases.mongodb) {
    const { connect } = await import('./providers/mongodb');
    await connect(databases.mongodb.uri);
  }

  // Add more providers as you need them:
  // if (databases.postgres) {
  //   const { connect } = await import('./providers/postgres');
  //   await connect(databases.postgres.uri);
  // }
}

// ── Model re-exports ──────────────────────────────────────────────────────────
// Services and routes import models ONLY from here — never from a provider path.

export { FileModel }          from './providers/mongodb';
export { FolderModel }        from './providers/mongodb';
export { UploadSessionModel } from './providers/mongodb';
export { UserModel }          from './providers/mongodb';

export type { FileDocument }          from './providers/mongodb/models/File';
export type { FolderDocument }        from './providers/mongodb/models/Folder';
export type { UploadSessionDocument } from './providers/mongodb/models/UploadSession';
export type { UserDocument }          from './providers/mongodb/models/User';
