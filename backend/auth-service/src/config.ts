import fs from 'fs';
import path from 'path';

interface Config {
  port: number;
  corsOrigin: string;
  jwtSecret: string;
  mongoUri: string;
  adminEmails: string[];   // these Google accounts always get isRootUser = true
}

const env = process.env.NODE_ENV || 'development';
const configPath = path.join(__dirname, '..', 'config', `config.${env}.json`);
const raw = fs.readFileSync(configPath, 'utf-8');
const config: Config = JSON.parse(raw);

export default config;
