'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiClientError, createRequest } from '@/lib/api';
import { RETURN_REASONS, ReturnReason } from '@/types/returns';

export default function NewRequestPage() {
  const router = useRouter();

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState<ReturnReason>('Damaged');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setErrorCode(null);

    const parsedQty = Number(quantity);
    if (!customerName.trim() || !customerEmail.trim() || !orderNumber.trim() || !itemName.trim()) {
      setError('Please complete all required customer, order, and item fields.');
      return;
    }
    if (!Number.isInteger(parsedQty) || parsedQty < 1) {
      setError('Quantity must be a whole number of at least 1.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createRequest({
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
        orderNumber: orderNumber.trim(),
        itemName: itemName.trim(),
        quantity: parsedQty,
        reason,
      });
      router.push(`/requests/${created.id}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setErrorCode(err.code);
      } else {
        setError('Unable to submit return request. Please try again.');
      }
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            href="/requests"
            className="text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            ← Back to Requests
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            New Return Request
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Log a customer return request. Requests start in <span className="font-medium text-slate-800">Open</span> status.
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className={`rounded-xl border p-4 text-sm ${
            errorCode === 'DUPLICATE_LIVE_REQUEST'
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <p className="font-medium">
            {errorCode === 'DUPLICATE_LIVE_REQUEST'
              ? 'Duplicate Live Request Blocked'
              : 'Could not create return request'}
          </p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
      >
        <div className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Customer Information
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="customerName"
                className="block text-sm font-medium text-slate-700"
              >
                Customer Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="customerName"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Aarav Mehta"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="customerEmail"
                className="block text-sm font-medium text-slate-700"
              >
                Customer Email <span className="text-rose-600">*</span>
              </label>
              <input
                id="customerEmail"
                type="email"
                required
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="e.g. aarav@example.com"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="customerPhone"
              className="block text-sm font-medium text-slate-700"
            >
              Phone Number <span className="text-xs font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="customerPhone"
              type="text"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="e.g. +1-415-555-0192"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>

        <hr className="border-slate-100" />

        <div className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Order & Item Details
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="orderNumber"
                className="block text-sm font-medium text-slate-700"
              >
                Order Number <span className="text-rose-600">*</span>
              </label>
              <input
                id="orderNumber"
                type="text"
                required
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="e.g. ORD-9012"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="quantity"
                className="block text-sm font-medium text-slate-700"
              >
                Quantity <span className="text-rose-600">*</span>
              </label>
              <input
                id="quantity"
                type="number"
                min={1}
                step={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="itemName"
              className="block text-sm font-medium text-slate-700"
            >
              Item Name <span className="text-rose-600">*</span>
            </label>
            <input
              id="itemName"
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g. Ergonomic Seat Cushion - Charcoal"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-500">
              Only one live request (Open, In Review, or Approved) is allowed per order + item.
            </p>
          </div>

          <div>
            <label
              htmlFor="reason"
              className="block text-sm font-medium text-slate-700"
            >
              Return Reason <span className="text-rose-600">*</span>
            </label>
            <select
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value as ReturnReason)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {RETURN_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Link
            href="/requests"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-center text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:bg-slate-400"
          >
            {isSubmitting ? 'Submitting...' : 'Create Return Request'}
          </button>
        </div>
      </form>
    </div>
  );
}
