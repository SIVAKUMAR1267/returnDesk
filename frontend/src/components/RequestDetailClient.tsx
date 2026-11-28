'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  addRequestNote,
  ApiClientError,
  getRequest,
  removeRequest,
  transitionRequestStatus,
  updateRequest,
} from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import {
  DECIDED_STATUSES,
  REMOVABLE_STATUSES,
  RETURN_REASONS,
  RETURN_RESOLUTIONS,
  ReturnNote,
  ReturnReason,
  ReturnRequest,
  ReturnResolution,
} from '@/types/returns';
import {
  ReasonBadge,
  ResolutionBadge,
  StatusBadge,
} from '@/components/StatusBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';

export function RequestDetailClient({ id }: { id: string }) {
  const router = useRouter();

  const [request, setRequest] = useState<ReturnRequest | null>(null);
  const [notes, setNotes] = useState<ReturnNote[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFoundError, setNotFoundError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Action feedback banner
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Edit form state (Rule 4)
  const [isEditing, setIsEditing] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editCustomerEmail, setEditCustomerEmail] = useState('');
  const [editCustomerPhone, setEditCustomerPhone] = useState('');
  const [editOrderNumber, setEditOrderNumber] = useState('');
  const [editItemName, setEditItemName] = useState('');
  const [editQuantity, setEditQuantity] = useState('1');
  const [editReason, setEditReason] = useState<ReturnReason>('Damaged');

  // Status transition state (Rules 1 & 2)
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [resolution, setResolution] = useState<ReturnResolution>('Refund');
  const [refundAmount, setRefundAmount] = useState('');
  const [confirmRejectOpen, setConfirmRejectOpen] = useState(false);

  // Soft removal state (Rule 5)
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  // Notes form state (Rule 4: always allowed)
  const [noteAuthor, setNoteAuthor] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [isAddingNote, setIsAddingNote] = useState(false);

  const populateEditFields = useCallback((req: ReturnRequest) => {
    setEditCustomerName(req.customerName);
    setEditCustomerEmail(req.customerEmail);
    setEditCustomerPhone(req.customerPhone ?? '');
    setEditOrderNumber(req.orderNumber);
    setEditItemName(req.itemName);
    setEditQuantity(String(req.quantity));
    setEditReason(req.reason);
  }, []);

  const handleRetry = useCallback(() => {
    setIsLoading(true);
    setLoadError(null);
    setNotFoundError(false);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    getRequest(id, controller.signal)
      .then((data) => {
        setRequest(data.request);
        setNotes(data.notes);
        populateEditFields(data.request);
        setLoadError(null);
        setNotFoundError(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof ApiClientError && err.status === 404) {
          setNotFoundError(true);
          setLoadError(err.message);
        } else {
          setLoadError(
            err instanceof ApiClientError
              ? err.message
              : 'Failed to load return request.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [id, populateEditFields, reloadKey]);

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!request) return;

    setActionError(null);
    setActionSuccess(null);

    const parsedQty = Number(editQuantity);
    if (!Number.isInteger(parsedQty) || parsedQty < 1) {
      setActionError('Quantity must be a whole number of at least 1.');
      return;
    }

    setIsSavingEdit(true);
    try {
      const updated = await updateRequest(request.id, {
        customerName: editCustomerName.trim(),
        customerEmail: editCustomerEmail.trim(),
        customerPhone: editCustomerPhone.trim() || null,
        orderNumber: editOrderNumber.trim(),
        itemName: editItemName.trim(),
        quantity: parsedQty,
        reason: editReason,
      });
      setRequest(updated);
      populateEditFields(updated);
      setIsEditing(false);
      setActionSuccess('Request details updated.');
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : 'Failed to update request.'
      );
    } finally {
      setIsSavingEdit(false);
    }
  }

  async function handleStartReview() {
    if (!request) return;
    setActionError(null);
    setActionSuccess(null);
    setIsTransitioning(true);
    try {
      const updated = await transitionRequestStatus(request.id, {
        status: 'In Review',
      });
      setRequest(updated);
      setActionSuccess('Request moved to In Review.');
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to move request to review.'
      );
    } finally {
      setIsTransitioning(false);
    }
  }

  async function handleApprove(e: FormEvent) {
    e.preventDefault();
    if (!request) return;
    setActionError(null);
    setActionSuccess(null);

    let parsedRefund: number | undefined;
    if (resolution === 'Refund') {
      parsedRefund = Number(refundAmount);
      if (!Number.isFinite(parsedRefund) || parsedRefund <= 0) {
        setActionError('Please enter a positive refund amount.');
        return;
      }
    }

    setIsTransitioning(true);
    try {
      const updated = await transitionRequestStatus(request.id, {
        status: 'Approved',
        resolution,
        ...(resolution === 'Refund' ? { refundAmount: parsedRefund } : {}),
      });
      setRequest(updated);
      setIsEditing(false);
      setActionSuccess(`Request approved with ${resolution}.`);
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to approve request.'
      );
    } finally {
      setIsTransitioning(false);
    }
  }

  async function handleConfirmReject() {
    if (!request) return;
    setActionError(null);
    setActionSuccess(null);
    setIsTransitioning(true);
    try {
      const updated = await transitionRequestStatus(request.id, {
        status: 'Rejected',
      });
      setRequest(updated);
      setIsEditing(false);
      setConfirmRejectOpen(false);
      setActionSuccess('Request rejected. Status is now terminal.');
    } catch (err) {
      setConfirmRejectOpen(false);
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to reject request.'
      );
    } finally {
      setIsTransitioning(false);
    }
  }

  async function handleMarkCompleted() {
    if (!request) return;
    setActionError(null);
    setActionSuccess(null);
    setIsTransitioning(true);
    try {
      const updated = await transitionRequestStatus(request.id, {
        status: 'Completed',
      });
      setRequest(updated);
      setActionSuccess('Request marked Completed.');
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to mark request completed.'
      );
    } finally {
      setIsTransitioning(false);
    }
  }

  async function handleConfirmRemove() {
    if (!request) return;
    setActionError(null);
    setIsRemoving(true);
    try {
      await removeRequest(request.id);
      router.push('/requests');
    } catch (err) {
      setConfirmRemoveOpen(false);
      setIsRemoving(false);
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to remove request.'
      );
    }
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (!request) return;
    setActionError(null);
    setActionSuccess(null);

    if (!noteAuthor.trim() || !noteBody.trim()) {
      setActionError('Please enter both an author name and note message.');
      return;
    }

    setIsAddingNote(true);
    try {
      const created = await addRequestNote(request.id, {
        authorName: noteAuthor.trim(),
        body: noteBody.trim(),
      });
      setNotes((prev) => [...prev, created]);
      setNoteBody('');
      setActionSuccess('Note added.');
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : 'Failed to add note.'
      );
    } finally {
      setIsAddingNote(false);
    }
  }

  if (isLoading && !request) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-40 animate-pulse rounded bg-slate-200" />
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-2" />
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      </div>
    );
  }

  if (loadError && !request) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center shadow-2xs">
        <h1 className="text-lg font-semibold text-slate-900">
          {notFoundError ? 'Return Request Not Found' : 'Unable to Load Request'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">{loadError}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/requests"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Back to Requests
          </Link>
          {!notFoundError && (
            <button
              type="button"
              onClick={handleRetry}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!request) return null;

  const isLocked = DECIDED_STATUSES.has(request.status);
  const canRemove = REMOVABLE_STATUSES.has(request.status);

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Title */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/requests"
            className="text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            ← Back to Requests
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-semibold tracking-tight text-slate-900">
              {request.reference}
            </h1>
            <StatusBadge status={request.status} />
            <ReasonBadge reason={request.reason} />
            {request.resolution && (
              <ResolutionBadge resolution={request.resolution} />
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Created {formatDateTime(request.createdAt)} · Last updated{' '}
            {formatDateTime(request.updatedAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isLocked && !isEditing && (
            <button
              type="button"
              onClick={() => {
                populateEditFields(request);
                setIsEditing(true);
                setActionError(null);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Edit Details
            </button>
          )}

          {canRemove && (
            <button
              type="button"
              onClick={() => setConfirmRemoveOpen(true)}
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-medium text-rose-700 hover:bg-rose-100"
            >
              Remove Request
            </button>
          )}
        </div>
      </div>

      {/* Feedback Alerts */}
      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {actionError}
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {actionSuccess}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column: Details / Edit Form + Notes */}
        <div className="space-y-6 lg:col-span-2">
          {/* Request Details Card */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Request Details
              </h2>
              {isLocked && (
                <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  Locked after decision ({request.status})
                </span>
              )}
            </div>

            {isEditing && !isLocked ? (
              <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="editCustomerName"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Customer Name *
                    </label>
                    <input
                      id="editCustomerName"
                      type="text"
                      required
                      value={editCustomerName}
                      onChange={(e) => setEditCustomerName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="editCustomerEmail"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Customer Email *
                    </label>
                    <input
                      id="editCustomerEmail"
                      type="email"
                      required
                      value={editCustomerEmail}
                      onChange={(e) => setEditCustomerEmail(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="editCustomerPhone"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Phone Number
                    </label>
                    <input
                      id="editCustomerPhone"
                      type="text"
                      value={editCustomerPhone}
                      onChange={(e) => setEditCustomerPhone(e.target.value)}
                      placeholder="Optional"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="editOrderNumber"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Order Number *
                    </label>
                    <input
                      id="editOrderNumber"
                      type="text"
                      required
                      value={editOrderNumber}
                      onChange={(e) => setEditOrderNumber(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="editItemName"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Item Name *
                    </label>
                    <input
                      id="editItemName"
                      type="text"
                      required
                      value={editItemName}
                      onChange={(e) => setEditItemName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="editQuantity"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Quantity *
                    </label>
                    <input
                      id="editQuantity"
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={editQuantity}
                      onChange={(e) => setEditQuantity(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="editReason"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Return Reason *
                  </label>
                  <select
                    id="editReason"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value as ReturnReason)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    {RETURN_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    disabled={isSavingEdit}
                    onClick={() => {
                      populateEditFields(request);
                      setIsEditing(false);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:bg-slate-400"
                  >
                    {isSavingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Customer Name
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-slate-900">
                    {request.customerName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Customer Email
                  </dt>
                  <dd className="mt-1 break-all text-sm text-slate-800">
                    {request.customerEmail}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Phone Number
                  </dt>
                  <dd className="mt-1 text-sm text-slate-800">
                    {request.customerPhone || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Order Number
                  </dt>
                  <dd className="mt-1 font-mono text-sm font-medium text-slate-900">
                    {request.orderNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Item Name
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-slate-900">
                    {request.itemName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Quantity
                  </dt>
                  <dd className="mt-1 text-sm text-slate-900">
                    {request.quantity}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Return Reason
                  </dt>
                  <dd className="mt-1">
                    <ReasonBadge reason={request.reason} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Resolution & Refund
                  </dt>
                  <dd className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-900">
                    {request.resolution ? (
                      <>
                        <ResolutionBadge resolution={request.resolution} />
                        {request.refundAmount !== null && (
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(request.refundAmount)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-400">Pending decision</span>
                    )}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          {/* Notes Section (Always allowed regardless of status) */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Internal Notes ({notes.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Support agents can add notes at any stage, including after approval, rejection, or completion.
              </p>
            </div>

            {notes.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No notes recorded yet. Add the first update below.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {notes.map((note) => (
                  <li
                    key={note.id}
                    className="rounded-lg border border-slate-100 bg-slate-50 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        {note.authorName}
                      </span>
                      <span className="text-slate-500">
                        {formatDateTime(note.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                      {note.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            <form
              onSubmit={handleAddNote}
              className="mt-5 space-y-3 border-t border-slate-100 pt-4"
            >
              <h3 className="text-sm font-medium text-slate-900">Add a Note</h3>
              <div>
                <label
                  htmlFor="noteAuthor"
                  className="block text-xs font-medium text-slate-700"
                >
                  Author Name *
                </label>
                <input
                  id="noteAuthor"
                  type="text"
                  required
                  value={noteAuthor}
                  onChange={(e) => setNoteAuthor(e.target.value)}
                  placeholder="e.g. Priya (Desk)"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="noteBody"
                  className="block text-xs font-medium text-slate-700"
                >
                  Note *
                </label>
                <textarea
                  id="noteBody"
                  rows={3}
                  required
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Record inspection findings, customer communication, or payout confirmation..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isAddingNote}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:bg-slate-400"
                >
                  {isAddingNote ? 'Adding...' : 'Add Note'}
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* Right Column: Workflow Status Actions & Desk Rules */}
        <aside className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
            <h2 className="text-base font-semibold text-slate-900">
              Workflow Actions
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Lifecycle: Open → In Review → Approved → Completed (or Rejected).
            </p>

            <div className="mt-4 space-y-4">
              {request.status === 'Open' && (
                <div className="space-y-3 rounded-lg border border-sky-200 bg-sky-50/70 p-4">
                  <p className="text-xs leading-relaxed text-sky-900">
                    Begin reviewing this return request to evaluate eligibility and choose an approval resolution or rejection.
                  </p>
                  <button
                    type="button"
                    disabled={isTransitioning}
                    onClick={handleStartReview}
                    className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:bg-slate-400"
                  >
                    {isTransitioning ? 'Updating...' : 'Move to In Review'}
                  </button>
                </div>
              )}

              {request.status === 'In Review' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleApprove}
                    className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4"
                  >
                    <h3 className="text-sm font-semibold text-slate-900">
                      Approve Request
                    </h3>

                    <div>
                      <label
                        htmlFor="resolutionSelect"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Resolution *
                      </label>
                      <select
                        id="resolutionSelect"
                        value={resolution}
                        onChange={(e) => {
                          const next = e.target.value as ReturnResolution;
                          setResolution(next);
                          if (next !== 'Refund') {
                            setRefundAmount('');
                          }
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                      >
                        {RETURN_RESOLUTIONS.map((resOpt) => (
                          <option key={resOpt} value={resOpt}>
                            {resOpt}
                          </option>
                        ))}
                      </select>
                    </div>

                    {resolution === 'Refund' && (
                      <div>
                        <label
                          htmlFor="refundAmountInput"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Refund Amount (USD) *
                        </label>
                        <input
                          id="refundAmountInput"
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          value={refundAmount}
                          onChange={(e) => setRefundAmount(e.target.value)}
                          placeholder="e.g. 49.99"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isTransitioning}
                      className="w-full rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:bg-emerald-400"
                    >
                      {isTransitioning ? 'Approving...' : 'Approve Request'}
                    </button>
                  </form>

                  <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-4">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Reject Request
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      Rejecting is final. It locks details and closes this request without resolution.
                    </p>
                    <button
                      type="button"
                      disabled={isTransitioning}
                      onClick={() => setConfirmRejectOpen(true)}
                      className="mt-3 w-full rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                      Reject Request
                    </button>
                  </div>
                </div>
              )}

              {request.status === 'Approved' && (
                <div className="space-y-3 rounded-lg border border-indigo-200 bg-indigo-50/60 p-4">
                  <div className="text-xs text-slate-700">
                    <p className="font-semibold text-slate-900">
                      Approved Resolution: {request.resolution}
                    </p>
                    {request.refundAmount !== null && (
                      <p className="mt-0.5">
                        Refund Amount:{' '}
                        <span className="font-semibold">
                          {formatCurrency(request.refundAmount)}
                        </span>
                      </p>
                    )}
                    <p className="mt-1 text-slate-500">
                      Decided {formatDateTime(request.decidedAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isTransitioning}
                    onClick={handleMarkCompleted}
                    className="w-full rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 disabled:bg-indigo-400"
                  >
                    {isTransitioning ? 'Completing...' : 'Mark Completed'}
                  </button>
                </div>
              )}

              {(request.status === 'Completed' || request.status === 'Rejected') && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                  <p className="font-semibold text-slate-900">
                    Terminal State ({request.status})
                  </p>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    No further status transitions are permitted. A customer may submit a fresh return request for this order item if needed.
                  </p>
                  {request.decidedAt && (
                    <p className="mt-2 text-slate-500">
                      Decided: {formatDateTime(request.decidedAt)}
                    </p>
                  )}
                  {request.completedAt && (
                    <p className="mt-0.5 text-slate-500">
                      Completed: {formatDateTime(request.completedAt)}
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Desk Rules / Soft Removal Info */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h2 className="text-sm font-semibold text-slate-900">
              Desk Governance
            </h2>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
              <li>
                • <strong className="text-slate-800">Details Lock:</strong>{' '}
                {isLocked
                  ? 'Customer and order fields are locked.'
                  : 'Editable while status is Open or In Review.'}
              </li>
              <li>
                • <strong className="text-slate-800">Desk Removal:</strong>{' '}
                {canRemove
                  ? 'Allowed in current status (soft removal preserves database history).'
                  : `Blocked in ${request.status} status. Only Open or Rejected requests can be removed.`}
              </li>
            </ul>
          </section>
        </aside>
      </div>

      {/* Reject Confirmation */}
      <ConfirmDialog
        open={confirmRejectOpen}
        title={`Reject ${request.reference}?`}
        description="Rejecting this return request is terminal and locks all request details. No resolution or refund will be issued."
        confirmLabel="Confirm Rejection"
        variant="warning"
        isLoading={isTransitioning}
        onConfirm={handleConfirmReject}
        onCancel={() => setConfirmRejectOpen(false)}
      />

      {/* Soft Removal Confirmation */}
      <ConfirmDialog
        open={confirmRemoveOpen}
        title={`Remove ${request.reference} from Desk?`}
        description="This performs a soft removal: the request will disappear from the active desk and stats, while preserving audit history in PostgreSQL."
        confirmLabel="Remove Request"
        variant="danger"
        isLoading={isRemoving}
        onConfirm={handleConfirmRemove}
        onCancel={() => setConfirmRemoveOpen(false)}
      />
    </div>
  );
}
