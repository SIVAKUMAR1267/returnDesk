import { Suspense } from 'react';
import { RequestDetailClient } from '@/components/RequestDetailClient';

async function RequestDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RequestDetailClient id={id} />;
}

export default function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="h-8 w-40 animate-pulse rounded bg-slate-200" />
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-2" />
            <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
          </div>
        </div>
      }
    >
      <RequestDetailLoader params={params} />
    </Suspense>
  );
}
