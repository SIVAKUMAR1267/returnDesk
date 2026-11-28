# ReturnDesk — Architecture & Interview Study Guide

Use this guide to walk through **what** was built, **how** each piece works, **why** specific engineering decisions were made, and how to answer likely technical interview questions confidently.

---

## 1. Request Flow (Layered Architecture)

Every API request follows a clean, predictable pipeline:

```text
HTTP Request
  → Express Route (src/routes/index.ts)
  → Controller (src/controllers/index.ts)     [Zod shape/type validation]
  → Service (src/service/index.ts)            [Business rule enforcement]
  → Repository (src/repository/index.ts)      [Parameterized SQL queries]
  → PostgreSQL (migrations/001_initial_schema.sql) [Constraints & partial indexes]
```

**Why separate Controller, Service, and Repository?**
- **Controller** only knows about HTTP (`req.params`, `req.query`, `req.body`, status codes).
- **Service** holds pure domain rules (`ALLOWED_TRANSITIONS`, duplicate checks, lock checks, removal eligibility).
- **Repository** only runs SQL and never makes HTTP or business decisions.
- Even if two requests race at the exact same millisecond, PostgreSQL acts as the final safety net (`23505` unique violation, `23514` check violation), which our global error handler in `src/app.ts` translates into clean `409` / `422` JSON responses.

---

## 2. Database Design & Key SQL Concepts Explained

### A. Auto-Generated Human Reference (`RET-1001`)
```sql
CREATE SEQUENCE IF NOT EXISTS return_request_ref_seq START WITH 1001 INCREMENT BY 1;
reference TEXT NOT NULL UNIQUE DEFAULT ('RET-' || LPAD(nextval('return_request_ref_seq')::TEXT, 4, '0'))
```
- **What it does:** Automatically gives every new row a unique readable code (`RET-1001`, `RET-1002`, ...) while keeping a UUID `id` as the internal primary key.
- **Why a PostgreSQL sequence instead of `COUNT(*) + 1` in JavaScript?** `COUNT(*) + 1` breaks under concurrent requests (race condition producing duplicates) and fails if rows are deleted. A sequence is atomic and guaranteed unique by PostgreSQL.

### B. Partial Unique Index (Rule 3: One Live Request Per Order + Item)
```sql
CREATE UNIQUE INDEX idx_one_live_request_per_order_item
  ON return_requests (LOWER(TRIM(order_number)), LOWER(TRIM(item_name)))
  WHERE removed_at IS NULL AND status IN ('Open', 'In Review', 'Approved');
```
- **What it does:** Prevents duplicate active requests for the same order + item (ignoring case and extra spaces), while *automatically* allowing a new request once the earlier one is `Rejected`, `Completed`, or soft-removed.
- **Interview soundbite:** "Instead of a plain `UNIQUE(order_number, item_name)` constraint that would permanently block legitimate re-returns after rejection, we used a **partial functional unique index** in PostgreSQL filtering on `removed_at IS NULL AND status IN ('Open', 'In Review', 'Approved')`."

### C. CHECK Constraints for Resolution Invariants (Rule 2)
```sql
CONSTRAINT chk_resolution_matches_status CHECK (
  (status IN ('Approved', 'Completed') AND resolution IS NOT NULL)
  OR
  (status IN ('Open', 'In Review', 'Rejected') AND resolution IS NULL)
)
```
and
```sql
CONSTRAINT chk_refund_amount_matches_resolution CHECK (
  (resolution = 'Refund' AND refund_amount IS NOT NULL AND refund_amount > 0)
  OR
  ((resolution IS NULL OR resolution <> 'Refund') AND refund_amount IS NULL)
)
```
- **What it does:** Guarantees at the storage level that no bug or SQL script can ever create an `Approved` refund without a positive dollar amount, or attach a refund amount to a `Replacement`.
- **Important edge case we caught during testing:** When transitioning `Approved → Completed`, the SQL `UPDATE` must **preserve** existing `resolution` and `refund_amount` columns rather than overwriting them with `NULL` (otherwise `chk_resolution_matches_status` fails and financial audit data would be lost!).

