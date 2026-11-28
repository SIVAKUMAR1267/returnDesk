import { Suspense } from 'react';
import { RequestsListClient } from '@/components/RequestsListClient';

export default function RequestsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-48 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-16 animate-pulse rounded-xl border border-slate-200 bg-white" />
          <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      }
    >
      <RequestsListClient />
    </Suspense>
  );
}
