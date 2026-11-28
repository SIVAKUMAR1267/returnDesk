'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ApiClientError, listRequests } from '@/lib/api';
import { formatCurrency, formatShortDate } from '@/lib/format';
import {
  PaginatedResponse,
  RETURN_REASONS,
  RETURN_STATUSES,
  ReturnReason,
  ReturnRequest,
  ReturnStatus,
  SortField,
  SortOrder,
} from '@/types/returns';
import {
  ReasonBadge,
  ResolutionBadge,
  StatusBadge,
} from '@/components/StatusBadge';

const SORT_OPTIONS: Array<{ label: string; sortBy: SortField; sortOrder: SortOrder }> = [
  { label: 'Newest First', sortBy: 'createdAt', sortOrder: 'desc' },
  { label: 'Oldest First', sortBy: 'createdAt', sortOrder: 'asc' },
  { label: 'Recently Updated', sortBy: 'updatedAt', sortOrder: 'desc' },
  { label: 'Reference (Z–A)', sortBy: 'reference', sortOrder: 'desc' },
  { label: 'Reference (A–Z)', sortBy: 'reference', sortOrder: 'asc' },
  { label: 'Customer (A–Z)', sortBy: 'customerName', sortOrder: 'asc' },
  { label: 'Status (Lifecycle)', sortBy: 'status', sortOrder: 'asc' },
  { label: 'Order # (A–Z)', sortBy: 'orderNumber', sortOrder: 'asc' },
];

