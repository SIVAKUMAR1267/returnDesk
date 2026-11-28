/**
 * Express application setup (exported separately from server startup so tests can
 * pass `app` directly to Supertest without binding a TCP port).
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { env } from './config/env';
import routes from './routes';
import { AppError } from './domain/errors';
import { query } from './db/pool';

const app = express();

// --- Middleware ---
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json());

// --- Health check ---
app.get('/api/health', async (_req, res) => {
  try {
    await query('SELECT 1');
    res.json({
      status: 'ok',
      database: 'connected',
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: 'error',
      database: 'disconnected',
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  }
});

// --- API routes ---
app.use('/api', routes);

// --- 404 fallback for unknown routes ---
app.use((_req, res) => {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: 'Endpoint not found.',
      details: null,
    },
  });
});

// --- Global error handler ---
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  // Handle malformed JSON request bodies from express.json()
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON in request body.',
        details: null,
      },
    });
    return;
  }

  // Handle our custom AppError
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details ?? null,
      },
    });
    return;
  }

  const pgError = err as Error & { code?: string; detail?: string };

  // Handle Postgres unique-violation from the partial unique index (Rule 3 fallback)
  if (pgError.code === '23505') {
    res.status(409).json({
      error: {
        code: 'DUPLICATE_LIVE_REQUEST',
        message:
          'A live return request already exists for this order and item combination.',
        details: null,
      },
    });
    return;
  }

  // Handle Postgres check-constraint violations (Rule 2 fallback)
  if (pgError.code === '23514') {
    res.status(422).json({
      error: {
        code: 'CONSTRAINT_VIOLATION',
        message:
          'The operation violates a data integrity constraint. Check resolution/refund rules.',
        details: pgError.detail ?? null,
      },
    });
    return;
  }

  // Handle invalid UUID or enum text syntax at PostgreSQL boundary
  if (pgError.code === '22P02') {
    res.status(400).json({
      error: {
        code: 'INVALID_INPUT_SYNTAX',
        message: 'Invalid identifier or input format.',
        details: null,
      },
    });
    return;
  }

  // Unexpected errors
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
      details: env.nodeEnv === 'development' ? err.message : null,
    },
  });
});

export default app;
