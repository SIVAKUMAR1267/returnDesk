import { Pool, PoolClient, PoolConfig, QueryResult, QueryResultRow } from 'pg';
import { env } from '../config/env';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'postgres']);

/**
 * Build a pg PoolConfig that disables SSL for local Docker PostgreSQL
 * and enforces verified TLS for remote PostgreSQL providers such as Neon.
 */
export function buildPoolConfig(connectionString: string): PoolConfig {
  let normalizedUrl = connectionString;
  let ssl: PoolConfig['ssl'] = false;

  try {
    const parsed = new URL(connectionString);
    const hostname = parsed.hostname.replace(/^\[(.+)\]$/, '$1').toLowerCase();
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
    const hasLibpqCompat =
      parsed.searchParams.get('uselibpqcompat')?.toLowerCase() === 'true';
    const isLocalHost = LOCAL_HOSTS.has(hostname);

    const forceDisable =
      sslMode === 'disable' || process.env.DATABASE_SSL === 'false';
    const forceEnable =
      process.env.DATABASE_SSL === 'true' ||
      Boolean(sslMode && sslMode !== 'disable') ||
      !isLocalHost;

    if (!forceDisable && forceEnable) {
      const rejectUnauthorized =
        sslMode === 'no-verify' ||
        process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'false'
          ? false
          : true;

      ssl = { rejectUnauthorized };

      // Upgrade sslmode=require/prefer/verify-ca to verify-full when libpq compat
      // isn't requested, matching pg v9 semantics and avoiding deprecation warnings.
      if (
        !hasLibpqCompat &&
        (sslMode === 'require' || sslMode === 'prefer' || sslMode === 'verify-ca')
      ) {
        parsed.searchParams.set('sslmode', 'verify-full');
        normalizedUrl = parsed.toString();
      }
    }
  } catch {
    if (process.env.DATABASE_SSL === 'true' || env.isProduction) {
      ssl = { rejectUnauthorized: true };
    }
  }

  return {
    connectionString: normalizedUrl,
    ssl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  };
}

export function createPool(connectionString: string): Pool {
  return new Pool(buildPoolConfig(connectionString));
}

export const pool = createPool(env.databaseUrl);

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
