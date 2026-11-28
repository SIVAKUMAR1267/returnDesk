/**
 * Express controller handlers for ReturnDesk.
 *
 * Each controller:
 * 1. Validates HTTP input (params, query, body) with Zod.
 * 2. Calls the corresponding service function.
 * 3. Sends an HTTP JSON response.
 */

import { Request, Response } from 'express';
import {
  addNoteSchema,
  createRequestSchema,
  listRequestsSchema,
  transitionStatusSchema,
  updateRequestSchema,
  uuidParamSchema,
} from '../schemas/validation';
import * as service from '../service';
import { badRequest } from '../domain/errors';

function parseUuidParam(rawId: unknown): string {
  const parsed = uuidParamSchema.safeParse(rawId);
  if (!parsed.success) {
    throw badRequest('INVALID_ID', 'Invalid return request ID format.');
  }
  return parsed.data;
}

export async function listRequests(req: Request, res: Response): Promise<void> {
  const parsed = listRequestsSchema.safeParse(req.query);
  if (!parsed.success) {
    throw badRequest('INVALID_QUERY', 'Invalid query parameters.', parsed.error.flatten());
  }
  const result = await service.listRequests(parsed.data);
  res.json(result);
}

export async function getDashboardStats(_req: Request, res: Response): Promise<void> {
  const stats = await service.getDashboardStats();
  res.json(stats);
}

export async function getRequest(req: Request, res: Response): Promise<void> {
  const id = parseUuidParam(req.params.id);
  const data = await service.getRequest(id);
  res.json(data);
}

export async function createRequest(req: Request, res: Response): Promise<void> {
  const parsed = createRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw badRequest('VALIDATION_ERROR', 'Invalid request data.', parsed.error.flatten());
  }
  const created = await service.createRequest(parsed.data);
  res.status(201).json(created);
}

export async function updateRequest(req: Request, res: Response): Promise<void> {
  const id = parseUuidParam(req.params.id);
  const parsed = updateRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw badRequest('VALIDATION_ERROR', 'Invalid update data.', parsed.error.flatten());
  }
  const updated = await service.updateRequest(id, parsed.data);
  res.json(updated);
}

export async function transitionStatus(req: Request, res: Response): Promise<void> {
  const id = parseUuidParam(req.params.id);
  const parsed = transitionStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    throw badRequest(
      'VALIDATION_ERROR',
      'Invalid status transition data.',
      parsed.error.flatten()
    );
  }
  const updated = await service.transitionStatus(id, parsed.data);
  res.json(updated);
}

export async function removeRequest(req: Request, res: Response): Promise<void> {
  const id = parseUuidParam(req.params.id);
  const removed = await service.removeRequest(id);
  res.json(removed);
}

export async function addNote(req: Request, res: Response): Promise<void> {
  const id = parseUuidParam(req.params.id);
  const parsed = addNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    throw badRequest('VALIDATION_ERROR', 'Invalid note data.', parsed.error.flatten());
  }
  const note = await service.addNote(id, parsed.data);
  res.status(201).json(note);
}
