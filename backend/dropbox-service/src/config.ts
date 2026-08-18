import path from 'path';
import fs from 'fs';

// ── Per-provider database config ──────────────────────────────────────────────

export interface MongoDBConfig  { uri: string }
export interface PostgresConfig { uri: string }
// Add more provider shapes here as you support them

/**
 * "databases" is a map whose KEY is the provider name.
 * You can define as many as you need:
 *
 *   "mongodb":  { "uri": "mongodb://..." }
 *   "postgres": { "uri": "postgres://..." }
 *
 * The key doubles as the provider identifier — no extra "provider" field needed.
 */
export interface DatabasesConfig {
  mongodb?:  MongoDBConfig;
  postgres?: PostgresConfig;
  [provider: string]: { uri: string } | undefined;
}

// ── Full config shape ─────────────────────────────────────────────────────────

export interface AppConfig {
  service: {
    name:    string;
    version: string;
  };
  server: {
    port:       number;
    corsOrigin: string;
  };
  auth: {
    googleClientId: string;
    jwtSecret:      string;
  };
  databases: DatabasesConfig;
  aws: {
    region:          string;
    accessKeyId:     string;
    secretAccessKey: string;
    endpointUrl:     string;
    /**
     * Named S3 buckets — key is your logical name, value is the real bucket name.
     * Access: config.aws.s3.files  →  "dropbox-files"
     * Add any number of buckets here without changing TypeScript code.
     *
     *   "s3": {
     *     "files":      "dropbox-files",
     *     "thumbnails": "dropbox-thumbs",
     *     "backups":    "dropbox-backups"
     *   }
     */
    s3: Record<string, string>;
    /**
     * Named SQS queues — key is your logical name, value is the real queue name.
     * Access: config.aws.sqs.s3Events  →  "dropbox-s3-events"
     *
     *   "sqs": {
     *     "s3Events":      "dropbox-s3-events",
     *     "emails":        "dropbox-email-queue",
     *     "notifications": "dropbox-push-queue"
     *   }
     */
    sqs: Record<string, string>;
  };
}

// ── Loader ────────────────────────────────────────────────────────────────────

function loadConfig(): AppConfig {
  const env      = process.env.NODE_ENV || 'development';
  const fileName = env === 'development' ? 'config.development.json' : 'config.production.json';
  const filePath = path.resolve(__dirname, '..', 'config', fileName);

  if (!fs.existsSync(filePath)) {
    throw new Error(
      `[config] File not found: ${filePath}\n` +
        `Copy config/config.template.json → config/${fileName} and fill in the values.`
    );
  }

  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as AppConfig;
}

export const config = loadConfig();
