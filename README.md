# ReturnDesk — Customer Return & Refund Operations

ReturnDesk is a full-stack web application for managing customer product return requests, enforcing operational review workflows, resolutions, notes, and database-backed business invariants.

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 |
| **Backend** | Node.js, Express 4, TypeScript, Zod |
| **Database** | PostgreSQL 16 (Docker), raw parameterized SQL (`pg`) |
| **Testing** | Node.js built-in test runner (`node:test`) + Supertest |

---

## Core Business Rules Enforced

Every business rule is enforced on the server (service + validation) and backed by PostgreSQL constraints/indexes:

1. **Strict Status Lifecycle**
   - `Open` → `In Review`
   - `In Review` → `Approved` or `Rejected`
   - `Approved` → `Completed`
   - `Rejected` and `Completed` are **terminal** states (no further transitions allowed).
2. **Approval Resolution & Refund Validation**
   - Transitioning to `Approved` requires a `resolution`: `Refund`, `Replacement`, or `Store Credit`.
   - `Refund` requires a positive `refundAmount > 0`.
   - `Replacement` and `Store Credit` must **not** include a `refundAmount`.
   - Transitioning `Approved` → `Completed` preserves the recorded resolution and refund amount.
   - Backed by PostgreSQL `CHECK` constraints (`chk_resolution_matches_status` and `chk_refund_amount_matches_resolution`).
3. **One Live Request Per Order + Item**
   - Only one active, non-terminal (`Open`, `In Review`, or `Approved`, where `removed_at IS NULL`) request can exist for the same `(order_number, item_name)` pair (case- and whitespace-insensitive).
   - Once a request is `Rejected`, `Completed`, or soft-removed, a fresh return request may be submitted for that order item.
   - Backed by a PostgreSQL partial unique index (`idx_one_live_request_per_order_item`).
4. **Details Locked After Decision (Notes Always Allowed)**
   - Once a request reaches `Approved`, `Rejected`, or `Completed`, customer/order/item/quantity/reason details cannot be edited (`422 REQUEST_LOCKED`).
   - Support agents can continue adding chronological internal notes in any active status.
5. **Soft Removal**
   - Only `Open` or `Rejected` requests can be removed from the active desk (`DELETE /api/requests/:id`).
   - Removal sets `removed_at = NOW()` rather than physically deleting rows, hiding the record from active queries and dashboard metrics while preserving audit history.

---

## Project Structure

```text
returndesk/
├── docker-compose.yml              # Local PostgreSQL 16 container (port 5433)
├── .env.example                    # Root reference environment variables
├── PROJECT_STATUS.md               # Milestone & verification tracker
├── INTERVIEW_PREP.md               # Architecture & interview Q&A study guide
├── backend/
│   ├── migrations/
│   │   └── 001_initial_schema.sql  # Enums, tables, CHECKs, sequence, partial indexes
│   ├── src/
│   │   ├── config/env.ts           # Environment loader & validation
│   │   ├── db/
│   │   │   ├── pool.ts             # pg Pool & transaction wrapper
│   │   │   ├── migrate.ts          # Idempotent SQL migration runner
│   │   │   └── seed.ts             # 34 realistic return requests + 25 notes
│   │   ├── domain/
│   │   │   ├── constants.ts        # State machine transitions & rule sets
│   │   │   └── errors.ts           # Typed AppError & HTTP status factories
│   │   ├── schemas/validation.ts   # Zod input & query validation schemas
│   │   ├── types/index.ts          # DB row types, API DTOs, mappers
│   │   ├── repository/index.ts     # Parameterized raw SQL queries
│   │   ├── service/index.ts        # Business rule enforcement
│   │   ├── controllers/index.ts    # HTTP request parsing & response formatting
│   │   ├── routes/index.ts         # Express route table
│   │   ├── app.ts                  # Express app + global error middleware
│   │   └── server.ts               # HTTP server entrypoint
│   └── tests/
│       └── api.test.ts             # Supertest integration suite (15 tests)
└── frontend/
    ├── src/
    │   ├── types/returns.ts        # Shared TypeScript types & status helpers
    │   ├── lib/
    │   │   ├── api.ts              # Typed fetch client + error normalization
    │   │   └── format.ts           # Currency & date formatters
    │   ├── components/
    │   │   ├── Navbar.tsx          # Responsive navigation header
    │   │   ├── StatusBadge.tsx     # Status, reason & resolution badges
    │   │   ├── ConfirmDialog.tsx   # Confirmation modal for reject/remove actions
    │   │   └── RequestsListClient.tsx # Debounced search, filters, sort, pagination
    │   └── app/
    │       ├── page.tsx            # Dashboard overview (`/`)
    │       ├── requests/page.tsx   # Return requests list (`/requests`)
    │       ├── requests/new/page.tsx # Create return request (`/requests/new`)
    │       └── requests/[id]/page.tsx # Detail, edit, status actions, notes, remove
    └── next.config.ts
```