export function RequestsListClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Derive authoritative query state from URL search params
  const urlSearch = searchParams.get('search') ?? '';
  const rawStatus = searchParams.get('status') ?? '';
  const status: ReturnStatus | '' = RETURN_STATUSES.includes(
    rawStatus as ReturnStatus
  )
    ? (rawStatus as ReturnStatus)
    : '';

  const rawReason = searchParams.get('reason') ?? '';
  const reason: ReturnReason | '' = RETURN_REASONS.includes(
    rawReason as ReturnReason
  )
    ? (rawReason as ReturnReason)
    : '';

  const rawSortBy = searchParams.get('sortBy') ?? 'createdAt';
  const sortBy: SortField = [
    'createdAt',
    'updatedAt',
    'reference',
    'status',
    'customerName',
    'orderNumber',
  ].includes(rawSortBy)
    ? (rawSortBy as SortField)
    : 'createdAt';

  const sortOrder: SortOrder =
    searchParams.get('sortOrder') === 'asc' ? 'asc' : 'desc';

  const parsedPage = Number(searchParams.get('page') ?? '1');
  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const parsedLimit = Number(searchParams.get('limit') ?? '10');
  const limit = [10, 20, 50].includes(parsedLimit) ? parsedLimit : 10;

  // Local controlled input for debounced search
  const [prevUrlSearch, setPrevUrlSearch] = useState(urlSearch);
  const [searchInput, setSearchInput] = useState(urlSearch);
  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch);
    setSearchInput(urlSearch);
  }

  const [result, setResult] = useState<PaginatedResponse<ReturnRequest> | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const updateQuery = useCallback(
    (updates: Record<string, string | number | undefined>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === undefined || value === '') {
          params.delete(key);
        } else {
          params.set(key, String(value));
        }
      }
      setIsLoading(true);
      setError(null);
      const query = params.toString();
      router.replace(query ? `/requests?${query}` : '/requests', {
        scroll: false,
      });
    },
    [router, searchParams]
  );

  // Debounce search input -> URL `search` param (resets to page 1)
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === urlSearch.trim()) return;

    const timer = setTimeout(() => {
      updateQuery({ search: trimmed || undefined, page: 1 });
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput, urlSearch, updateQuery]);

  const handleRetry = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    listRequests(
      {
        search: urlSearch,
        status,
        reason,
        sortBy,
        sortOrder,
        page,
        limit,
      },
      controller.signal
    )
      .then((data) => {
        setResult(data);
        setError(null);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const message =
          err instanceof ApiClientError
            ? err.message
            : 'Failed to load return requests.';
        setError(message);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [urlSearch, status, reason, sortBy, sortOrder, page, limit, reloadKey]);

  const hasActiveFilters = Boolean(urlSearch || status || reason);

  function handleSortColumn(col: SortField) {
    if (sortBy === col) {
      updateQuery({
        sortOrder: sortOrder === 'asc' ? 'desc' : 'asc',
        page: 1,
      });
    } else {
      updateQuery({
        sortBy: col,
        sortOrder: col === 'createdAt' || col === 'updatedAt' ? 'desc' : 'asc',
        page: 1,
      });
    }
  }

  function renderSortIndicator(col: SortField) {
    if (sortBy !== col) {
      return <span className="ml-1 text-slate-300">↕</span>;
    }
    return (
      <span className="ml-1 text-slate-900">
        {sortOrder === 'asc' ? '↑' : '↓'}
      </span>
    );
  }

  const totalItems = result?.pagination.totalItems ?? 0;
  const totalPages = result?.pagination.totalPages ?? 0;
  const startItem = totalItems === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, totalItems);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Return Requests
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Search, filter, sort, and manage customer return requests.
          </p>
        </div>

        <Link
          href="/requests/new"
          className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          + New Request
        </Link>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="grid gap-3 md:grid-cols-12">
          {/* Debounced Search */}
          <div className="md:col-span-5">
            <label htmlFor="requests-search" className="sr-only">
              Search requests
            </label>
            <input
              id="requests-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search customer, order #, or RET-XXXX..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          {/* Status Filter */}
          <div className="md:col-span-2">
            <label htmlFor="status-filter" className="sr-only">
              Filter by status
            </label>
            <select
              id="status-filter"
              value={status}
              onChange={(e) =>
                updateQuery({ status: e.target.value || undefined, page: 1 })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value="">All Statuses</option>
              {RETURN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Reason Filter */}
          <div className="md:col-span-2">
            <label htmlFor="reason-filter" className="sr-only">
              Filter by reason
            </label>
            <select
              id="reason-filter"
              value={reason}
              onChange={(e) =>
                updateQuery({ reason: e.target.value || undefined, page: 1 })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value="">All Reasons</option>
              {RETURN_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {/* Sort Select */}
          <div className="md:col-span-3">
            <label htmlFor="sort-select" className="sr-only">
              Sort order
            </label>
            <select
              id="sort-select"
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [nextField, nextDir] = e.target.value.split(':') as [
                  SortField,
                  SortOrder,
                ];
                updateQuery({
                  sortBy: nextField,
                  sortOrder: nextDir,
                  page: 1,
                });
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option
                  key={`${opt.sortBy}:${opt.sortOrder}`}
                  value={`${opt.sortBy}:${opt.sortOrder}`}
                >
                  Sort: {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Active filter bar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {isLoading && !result
              ? 'Loading requests...'
              : `Showing ${startItem}–${endItem} of ${totalItems} active request${totalItems === 1 ? '' : 's'}`}
          </span>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                updateQuery({
                  search: undefined,
                  status: undefined,
                  reason: undefined,
                  page: 1,
                });
              }}
              className="font-medium text-slate-700 underline hover:text-slate-950"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="self-start rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 sm:self-auto"
          >
            Retry
          </button>
        </div>
      )}

      {/* Initial Loading Skeleton */}
      {isLoading && !result && (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-16 animate-pulse rounded-xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {result && result.data.length === 0 && !isLoading && (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-2xs">
          <p className="text-base font-medium text-slate-900">
            No matching return requests
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {hasActiveFilters
              ? 'Try adjusting or clearing your search and filter criteria.'
              : 'There are currently no active return requests on the desk.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  updateQuery({
                    search: undefined,
                    status: undefined,
                    reason: undefined,
                    page: 1,
                  });
                }}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear Filters
              </button>
            )}
            <Link
              href="/requests/new"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              + New Request
            </Link>
          </div>
        </div>
      )}

      {/* Data Display: Desktop Table + Mobile Cards */}
      {result && result.data.length > 0 && (
        <div className={isLoading ? 'opacity-60 transition-opacity' : ''}>
          {/* Desktop Table (md+) */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSortColumn('reference')}
                        className="inline-flex items-center hover:text-slate-900"
                      >
                        Ref {renderSortIndicator('reference')}
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSortColumn('customerName')}
                        className="inline-flex items-center hover:text-slate-900"
                      >
                        Customer {renderSortIndicator('customerName')}
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSortColumn('orderNumber')}
                        className="inline-flex items-center hover:text-slate-900"
                      >
                        Order & Item {renderSortIndicator('orderNumber')}
                      </button>
                    </th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSortColumn('status')}
                        className="inline-flex items-center hover:text-slate-900"
                      >
                        Status {renderSortIndicator('status')}
                      </button>
                    </th>
                    <th className="px-4 py-3">Resolution</th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSortColumn('createdAt')}
                        className="inline-flex items-center hover:text-slate-900"
                      >
                        Created {renderSortIndicator('createdAt')}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {result.data.map((req) => (
                    <tr
                      key={req.id}
                      className="transition-colors hover:bg-slate-50"
                    >
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-slate-900">
                        <Link
                          href={`/requests/${req.id}`}
                          className="hover:underline"
                        >
                          {req.reference}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900">
                          {req.customerName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {req.customerEmail}
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-3.5">
                        <div className="font-mono text-xs font-medium text-slate-700">
                          {req.orderNumber} · Qty {req.quantity}
                        </div>
                        <div
                          className="truncate text-sm text-slate-800"
                          title={req.itemName}
                        >
                          {req.itemName}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <ReasonBadge reason={req.reason} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <StatusBadge status={req.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        {req.resolution ? (
                          <div className="flex flex-col items-start gap-1">
                            <ResolutionBadge resolution={req.resolution} />
                            {req.refundAmount !== null && (
                              <span className="text-xs font-medium tabular-nums text-slate-700">
                                {formatCurrency(req.refundAmount)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">
                        {formatShortDate(req.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <Link
                          href={`/requests/${req.id}`}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Stacked Cards (< 768px, 375px-friendly) */}
          <div className="space-y-3 md:hidden">
            {result.data.map((req) => (
              <Link
                key={req.id}
                href={`/requests/${req.id}`}
                className="block rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors hover:border-slate-300"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-900">
                    {req.reference}
                  </span>
                  <StatusBadge status={req.status} />
                </div>

                <div className="mt-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {req.customerName}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {req.orderNumber} · {req.itemName} (Qty {req.quantity})
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ReasonBadge reason={req.reason} />
                    {req.resolution && (
                      <ResolutionBadge resolution={req.resolution} />
                    )}
                    {req.refundAmount !== null && (
                      <span className="text-xs font-semibold text-slate-700">
                        {formatCurrency(req.refundAmount)}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-500">
                    {formatShortDate(req.createdAt)}
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {/* Pagination Footer */}
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <label htmlFor="limit-select">Rows per page:</label>
              <select
                id="limit-select"
                value={limit}
                onChange={(e) =>
                  updateQuery({ limit: Number(e.target.value), page: 1 })
                }
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <span className="text-xs font-medium text-slate-600">
                Page {page} of {Math.max(1, totalPages)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => updateQuery({ page: page - 1 })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => updateQuery({ page: page + 1 })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
