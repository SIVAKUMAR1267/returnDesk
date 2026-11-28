'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiClientError, getDashboardStats } from '@/lib/api';
import { formatCurrency, formatShortDate } from '@/lib/format';
import { DashboardStats, RETURN_REASONS, ReturnStatus } from '@/types/returns';
import { ReasonBadge, StatusBadge } from '@/components/StatusBadge';

interface StatCardConfig {
  label: string;
  key: keyof Pick<
    DashboardStats,
    'total' | 'open' | 'inReview' | 'approved' | 'completed' | 'rejected'
  >;
  href: string;
  accent: string;
  statusFilter?: ReturnStatus;
}

const STAT_CARDS: StatCardConfig[] = [
  {
    label: 'Total Active',
    key: 'total',
    href: '/requests',
    accent: 'border-slate-200 hover:border-slate-300',
  },
  {
    label: 'Open',
    key: 'open',
    href: '/requests?status=Open',
    accent: 'border-sky-200 hover:border-sky-300',
    statusFilter: 'Open',
  },
  {
    label: 'In Review',
    key: 'inReview',
    href: '/requests?status=In+Review',
    accent: 'border-amber-200 hover:border-amber-300',
    statusFilter: 'In Review',
  },
  {
    label: 'Approved',
    key: 'approved',
    href: '/requests?status=Approved',
    accent: 'border-emerald-200 hover:border-emerald-300',
    statusFilter: 'Approved',
  },
  {
    label: 'Completed',
    key: 'completed',
    href: '/requests?status=Completed',
    accent: 'border-indigo-200 hover:border-indigo-300',
    statusFilter: 'Completed',
  },
  {
    label: 'Rejected',
    key: 'rejected',
    href: '/requests?status=Rejected',
    accent: 'border-rose-200 hover:border-rose-300',
    statusFilter: 'Rejected',
  },
];

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const handleRetry = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    getDashboardStats(controller.signal)
      .then((data) => {
        setStats(data);
        setError(null);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const message =
          err instanceof ApiClientError
            ? err.message
            : 'Failed to load dashboard summary.';
        setError(message);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [reloadKey]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Returns Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor active customer return requests, triage review queues, and track resolutions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/requests"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Browse All Requests
          </Link>
          <Link
            href="/requests/new"
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            + New Request
          </Link>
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

      {/* Loading Skeleton */}
      {isLoading && !stats && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-4"
              />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-2" />
            <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
          </div>
        </div>
      )}

      {/* Dashboard Content */}
      {stats && (
        <>
          {/* Summary KPI Grid */}
          <section aria-label="Status counts">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {STAT_CARDS.map((card) => (
                <Link
                  key={card.key}
                  href={card.href}
                  className={`group rounded-xl border bg-white p-4 shadow-2xs transition-all ${card.accent}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      {card.label}
                    </span>
                    {card.statusFilter && (
                      <span className="h-2 w-2 rounded-full bg-slate-300 group-hover:bg-slate-500" />
                    )}
                  </div>
                  <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
                    {stats[card.key]}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 group-hover:text-slate-700">
                    View queue →
                  </p>
                </Link>
              ))}
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Recent Requests */}
            <section className="rounded-xl border border-slate-200 bg-white shadow-2xs lg:col-span-2">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Recent Return Requests
                  </h2>
                  <p className="text-xs text-slate-500">
                    Latest active intake across all statuses
                  </p>
                </div>
                <Link
                  href="/requests"
                  className="text-xs font-medium text-slate-700 hover:text-slate-900"
                >
                  See all →
                </Link>
              </div>

              {stats.recentRequests.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    No active return requests yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Create your first return request to start tracking.
                  </p>
                  <Link
                    href="/requests/new"
                    className="mt-4 inline-block rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    Create Request
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {stats.recentRequests.map((req) => (
                    <Link
                      key={req.id}
                      href={`/requests/${req.id}`}
                      className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-900">
                            {req.reference}
                          </span>
                          <StatusBadge status={req.status} />
                          <ReasonBadge reason={req.reason} />
                        </div>
                        <p className="truncate text-sm font-medium text-slate-800">
                          {req.customerName}{' '}
                          <span className="font-normal text-slate-500">
                            · {req.orderNumber} · {req.itemName}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-4 text-xs text-slate-500 sm:flex-col sm:items-end sm:gap-1">
                        <span>{formatShortDate(req.createdAt)}</span>
                        {req.resolution && (
                          <span className="font-medium text-slate-700">
                            {req.resolution}
                            {req.refundAmount !== null
                              ? ` (${formatCurrency(req.refundAmount)})`
                              : ''}
                          </span>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* Breakdown by Reason */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
              <h2 className="text-base font-semibold text-slate-900">
                By Return Reason
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Distribution across {stats.total} active requests
              </p>

              <div className="mt-5 space-y-4">
                {RETURN_REASONS.map((reason) => {
                  const count = stats.byReason[reason] ?? 0;
                  const pct =
                    stats.total > 0
                      ? Math.round((count / stats.total) * 100)
                      : 0;
                  return (
                    <Link
                      key={reason}
                      href={`/requests?reason=${encodeURIComponent(reason)}`}
                      className="block group"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 group-hover:text-slate-900">
                          {reason}
                        </span>
                        <span className="tabular-nums text-slate-500">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-slate-800 transition-all group-hover:bg-slate-950"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
