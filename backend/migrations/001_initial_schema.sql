-- ReturnDesk PostgreSQL Schema
-- Enforces domain types, resolution invariants, and one-live-request-per-item at the database layer.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE return_status AS ENUM (
  'Open',
  'In Review',
  'Approved',
  'Rejected',
  'Completed'
);

CREATE TYPE return_reason AS ENUM (
  'Damaged',
  'Wrong Item',
  'Size Issue',
  'Not As Described',
  'Changed Mind'
);

CREATE TYPE return_resolution AS ENUM (
  'Refund',
  'Replacement',
  'Store Credit'
);

CREATE SEQUENCE IF NOT EXISTS return_request_ref_seq START WITH 1001 INCREMENT BY 1;

CREATE TABLE return_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference TEXT NOT NULL UNIQUE DEFAULT ('RET-' || LPAD(nextval('return_request_ref_seq')::TEXT, 4, '0')),
  customer_name TEXT NOT NULL CHECK (char_length(trim(customer_name)) > 0),
  customer_email TEXT NOT NULL CHECK (char_length(trim(customer_email)) > 0),
  customer_phone TEXT,
  order_number TEXT NOT NULL CHECK (char_length(trim(order_number)) > 0),
  item_name TEXT NOT NULL CHECK (char_length(trim(item_name)) > 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  reason return_reason NOT NULL,
  status return_status NOT NULL DEFAULT 'Open',
  resolution return_resolution,
  refund_amount NUMERIC(10, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  removed_at TIMESTAMPTZ,

  -- Rule 2: Approved/Completed requests must have a resolution; Open/In Review/Rejected must not.
  CONSTRAINT chk_resolution_matches_status CHECK (
    (status IN ('Approved', 'Completed') AND resolution IS NOT NULL)
    OR
    (status IN ('Open', 'In Review', 'Rejected') AND resolution IS NULL)
  ),

  -- Rule 2: Refund requires refund_amount > 0; non-Refund resolutions must not record a refund_amount.
  CONSTRAINT chk_refund_amount_matches_resolution CHECK (
    (resolution = 'Refund' AND refund_amount IS NOT NULL AND refund_amount > 0)
    OR
    ((resolution IS NULL OR resolution <> 'Refund') AND refund_amount IS NULL)
  )
);

-- Rule 3: At most one live (not Rejected, not Completed, not removed) request per order + item.
CREATE UNIQUE INDEX idx_one_live_request_per_order_item
  ON return_requests (LOWER(TRIM(order_number)), LOWER(TRIM(item_name)))
  WHERE removed_at IS NULL AND status IN ('Open', 'In Review', 'Approved');

-- Indexes supporting server-side filtering, sorting, and active desk queries.
CREATE INDEX idx_return_requests_active_created
  ON return_requests (created_at DESC)
  WHERE removed_at IS NULL;

CREATE INDEX idx_return_requests_active_status_reason
  ON return_requests (status, reason)
  WHERE removed_at IS NULL;

CREATE TABLE request_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES return_requests(id) ON DELETE RESTRICT,
  author_name TEXT NOT NULL CHECK (char_length(trim(author_name)) > 0),
  body TEXT NOT NULL CHECK (char_length(trim(body)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_request_notes_request_order
  ON request_notes (request_id, created_at ASC, id ASC);
