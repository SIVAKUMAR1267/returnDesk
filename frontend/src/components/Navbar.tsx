'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Navbar() {
  const pathname = usePathname();

  const isDashboard = pathname === '/';
  const isRequests =
    pathname === '/requests' ||
    (pathname.startsWith('/requests/') && pathname !== '/requests/new');
  const isNew = pathname === '/requests/new';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-slate-900 focus:outline-none"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold tracking-tight text-white">
              RD
            </span>
            <div>
              <span className="text-base font-semibold tracking-tight text-slate-900">
                ReturnDesk
              </span>
              <span className="hidden sm:inline-block ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                Support Desk
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-1" aria-label="Main navigation">
            <Link
              href="/"
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                isDashboard
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              Dashboard
            </Link>
            <Link
              href="/requests"
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                isRequests
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              Requests
            </Link>
          </nav>
        </div>

        <Link
          href="/requests/new"
          className={`inline-flex items-center justify-center rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
            isNew
              ? 'bg-slate-800 text-white'
              : 'bg-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          + New Request
        </Link>
      </div>
    </header>
  );
}
