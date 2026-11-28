import { ReturnReason, ReturnResolution, ReturnStatus } from '../domain/constants';

/** Row shape returned from PostgreSQL for a return request. */
export interface ReturnRequestRow {
  id: string;
  reference: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  order_number: string;
  item_name: string;
  quantity: number;
  reason: ReturnReason;
  status: ReturnStatus;
  resolution: ReturnResolution | null;
  refund_amount: string | null; // NUMERIC comes as string from pg
  created_at: Date;
  updated_at: Date;
  decided_at: Date | null;
  completed_at: Date | null;
  removed_at: Date | null;
}

/** Row shape for a note. */
export interface NoteRow {
  id: string;
  request_id: string;
  author_name: string;
  body: string;
  created_at: Date;
}

/** API-facing camelCase shape for a return request. */
export interface ReturnRequestDTO {
  id: string;
  reference: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  orderNumber: string;
  itemName: string;
  quantity: number;
  reason: ReturnReason;
  status: ReturnStatus;
  resolution: ReturnResolution | null;
  refundAmount: number | null;
  createdAt: string;
  updatedAt: string;
  decidedAt: string | null;
  completedAt: string | null;
}

/** API-facing camelCase shape for a note. */
export interface NoteDTO {
  id: string;
  requestId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

/** Paginated list response. */
export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

/** Dashboard summary stats. */
export interface DashboardStats {
  total: number;
  open: number;
  inReview: number;
  approved: number;
  rejected: number;
  completed: number;
  byReason: Record<ReturnReason, number>;
  recentRequests: ReturnRequestDTO[];
}

// --- Mappers ---

export function toRequestDTO(row: ReturnRequestRow): ReturnRequestDTO {
  return {
    id: row.id,
    reference: row.reference,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    orderNumber: row.order_number,
    itemName: row.item_name,
    quantity: row.quantity,
    reason: row.reason,
    status: row.status,
    resolution: row.resolution,
    refundAmount: row.refund_amount ? parseFloat(row.refund_amount) : null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    decidedAt: row.decided_at ? row.decided_at.toISOString() : null,
    completedAt: row.completed_at ? row.completed_at.toISOString() : null,
  };
}

export function toNoteDTO(row: NoteRow): NoteDTO {
  return {
    id: row.id,
    requestId: row.request_id,
    authorName: row.author_name,
    body: row.body,
    createdAt: row.created_at.toISOString(),
  };
}
