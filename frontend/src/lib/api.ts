import {
  AddNotePayload,
  CreateRequestPayload,
  DashboardStats,
  ListRequestsParams,
  PaginatedResponse,
  RequestDetailResponse,
  ReturnNote,
  ReturnRequest,
  TransitionStatusPayload,
  UpdateRequestPayload,
} from '@/types/returns';

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000'
).replace(/\/$/, '');

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details ?? null;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      cache: 'no-store',
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the ReturnDesk API server. Ensure the backend is running.'
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const errPayload =
      body &&
      typeof body === 'object' &&
      'error' in body &&
      body.error &&
      typeof body.error === 'object'
        ? (body.error as { code?: string; message?: string; details?: unknown })
        : null;

    throw new ApiClientError(
      response.status,
      errPayload?.code ?? 'HTTP_ERROR',
      errPayload?.message ?? `Request failed with status ${response.status}.`,
      errPayload?.details
    );
  }

  return body as T;
}

export function getDashboardStats(signal?: AbortSignal): Promise<DashboardStats> {
  return apiFetch<DashboardStats>('/api/dashboard/stats', { signal });
}

export function listRequests(
  params: ListRequestsParams,
  signal?: AbortSignal
): Promise<PaginatedResponse<ReturnRequest>> {
  const qs = new URLSearchParams();
  if (params.search && params.search.trim() !== '') {
    qs.set('search', params.search.trim());
  }
  if (params.status) {
    qs.set('status', params.status);
  }
  if (params.reason) {
    qs.set('reason', params.reason);
  }
  if (params.sortBy) {
    qs.set('sortBy', params.sortBy);
  }
  if (params.sortOrder) {
    qs.set('sortOrder', params.sortOrder);
  }
  if (params.page) {
    qs.set('page', String(params.page));
  }
  if (params.limit) {
    qs.set('limit', String(params.limit));
  }

  const query = qs.toString();
  return apiFetch<PaginatedResponse<ReturnRequest>>(
    `/api/requests${query ? `?${query}` : ''}`,
    { signal }
  );
}

export function getRequest(
  id: string,
  signal?: AbortSignal
): Promise<RequestDetailResponse> {
  return apiFetch<RequestDetailResponse>(`/api/requests/${id}`, { signal });
}

export function createRequest(
  payload: CreateRequestPayload
): Promise<ReturnRequest> {
  return apiFetch<ReturnRequest>('/api/requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateRequest(
  id: string,
  payload: UpdateRequestPayload
): Promise<ReturnRequest> {
  return apiFetch<ReturnRequest>(`/api/requests/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function transitionRequestStatus(
  id: string,
  payload: TransitionStatusPayload
): Promise<ReturnRequest> {
  return apiFetch<ReturnRequest>(`/api/requests/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function removeRequest(id: string): Promise<ReturnRequest> {
  return apiFetch<ReturnRequest>(`/api/requests/${id}`, {
    method: 'DELETE',
  });
}

export function addRequestNote(
  id: string,
  payload: AddNotePayload
): Promise<ReturnNote> {
  return apiFetch<ReturnNote>(`/api/requests/${id}/notes`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
