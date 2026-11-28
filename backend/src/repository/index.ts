import { PoolClient, QueryResult } from 'pg';
import { query, withTransaction } from '../db/pool';
import { ReturnRequestRow, NoteRow } from '../types';
import { ListRequestsInput, CreateRequestInput, UpdateRequestInput } from '../schemas/validation';
import { ReturnResolution, ReturnStatus } from '../domain/constants';

// --- Column name mapping (camelCase → snake_case) ---

const SORT_COLUMN_MAP: Record<string, string> = {
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  reference: 'reference',
  status: 'status',
  customerName: 'customer_name',
  orderNumber: 'order_number',
};

// ========================================
// Return Requests Repository
// ========================================

/**
 * List active (non-removed) return requests with server-side
 * search, filtering, sorting, and pagination.
 *
 * HOW THE SQL WORKS:
 * We build a parameterized WHERE clause dynamically.
 * - `removed_at IS NULL` always applies (soft-delete filter).
 * - `status = $N` if the caller passes a status filter.
 * - `reason = $N` if the caller passes a reason filter.
 * - `search` does a case-insensitive ILIKE on customer_name, order_number, and reference.
 *
 * We run two queries:
 * 1. COUNT(*) to get totalItems (needed for pagination metadata).
 * 2. SELECT with ORDER BY / LIMIT / OFFSET for the page of data.
 *
 * WHY this approach:
 * - Parameterized queries prevent SQL injection.
 * - Server-side pagination means we never send 10,000 rows to the browser.
 * - The partial indexes we created (on `removed_at IS NULL`) speed up these queries.
 */
export async function findAllRequests(
  input: ListRequestsInput
): Promise<{ rows: ReturnRequestRow[]; totalItems: number }> {
  const conditions: string[] = ['removed_at IS NULL'];
  const params: unknown[] = [];
  let paramIndex = 1;

  if (input.status) {
    conditions.push(`status = $${paramIndex++}`);
    params.push(input.status);
  }

  if (input.reason) {
    conditions.push(`reason = $${paramIndex++}`);
    params.push(input.reason);
  }

  if (input.search) {
    conditions.push(
      `(customer_name ILIKE $${paramIndex} OR order_number ILIKE $${paramIndex} OR reference ILIKE $${paramIndex})`
    );
    params.push(`%${input.search}%`);
    paramIndex++;
  }

  const where = conditions.join(' AND ');
  const sortColumn = SORT_COLUMN_MAP[input.sortBy] ?? 'created_at';
  const sortDirection = input.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const offset = (input.page - 1) * input.limit;

  // Count total matching rows
  const countResult = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM public.return_requests WHERE ${where}`,
    params
  );
  const totalItems = Number(countResult.rows[0].count);

  // Fetch the page of data
  const dataResult = await query<ReturnRequestRow>(
    `SELECT * FROM public.return_requests
     WHERE ${where}
     ORDER BY ${sortColumn} ${sortDirection}, id ASC
     LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    [...params, input.limit, offset]
  );

  return { rows: dataResult.rows, totalItems };
}

/**
 * Find a single active request by its UUID.
 * Returns null if not found or soft-removed.
 */
export async function findRequestById(
  id: string
): Promise<ReturnRequestRow | null> {
  const result = await query<ReturnRequestRow>(
    'SELECT * FROM public.return_requests WHERE id = $1 AND removed_at IS NULL',
    [id]
  );
  return result.rows[0] ?? null;
}

/**
 * Check whether a live (Open/In Review/Approved, non-removed) request already
 * exists for the given order_number + item_name combination.
 *
 * Used to enforce Rule 3: one live request per order item.
 * The partial unique index in PostgreSQL is the last line of defence,
 * but checking here lets us return a friendly error message.
 */
export async function findLiveRequestByOrderItem(
  orderNumber: string,
  itemName: string,
  excludeId?: string
): Promise<ReturnRequestRow | null> {
  let sql = `
    SELECT * FROM public.return_requests
    WHERE LOWER(TRIM(order_number)) = LOWER(TRIM($1))
      AND LOWER(TRIM(item_name)) = LOWER(TRIM($2))
      AND removed_at IS NULL
      AND status IN ('Open', 'In Review', 'Approved')
  `;
  const params: unknown[] = [orderNumber, itemName];

  if (excludeId) {
    sql += ` AND id <> $3`;
    params.push(excludeId);
  }

  sql += ' LIMIT 1';

  const result = await query<ReturnRequestRow>(sql, params);
  return result.rows[0] ?? null;
}

/**
 * Insert a new return request.
 * The reference (e.g., RET-1035) is generated automatically by the database sequence.
 */
