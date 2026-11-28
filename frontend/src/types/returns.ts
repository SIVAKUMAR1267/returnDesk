export const RETURN_STATUSES = [
  'Open',
  'In Review',
  'Approved',
  'Rejected',
  'Completed',
] as const;

export type ReturnStatus = (typeof RETURN_STATUSES)[number];

export const RETURN_REASONS = [
  'Damaged',
  'Wrong Item',
  'Size Issue',
  'Not As Described',
  'Changed Mind',
] as const;

export type ReturnReason = (typeof RETURN_REASONS)[number];

export const RETURN_RESOLUTIONS = [
  'Refund',
  'Replacement',
  'Store Credit',
] as const;

export type ReturnResolution = (typeof RETURN_RESOLUTIONS)[number];

export type SortField =
  | 'createdAt'
  | 'updatedAt'
  | 'reference'
  | 'status'
  | 'customerName'
  | 'orderNumber';

export type SortOrder = 'asc' | 'desc';

export const ALLOWED_TRANSITIONS: Record<ReturnStatus, readonly ReturnStatus[]> = {
  Open: ['In Review'],
  'In Review': ['Approved', 'Rejected'],
  Approved: ['Completed'],
  Rejected: [],
  Completed: [],
};

export const DECIDED_STATUSES = new Set<ReturnStatus>([
  'Approved',
  'Rejected',
  'Completed',
]);

export const REMOVABLE_STATUSES = new Set<ReturnStatus>(['Open', 'Rejected']);

export interface ReturnRequest {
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

export interface ReturnNote {
  id: string;
  requestId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface DashboardStats {
  total: number;
  open: number;
  inReview: number;
  approved: number;
  rejected: number;
  completed: number;
  byReason: Record<ReturnReason, number>;
  recentRequests: ReturnRequest[];
}

export interface RequestDetailResponse {
  request: ReturnRequest;
  notes: ReturnNote[];
}

export interface CreateRequestPayload {
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  orderNumber: string;
  itemName: string;
  quantity: number;
  reason: ReturnReason;
}

export interface UpdateRequestPayload {
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string | null;
  orderNumber?: string;
  itemName?: string;
  quantity?: number;
  reason?: ReturnReason;
}

export interface TransitionStatusPayload {
  status: ReturnStatus;
  resolution?: ReturnResolution;
  refundAmount?: number;
}

export interface AddNotePayload {
  authorName: string;
  body: string;
}

export interface ListRequestsParams {
  search?: string;
  status?: ReturnStatus | '';
  reason?: ReturnReason | '';
  sortBy?: SortField;
  sortOrder?: SortOrder;
  page?: number;
  limit?: number;
}
