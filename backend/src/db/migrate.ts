import fs from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import { env } from '../config/env';
import { createPool, pool } from './pool';

export async function runMigrations(targetPool: Pool = pool): Promise<void> {
  const migrationsDir = path.resolve(__dirname, '../../migrations');
  const entries = await fs.readdir(migrationsDir);
  const sqlFiles = entries.filter((f) => f.endsWith('.sql')).sort();

  const client = await targetPool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    for (const file of sqlFiles) {
      const existing = await client.query<{ filename: string }>(
        'SELECT filename FROM public.schema_migrations WHERE filename = $1',
        [file]
      );
      if (existing.rowCount && existing.rowCount > 0) {
        continue;
      }

      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query('SET LOCAL search_path TO public');
        await client.query(sql);
        await client.query(
          'INSERT INTO public.schema_migrations (filename) VALUES ($1)',
          [file]
        );
        await client.query('COMMIT');
        console.log(`Applied migration: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    client.release();
  }
}

async function main(): Promise<void> {
  const useDirectPool = env.directDatabaseUrl !== env.databaseUrl;
  const migrationPool = useDirectPool ? createPool(env.directDatabaseUrl) : pool;

  try {
    await runMigrations(migrationPool);
    console.log('Migrations complete.');
  } finally {
    await migrationPool.end();
    if (useDirectPool) {
      await pool.end();
    }
  }
}

if (require.main === module) {
  main().catch((err) => {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('Migration failed:', message);
    process.exit(1);
  });
}
