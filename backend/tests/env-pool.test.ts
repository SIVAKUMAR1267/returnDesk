import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildPoolConfig } from '../src/db/pool';

describe('PostgreSQL Pool SSL Configuration', () => {
  test('disables SSL for local Docker PostgreSQL connections', () => {
    const config = buildPoolConfig(
      'postgresql://user:pass@localhost:5433/returndesk'
    );
    assert.equal(config.ssl, false);
    assert.equal(
      config.connectionString,
      'postgresql://user:pass@localhost:5433/returndesk'
    );
  });

  test('enables verified TLS and upgrades sslmode=require to verify-full for Neon connections', () => {
    const config = buildPoolConfig(
      'postgresql://user:pass@ep-example-pooler.aws.neon.tech/neondb?sslmode=require&channel_binding=require'
    );
    assert.deepEqual(config.ssl, { rejectUnauthorized: true });
    assert.ok(config.connectionString?.includes('sslmode=verify-full'));
    assert.ok(config.connectionString?.includes('channel_binding=require'));
  });

  test('enables verified TLS for remote PostgreSQL hosts even when sslmode query param is omitted', () => {
    const config = buildPoolConfig(
      'postgresql://user:pass@db.example-host.com:5432/returndesk'
    );
    assert.deepEqual(config.ssl, { rejectUnauthorized: true });
  });

  test('respects explicit sslmode=disable', () => {
    const config = buildPoolConfig(
      'postgresql://user:pass@db.example-host.com:5432/returndesk?sslmode=disable'
    );
    assert.equal(config.ssl, false);
  });

  test('allows rejectUnauthorized=false only when sslmode=no-verify', () => {
    const config = buildPoolConfig(
      'postgresql://user:pass@db.example-host.com:5432/returndesk?sslmode=no-verify'
    );
    assert.deepEqual(config.ssl, { rejectUnauthorized: false });
  });
});
