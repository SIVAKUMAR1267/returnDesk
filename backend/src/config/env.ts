import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const nodeEnv = process.env.NODE_ENV ?? 'development';

// Only load local .env files outside production so production deployments
// never fall back to local Docker database credentials.
if (nodeEnv !== 'production') {
  const cwdEnvPath = path.resolve(process.cwd(), '.env');
  const packageEnvPath = path.resolve(__dirname, '../../.env');
  const envPath = fs.existsSync(cwdEnvPath) ? cwdEnvPath : packageEnvPath;
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

function optionalEnv(name: string): string | undefined {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    return undefined;
  }
  return value.trim();
}

function parseCorsOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

const databaseUrl = requireEnv('DATABASE_URL');
const directDatabaseUrl =
  optionalEnv('DIRECT_DATABASE_URL') ??
  optionalEnv('DATABASE_URL_DIRECT') ??
  databaseUrl;

const corsOrigins = parseCorsOrigins(
  optionalEnv('CORS_ORIGIN') ?? 'http://localhost:3000'
);

export const env = {
  port: Number(optionalEnv('PORT') ?? 4000),
  databaseUrl,
  directDatabaseUrl,
  corsOrigin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
  corsOrigins,
  nodeEnv,
  isProduction: nodeEnv === 'production',
};
