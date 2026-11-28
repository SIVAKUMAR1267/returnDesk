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

/**
 * Rule 1: Fixed lifecycle transitions.
 * Rejected and Completed are terminal states.
 */
export const ALLOWED_TRANSITIONS: Record<ReturnStatus, readonly ReturnStatus[]> = {
  Open: ['In Review'],
  'In Review': ['Approved', 'Rejected'],
  Approved: ['Completed'],
  Rejected: [],
  Completed: [],
};

/**
 * Rule 4: Requests become locked against detail edits once decided.
 */
export const DECIDED_STATUSES: ReadonlySet<ReturnStatus> = new Set([
  'Approved',
  'Rejected',
  'Completed',
]);

/**
 * Rule 5: Only Open or Rejected requests may be taken off the desk.
 */
export const REMOVABLE_STATUSES: ReadonlySet<ReturnStatus> = new Set([
  'Open',
  'Rejected',
]);

/**
 * Rule 3: Live statuses that block creating another request for the same order + item.
 */
export const LIVE_STATUSES: ReadonlySet<ReturnStatus> = new Set([
  'Open',
  'In Review',
  'Approved',
]);

export const SORTABLE_FIELDS = [
  'createdAt',
  'updatedAt',
  'reference',
  'status',
  'customerName',
  'orderNumber',
] as const;

export type SortField = (typeof SORTABLE_FIELDS)[number];