export async function insertRequest(
  input: CreateRequestInput
): Promise<ReturnRequestRow> {
  const result = await query<ReturnRequestRow>(
    `INSERT INTO public.return_requests (
       customer_name, customer_email, customer_phone,
       order_number, item_name, quantity, reason
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      input.customerName,
      input.customerEmail,
      input.customerPhone || null,
      input.orderNumber,
      input.itemName,
      input.quantity,
      input.reason,
    ]
  );
  return result.rows[0];
}

/**
 * Update editable fields on a request.
 * Only builds SET clauses for fields that are actually provided.
 */
export async function updateRequest(
  id: string,
  input: UpdateRequestInput
): Promise<ReturnRequestRow | null> {
  const setClauses: string[] = [];
  const params: unknown[] = [];
  let paramIndex = 1;

  const fieldMap: Array<[keyof UpdateRequestInput, string]> = [
    ['customerName', 'customer_name'],
    ['customerEmail', 'customer_email'],
    ['customerPhone', 'customer_phone'],
    ['orderNumber', 'order_number'],
    ['itemName', 'item_name'],
    ['quantity', 'quantity'],
    ['reason', 'reason'],
  ];

  for (const [key, column] of fieldMap) {
    if (input[key] !== undefined) {
      setClauses.push(`${column} = $${paramIndex++}`);
      const value =
        key === 'customerPhone' && input[key] === '' ? null : input[key];
      params.push(value);
    }
  }

  if (setClauses.length === 0) {
    return findRequestById(id);
  }

  setClauses.push(`updated_at = NOW()`);
  params.push(id);

  const result = await query<ReturnRequestRow>(
    `UPDATE public.return_requests
     SET ${setClauses.join(', ')}
     WHERE id = $${paramIndex} AND removed_at IS NULL
     RETURNING *`,
    params
  );
  return result.rows[0] ?? null;
}

/**
 * Transition a request to a new status.
 * Sets resolution/refund_amount/decided_at on decision and preserves approved
 * resolution details when marking a request Completed.
 */
export async function transitionRequest(
  id: string,
  newStatus: ReturnStatus,
  resolution?: ReturnResolution,
  refundAmount?: number
): Promise<ReturnRequestRow | null> {
  const setClauses: string[] = ['status = $1', 'updated_at = NOW()'];
  const params: unknown[] = [newStatus];
  let paramIndex = 2;

  if (newStatus === 'Approved') {
    setClauses.push(`resolution = $${paramIndex++}`);
    params.push(resolution ?? null);
    setClauses.push(`refund_amount = $${paramIndex++}`);
    params.push(refundAmount ?? null);
    setClauses.push('decided_at = NOW()');
  } else if (newStatus === 'Rejected') {
    setClauses.push('resolution = NULL');
    setClauses.push('refund_amount = NULL');
    setClauses.push('decided_at = NOW()');
  } else if (newStatus === 'Completed') {
    // Preserve resolution, refund_amount, and decided_at from approval.
    setClauses.push('completed_at = NOW()');
  }

  params.push(id);

  const result = await query<ReturnRequestRow>(
    `UPDATE public.return_requests
     SET ${setClauses.join(', ')}
     WHERE id = $${paramIndex} AND removed_at IS NULL
     RETURNING *`,
    params
  );
  return result.rows[0] ?? null;
}

/**
 * Soft-remove a request by setting removed_at to NOW().
 */
export async function softRemoveRequest(
  id: string
): Promise<ReturnRequestRow | null> {
  const result = await query<ReturnRequestRow>(
    `UPDATE public.return_requests
     SET removed_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND removed_at IS NULL
     RETURNING *`,
    [id]
  );
  return result.rows[0] ?? null;
}

// ========================================
// Notes Repository
// ========================================

/**
 * Get all notes for a request in chronological order.
 */
export async function findNotesByRequestId(
  requestId: string
): Promise<NoteRow[]> {
  const result = await query<NoteRow>(
    `SELECT * FROM public.request_notes
     WHERE request_id = $1
     ORDER BY created_at ASC, id ASC`,
    [requestId]
  );
  return result.rows;
}

/**
 * Insert a new note for a request.
 */
export async function insertNote(
  requestId: string,
  authorName: string,
  body: string
): Promise<NoteRow> {
  const result = await query<NoteRow>(
    `INSERT INTO public.request_notes (request_id, author_name, body)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [requestId, authorName, body]
  );
  return result.rows[0];
}

// ========================================
// Dashboard Stats
// ========================================

export async function getDashboardCounts(): Promise<
  Record<string, number>
> {
  const result = await query<{ status: ReturnStatus; count: string }>(
    `SELECT status, COUNT(*)::text AS count
     FROM public.return_requests
     WHERE removed_at IS NULL
     GROUP BY status`
  );

  const counts: Record<string, number> = {
    total: 0,
    Open: 0,
    'In Review': 0,
    Approved: 0,
    Rejected: 0,
    Completed: 0,
  };

  for (const row of result.rows) {
    counts[row.status] = Number(row.count);
    counts.total += Number(row.count);
  }

  return counts;
}

export async function getReasonCounts(): Promise<Record<string, number>> {
  const result = await query<{ reason: string; count: string }>(
    `SELECT reason, COUNT(*)::text AS count
     FROM public.return_requests
     WHERE removed_at IS NULL
     GROUP BY reason`
  );

  const counts: Record<string, number> = {};
  for (const row of result.rows) {
    counts[row.reason] = Number(row.count);
  }
  return counts;
}

export async function getRecentRequests(
  limit: number = 5
): Promise<ReturnRequestRow[]> {
  const result = await query<ReturnRequestRow>(
    `SELECT * FROM public.return_requests
     WHERE removed_at IS NULL
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}
