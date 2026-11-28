/**
 * Service layer — enforces ALL five business rules before touching the database.
 *
 * WHY a separate service layer?
 * - Routes parse & validate HTTP input (shape/types).
 * - The service layer enforces *business* rules (lifecycle, duplicates, locks).
 * - The repository layer runs SQL.
 * This separation keeps each layer simple and testable.
 */

import * as repo from '../repository';
import {
  ALLOWED_TRANSITIONS,
  DECIDED_STATUSES,
  REMOVABLE_STATUSES,
  ReturnStatus,
} from '../domain/constants';
import { badRequest, conflict, notFound, unprocessable } from '../domain/errors';
import {
  CreateRequestInput,
  UpdateRequestInput,
  TransitionStatusInput,
  ListRequestsInput,
  AddNoteInput,
} from '../schemas/validation';
import {
  ReturnRequestDTO,
  NoteDTO,
  PaginatedResponse,
  DashboardStats,
  toRequestDTO,
  toNoteDTO,
  ReturnRequestRow,
} from '../types';
import { RETURN_REASONS } from '../domain/constants';

// ==========================================
// List requests (search, filter, sort, page)
// ==========================================

export async function listRequests(
  input: ListRequestsInput
): Promise<PaginatedResponse<ReturnRequestDTO>> {
  const { rows, totalItems } = await repo.findAllRequests(input);
  return {
    data: rows.map(toRequestDTO),
    pagination: {
      page: input.page,
      limit: input.limit,
      totalItems,
      totalPages: Math.ceil(totalItems / input.limit),
    },
  };
}

// ==========================================
// Get single request + notes
// ==========================================

export async function getRequest(
  id: string
): Promise<{ request: ReturnRequestDTO; notes: NoteDTO[] }> {
  const row = await repo.findRequestById(id);
  if (!row) {
    throw notFound('REQUEST_NOT_FOUND', `Return request "${id}" not found.`);
  }
  const noteRows = await repo.findNotesByRequestId(id);
  return {
    request: toRequestDTO(row),
    notes: noteRows.map(toNoteDTO),
  };
}

// ==========================================
// Create request (enforces Rule 3)
// ==========================================

export async function createRequest(
  input: CreateRequestInput
): Promise<ReturnRequestDTO> {
  // Rule 3: Check for an existing live request for the same order + item.
  const existing = await repo.findLiveRequestByOrderItem(
    input.orderNumber,
    input.itemName
  );
  if (existing) {
    throw conflict(
      'DUPLICATE_LIVE_REQUEST',
      `A live return request already exists for order "${input.orderNumber}" item "${input.itemName}" (reference: ${existing.reference}).`
    );
  }

  const row = await repo.insertRequest(input);
  return toRequestDTO(row);
}

// ==========================================
// Update request details (enforces Rule 4)
// ==========================================

export async function updateRequest(
  id: string,
  input: UpdateRequestInput
): Promise<ReturnRequestDTO> {
  // First fetch the existing request
  const existing = await repo.findRequestById(id);
  if (!existing) {
    throw notFound('REQUEST_NOT_FOUND', `Return request "${id}" not found.`);
  }

  // Rule 4: Locked after decision
  if (DECIDED_STATUSES.has(existing.status)) {
    throw unprocessable(
      'REQUEST_LOCKED',
      `Cannot edit request "${existing.reference}" because it is "${existing.status}". Details are locked after a decision is made.`
    );
  }

  // Rule 3: If order_number or item_name is changing, check for duplicates
  const newOrderNumber = input.orderNumber ?? existing.order_number;
  const newItemName = input.itemName ?? existing.item_name;
  if (
    input.orderNumber !== undefined ||
    input.itemName !== undefined
  ) {
    const duplicate = await repo.findLiveRequestByOrderItem(
      newOrderNumber,
      newItemName,
      id // exclude current request
    );
    if (duplicate) {
      throw conflict(
        'DUPLICATE_LIVE_REQUEST',
        `A live return request already exists for order "${newOrderNumber}" item "${newItemName}" (reference: ${duplicate.reference}).`
      );
    }
  }

  const updated = await repo.updateRequest(id, input);
  if (!updated) {
    throw notFound('REQUEST_NOT_FOUND', `Return request "${id}" not found.`);
  }
  return toRequestDTO(updated);
}

// ==========================================
// Transition status (enforces Rules 1 & 2)
// ==========================================