### D. Server-Side Search, Filtering, Sorting & Pagination (`findAllRequests`)
- Dynamically builds a `WHERE` array starting with `removed_at IS NULL` and appends `$1`, `$2`, ... parameterized placeholders.
- **SQL Injection safety:** Filter values and search terms (`%query%`) are always bound as `$N` parameters; `sortBy` and `sortOrder` are validated against a strict allowlist (`SORT_COLUMN_MAP`) before string interpolation, because SQL identifiers cannot be `$N` parameters.
- Runs `COUNT(*)` with the same `WHERE` clause so the UI gets exact `totalItems` and `totalPages`, and fetches only the requested `LIMIT` / `OFFSET` page (`10`/`20`/`50` rows instead of downloading the whole table to React).

### E. Soft Removal (`removed_at`) vs `DELETE`
- `DELETE /api/requests/:id` runs `UPDATE return_requests SET removed_at = NOW()` (only allowed when status is `Open` or `Rejected`).
- All active read queries filter `WHERE removed_at IS NULL`, supported by partial indexes so removed records don't slow down active desk queries.
- `request_notes` uses `ON DELETE RESTRICT` to protect audit records from accidental physical deletion.

---

## 3. Frontend Engineering Highlights

1. **Debounced Server-Side Search (`300ms`)**: Typing in `/requests` waits 300ms before calling the API and uses `AbortController` to cancel superseded network requests, avoiding stale responses overriding newer keystrokes.
2. **URL-Driven Filter State**: Filters (`status`, `reason`, `search`, `sortBy`, `sortOrder`, `page`, `limit`) live in URL query parameters (`?status=Open&page=2`). Clicking a status card on the Dashboard links straight to `/requests?status=Open`, and refreshing the page preserves the exact table view.
3. **Rule Enforcement in UI + Server**:
   - Edit button disappears and shows a lock notice once a request reaches `Approved`/`Rejected`/`Completed`.
   - Refund Amount field only appears when `Refund` is chosen during approval.
   - Destructive/terminal actions (`Reject Request`, `Remove Request`) require explicit modal confirmation (`ConfirmDialog`).
   - Backend remains the source of truth so direct `curl`/API calls cannot bypass any rule.
4. **Responsive Layout (`375px+`)**: `/requests` renders a sortable data table on `md+` viewports and switches to stacked cards on mobile screens (`< 768px`) to prevent cramped horizontal scrolling.

---

## 4. Common Interview Questions & Sample Answers

1. **Why use raw SQL with `pg` instead of Prisma/TypeORM here?**
   - Our domain relies on PostgreSQL-specific features like partial functional unique indexes (`LOWER(TRIM(...)) WHERE ...`), enum ordering, sequence defaults, and multi-column `CHECK` constraints. Raw parameterized SQL gives 100% visibility into query plans and exact transaction behavior with minimal overhead.

2. **Why enforce rules in Zod, Service layer, AND PostgreSQL?**
   - Each layer plays a different role: **Zod** validates request syntax/types (`400`), the **Service** checks domain state and gives user-friendly contextual errors (`409` with existing `RET-XXXX`, `422` for illegal transitions), and **PostgreSQL** prevents race-condition corruption (`23505`, `23514`) if two agents act simultaneously.

3. **Notice `refund_amount` is `NUMERIC(10, 2)` in PostgreSQL — why does `pg` return it as a string?**
   - JavaScript `Number` uses IEEE-754 floating-point, which can lose precision on arbitrary-precision SQL `NUMERIC` values. The `pg` driver returns `NUMERIC` as a string so precision isn't silently lost; we convert it explicitly in `toRequestDTO()` for JSON output and enforce 2-decimal precision in the service layer.

4. **How did you test the backend?**
   - We exported the Express `app` separately from `app.listen()` (`src/app.ts` vs `src/server.ts`) so **Node's test runner + Supertest** can exercise all HTTP routes, error handlers, and PostgreSQL constraints in `tests/api.test.ts` without port collisions.
