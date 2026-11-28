# ReturnDesk — Project Status

## Architecture

| Layer    | Technology                      | Status        |
|----------|---------------------------------|---------------|
| Database | PostgreSQL 16 (Docker)          | ✅ Running     |
| Backend  | Express + TypeScript + raw SQL  | ✅ Verified    |
| Frontend | Next.js App Router + Tailwind   | 🔧 Next Up     |
| Tests    | Node test runner + Supertest    | ✅ Passing (15/15) |

---

## Phase 1 — Project Audit ✅

- [x] Docker Compose with PostgreSQL 16 (`localhost:5433`, healthy)
- [x] Git repository (`master` branch)
- [x] Inspected existing backend config, schema, seed, domain constants, and error classes
- [x] Identified and fixed backend bugs during audit:
  - Fixed `transitionRequest` SQL parameter indexing and preserved approved `resolution`/`refund_amount` when transitioning `Approved -> Completed`
  - Added UUID validation on `:id` routes so bad IDs return `400` instead of `500`
  - Separated `src/app.ts` (Express app) from `src/server.ts` (port listener) for clean Supertest integration testing
  - Added `src/controllers/index.ts` so routes delegate cleanly to controllers → services → repository

---

## Phase 2 — Database & Architecture ✅

- [x] Schema design (`backend/migrations/001_initial_schema.sql`) with custom ENUMs, CHECK constraints, sequence-backed `RET-XXXX` references, and partial unique index
- [x] Dependencies installed (`backend/node_modules`) and `backend/.env` configured
- [x] Migrations applied (`001_initial_schema.sql` recorded in `schema_migrations`)
- [x] Seed data loaded and verified (`34` return requests across all 5 statuses & 5 reasons, `25` notes)

---

## Phase 3 — Backend API ✅

- [x] Zod validation schemas (`backend/src/schemas/validation.ts`)
- [x] Repository layer (`backend/src/repository/index.ts`) — parameterized raw SQL
- [x] Service layer (`backend/src/service/index.ts`) — business logic & rule enforcement
- [x] Controllers (`backend/src/controllers/index.ts`) & Routes (`backend/src/routes/index.ts`)
- [x] Express app (`backend/src/app.ts`) & global JSON error handling middleware
- [x] Server entrypoint (`backend/src/server.ts`)
- [x] TypeScript `tsc --noEmit` & `tsc` build verified cleanly
- [x] Live server tested against PostgreSQL via HTTP endpoints:
  - [x] `GET  /api/health`
  - [x] `GET  /api/dashboard/stats`
  - [x] `GET  /api/requests` (server-side search, filter, sort, pagination)
  - [x] `GET  /api/requests/:id` (request + chronological notes)
  - [x] `POST /api/requests`
  - [x] `PATCH /api/requests/:id`
  - [x] `PATCH /api/requests/:id/status`
  - [x] `DELETE /api/requests/:id` (soft removal)
  - [x] `POST /api/requests/:id/notes`

---

## Phase 4 — Business Logic ✅

- [x] **Rule 1**: Status lifecycle (`Open → In Review → Approved → Completed` / `Rejected`; terminal states enforced)
- [x] **Rule 2**: Approval requires resolution (`Refund` requires `refundAmount > 0`; `Replacement`/`Store Credit` forbid `refundAmount`; `Completed` preserves approved resolution; enforced in Zod + Service + PostgreSQL CHECK constraints)
- [x] **Rule 3**: One live request per `(order_number, item_name)` (case/whitespace insensitive; enforced in Service + PostgreSQL partial unique index)
- [x] **Rule 4**: Details locked after decision (`Approved`/`Rejected`/`Completed` reject detail edits; notes remain appendable)
- [x] **Rule 5**: Soft removal (`Open`/`Rejected` only; sets `removed_at`, excluded from desk queries & dashboard stats)

---

## Phase 5 — Frontend 🔧 Next Up

- [ ] Next.js project initialization (`frontend/`)
- [ ] Shared API client & TypeScript types
- [ ] Dashboard page (`/`)
- [ ] Requests list page (`/requests`) with debounced search, filters, sorting, server-side pagination
- [ ] Request detail page (`/requests/[id]`) with notes timeline, status actions, edit form, removal confirmation
- [ ] Create request form (`/requests/new` or modal/page)
- [ ] Loading / empty / error states & confirmation dialogs for destructive actions
- [ ] Responsive design (`375px+`)

---

## Phase 6 — Testing ✅ (Backend) / ⏳ Pending (Full Flows)

- [x] Automated Node test runner + Supertest integration suite (`backend/tests/api.test.ts` — 15/15 passing):
  - [x] Health, 404, invalid UUID, malformed JSON tests
  - [x] Status transition lifecycle tests
  - [x] Approval resolution & refund validation tests
  - [x] Duplicate live request tests (and re-submission after Rejected/Completed/Removed)
  - [x] Locked record & chronological notes tests
  - [x] Soft removal & post-removal visibility tests
  - [x] Server-side search/filter/sort/pagination & dashboard stats tests
- [ ] End-to-end frontend + backend user flow verification

---

## Phase 7 — Final Audit

- [ ] Verify every feature end-to-end in UI + API + DB

---

## Phase 8 — Submission

- [ ] README with setup/run/deploy instructions
- [ ] Deployment configuration check
- [ ] Interview prep guide