export async function transitionStatus(
  id: string,
  input: TransitionStatusInput
): Promise<ReturnRequestDTO> {
  const existing = await repo.findRequestById(id);
  if (!existing) {
    throw notFound('REQUEST_NOT_FOUND', `Return request "${id}" not found.`);
  }

  const currentStatus = existing.status;
  const newStatus = input.status;

  // Rule 1: Check the transition is legal
  const allowed = ALLOWED_TRANSITIONS[currentStatus];
  if (!allowed.includes(newStatus)) {
    throw unprocessable(
      'INVALID_TRANSITION',
      `Cannot transition from "${currentStatus}" to "${newStatus}". Allowed transitions from "${currentStatus}": ${allowed.length > 0 ? allowed.join(', ') : 'none (terminal state)'}.`
    );
  }

  // Rule 2: Enforce resolution & refund amount rules in service layer as well
  let resolution = input.resolution;
  let refundAmount = input.refundAmount;

  if (newStatus === 'Approved') {
    if (!resolution) {
      throw badRequest(
        'RESOLUTION_REQUIRED',
        'A resolution (Refund, Replacement, or Store Credit) is required when approving.'
      );
    }
    if (resolution === 'Refund') {
      if (!refundAmount || refundAmount <= 0) {
        throw badRequest(
          'REFUND_AMOUNT_REQUIRED',
          'A positive refund amount is required for Refund resolution.'
        );
      }
      refundAmount = Math.round(refundAmount * 100) / 100;
      if (refundAmount <= 0) {
        throw badRequest(
          'REFUND_AMOUNT_REQUIRED',
          'A positive refund amount is required for Refund resolution.'
        );
      }
    } else if (refundAmount !== undefined) {
      throw badRequest(
        'REFUND_AMOUNT_FORBIDDEN',
        'Refund amount must not be provided for Replacement or Store Credit.'
      );
    }
  } else {
    if (resolution !== undefined || refundAmount !== undefined) {
      throw badRequest(
        'RESOLUTION_FORBIDDEN',
        'Resolution and refund amount can only be set when transitioning to Approved.'
      );
    }
  }

  const updated = await repo.transitionRequest(
    id,
    newStatus,
    resolution,
    refundAmount
  );
  if (!updated) {
    throw notFound('REQUEST_NOT_FOUND', `Return request "${id}" not found.`);
  }
  return toRequestDTO(updated);
}

// ==========================================
// Soft-remove (enforces Rule 5)
// ==========================================

export async function removeRequest(
  id: string
): Promise<ReturnRequestDTO> {
  const existing = await repo.findRequestById(id);
  if (!existing) {
    throw notFound('REQUEST_NOT_FOUND', `Return request "${id}" not found.`);
  }

  // Rule 5: Only Open or Rejected may be removed
  if (!REMOVABLE_STATUSES.has(existing.status)) {
    throw unprocessable(
      'CANNOT_REMOVE',
      `Cannot remove request "${existing.reference}" because it is "${existing.status}". Only Open or Rejected requests can be removed.`
    );
  }

  const removed = await repo.softRemoveRequest(id);
  if (!removed) {
    throw notFound('REQUEST_NOT_FOUND', `Return request "${id}" not found.`);
  }
  return toRequestDTO(removed);
}

// ==========================================
// Notes (no restrictions — can add at any stage)
// ==========================================

export async function addNote(
  requestId: string,
  input: AddNoteInput
): Promise<NoteDTO> {
  // Verify the request exists
  const existing = await repo.findRequestById(requestId);
  if (!existing) {
    throw notFound('REQUEST_NOT_FOUND', `Return request "${requestId}" not found.`);
  }

  const note = await repo.insertNote(requestId, input.authorName, input.body);
  return toNoteDTO(note);
}

// ==========================================
// Dashboard stats
// ==========================================

export async function getDashboardStats(): Promise<DashboardStats> {
  const [counts, reasonCounts, recentRows] = await Promise.all([
    repo.getDashboardCounts(),
    repo.getReasonCounts(),
    repo.getRecentRequests(5),
  ]);

  // Build a complete reason map with zeros for missing reasons
  const byReason: Record<string, number> = {};
  for (const reason of RETURN_REASONS) {
    byReason[reason] = reasonCounts[reason] ?? 0;
  }

  return {
    total: counts.total,
    open: counts['Open'],
    inReview: counts['In Review'],
    approved: counts['Approved'],
    rejected: counts['Rejected'],
    completed: counts['Completed'],
    byReason: byReason as DashboardStats['byReason'],
    recentRequests: recentRows.map(toRequestDTO),
  };
}
