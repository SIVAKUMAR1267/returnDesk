/**
 * HTTP server entry point.
 */

import app from './app';
import { env } from './config/env';
import { pool } from './db/pool';

const server = app.listen(env.port, () => {
  console.log(
    `ReturnDesk API running on http://localhost:${env.port} (${env.nodeEnv})`
  );
});

function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

export default app;
