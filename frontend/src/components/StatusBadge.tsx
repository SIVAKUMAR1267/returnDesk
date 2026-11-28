import { ReturnReason, ReturnResolution, ReturnStatus } from '@/types/returns';

const STATUS_STYLES: Record<ReturnStatus, string> = {
  Open: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  'In Review': 'bg-amber-50 text-amber-800 ring-amber-600/20',
  Approved: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Rejected: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  Completed: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
};

const RESOLUTION_STYLES: Record<ReturnResolution, string> = {
  Refund: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Replacement: 'bg-blue-50 text-blue-800 border-blue-200',
  'Store Credit': 'bg-purple-50 text-purple-800 border-purple-200',
};

export function StatusBadge({ status }: { status: ReturnStatus }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

export function ReasonBadge({ reason }: { reason: ReturnReason }) {
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
      {reason}
    </span>
  );
}

export function ResolutionBadge({
  resolution,
}: {
  resolution: ReturnResolution;
}) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${RESOLUTION_STYLES[resolution]}`}
    >
      {resolution}
    </span>
  );
}