---

## Local Development Setup

### Prerequisites
- Node.js 20+ (tested on Node 24)
- Docker Desktop (for local PostgreSQL 16)

### 1. Start PostgreSQL
From the repository root:

```bash
docker compose up -d
```

PostgreSQL listens on **`localhost:5433`** (user `returndesk`, password `returndesk_dev`, database `returndesk`).

### 2. Configure & Start Backend (`http://localhost:4000`)

```bash
cd backend
npm install
cp .env.example .env   # On PowerShell: Copy-Item .env.example .env
npm run migrate
npm run seed
npm run dev
```

Verify health:
```bash
curl http://localhost:4000/api/health
```

### 3. Configure & Start Frontend (`http://localhost:3000`)

Open a second terminal:

```bash
cd frontend
npm install
cp .env.example .env.local   # On PowerShell: Copy-Item .env.example .env.local
npm run dev
```

Visit **http://localhost:3000** in your browser.

---

## Running Tests & Quality Checks

### Backend Integration Tests (Node Test Runner + Supertest)
Runs against the configured PostgreSQL database (test rows use an `ORD-TEST-API-` prefix and clean up automatically):

```bash
cd backend
npm run typecheck
npm test
```

### Frontend Lint & Production Build

```bash
cd frontend
npm run lint
npm run build
```

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/dashboard/stats` | Status counts, reason breakdown, 5 most recent requests |
| `GET` | `/api/requests` | Server-side search (`search`), filter (`status`, `reason`), sort (`sortBy`, `sortOrder`), pagination (`page`, `limit`) |
| `GET` | `/api/requests/:id` | Single request + chronological notes |
| `POST` | `/api/requests` | Create a new return request (starts `Open`) |
| `PATCH` | `/api/requests/:id` | Update editable details (`Open` / `In Review` only) |
| `PATCH` | `/api/requests/:id/status` | Transition status (`In Review`, `Approved`, `Rejected`, `Completed`) |
| `DELETE` | `/api/requests/:id` | Soft-remove (`Open` / `Rejected` only) |
| `POST` | `/api/requests/:id/notes` | Add internal note (allowed in all active statuses) |

All error responses follow a consistent JSON shape:
```json
{
  "error": {
    "code": "DUPLICATE_LIVE_REQUEST",
    "message": "Human-readable explanation",
    "details": null
  }
}
```

---

## Deployment Guide

### Database (Managed PostgreSQL)
- Provision a PostgreSQL 15/16 instance (Neon, Supabase, Render PostgreSQL, or AWS RDS).
- Run migrations once against production `DATABASE_URL`:
  ```bash
  cd backend && npm run migrate
  ```
- Optionally seed demo data if desired (`npm run seed`).

### Backend API (Render / Railway / Fly.io)
- Root directory: `backend`
- Build command: `npm install && npm run build`
- Start command: `npm start`
- Environment variables:
  - `PORT` (provided by platform or `4000`)
  - `DATABASE_URL` (production PostgreSQL connection string)
  - `CORS_ORIGIN` (exact deployed frontend origin, e.g. `https://returndesk.vercel.app`)
  - `NODE_ENV=production`

### Frontend (Vercel / Render)
- Root directory: `frontend`
- Build command: `npm run build`
- Start command: `npm start`
- Environment variables:
  - `NEXT_PUBLIC_API_BASE_URL` (deployed backend URL, e.g. `https://returndesk-api.onrender.com`)
